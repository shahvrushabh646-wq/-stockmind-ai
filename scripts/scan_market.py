#!/usr/bin/env python3
"""Free, evidence-first NIFTY 200 technical screening job. Not a trading system."""
import concurrent.futures, csv, datetime as dt, json, math, os, time, urllib.request
from pathlib import Path

INDEX_CSV = "https://www.niftyindices.com/IndexConstituent/ind_nifty200list.csv"
YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/{}.NS?range=6mo&interval=1d"
UA = "Mozilla/5.0 StockMindAI/1.0 (research; contact: none)"

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json,text/csv,*/*", "Referer": "https://www.niftyindices.com/"})
    with urllib.request.urlopen(req, timeout=18) as response:
        return response.read()

def constituents():
    raw = get(INDEX_CSV).decode("utf-8-sig")
    rows = list(csv.DictReader(raw.splitlines()))
    symbols = [r.get("Symbol", "").strip().upper() for r in rows if r.get("Symbol", "").strip()]
    if len(symbols) < 150:
        raise RuntimeError("NIFTY 200 constituent CSV did not return a credible list; refusing to scan a guessed universe.")
    return symbols

def avg(xs):
    return sum(xs) / len(xs) if xs else None

def scan_one(symbol):
    try:
        payload = json.loads(get(YAHOO.format(symbol)).decode("utf-8"))
        result = (payload.get("chart", {}).get("result") or [None])[0]
        if not result:
            raise ValueError("No chart result")
        quote = result.get("indicators", {}).get("quote", [{}])[0]
        closes = quote.get("close") or []
        volumes = quote.get("volume") or []
        rows = [(float(c), float(v or 0)) for c, v in zip(closes, volumes) if c is not None]
        if len(rows) < 55:
            raise ValueError("Fewer than 55 valid daily closes")
        prices = [x[0] for x in rows]
        vols = [x[1] for x in rows]
        last = prices[-1]
        sma20, sma50 = avg(prices[-20:]), avg(prices[-50:])
        ret20 = (last / prices[-21] - 1) * 100
        ret60 = (last / prices[-61] - 1) * 100 if len(prices) >= 61 else None
        avgvol = avg(vols[-21:-1])
        relvol = (vols[-1] / avgvol) if avgvol and avgvol > 0 else None
        high20 = max(prices[-20:])
        dist_high = (last / high20 - 1) * 100 if high20 else None
        checks = {
            "above_sma20": last > sma20,
            "sma20_above_sma50": sma20 > sma50,
            "positive_20d_momentum": ret20 > 0,
            "relative_volume_above_1": relvol is not None and relvol > 1,
        }
        score = 0
        score += 30 if checks["above_sma20"] else 0
        score += 30 if checks["sma20_above_sma50"] else 0
        score += 25 if checks["positive_20d_momentum"] else 0
        score += 15 if checks["relative_volume_above_1"] else 0
        passed = sum(1 for k in ("above_sma20", "sma20_above_sma50", "positive_20d_momentum") if checks[k])
        label = "TECHNICAL WATCH" if passed == 3 else "MIXED"
        return {"symbol": symbol, "ticker": symbol + ".NS", "last_close": round(last, 2),
                "sma20": round(sma20, 2), "sma50": round(sma50, 2),
                "return_20d_pct": round(ret20, 2), "return_60d_pct": round(ret60, 2) if ret60 is not None else None,
                "relative_volume": round(relvol, 2) if relvol is not None else None,
                "distance_from_20d_high_pct": round(dist_high, 2) if dist_high is not None else None,
                "score": score, "classification": label, "checks": checks,
                "data_points": len(rows), "source": "Yahoo Finance public chart endpoint (unofficial; may be delayed)"}
    except Exception as exc:
        return {"symbol": symbol, "error": str(exc)[:180]}

def main():
    now = dt.datetime.now(dt.timezone.utc)
    symbols = constituents()
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        futures = {pool.submit(scan_one, s): s for s in symbols}
        for future in concurrent.futures.as_completed(futures):
            results.append(future.result())
            time.sleep(0.03)
    valid = [r for r in results if "score" in r]
    valid.sort(key=lambda r: (r["score"], r["return_20d_pct"]), reverse=True)
    candidates = [r for r in valid if r["classification"] == "TECHNICAL WATCH"][:20]
    report = {
        "product": "StockMind AI", "scan_status": "completed" if len(valid) >= 100 else "partial",
        "generated_at": now.isoformat(), "timezone_note": "Timestamp is UTC; dashboard displays local time.",
        "universe": "NIFTY 200 (constituents fetched from Nifty Indices CSV)",
        "universe_count": len(symbols), "scanned_count": len(valid), "failed_count": len(symbols)-len(valid),
        "data_coverage_pct": round(len(valid)/len(symbols)*100, 1),
        "source": "Nifty Indices constituent CSV + Yahoo Finance public chart endpoint (unofficial)",
        "method": "Technical screen only: close vs SMA20, SMA20 vs SMA50, 20-session momentum, and relative volume. Score is a screening score, not probability or expected return.",
        "important_limit": "This is NOT a 10-agent autonomous fundamental research result. FII/DII, promoter pledge, audited financials, delivery data, live news and valuation are not yet verified in this scan. No buy/sell recommendation is issued.",
        "candidates": candidates, "top_ranked": valid[:30],
        "errors": [{"symbol": r["symbol"], "error": r["error"]} for r in results if "error" in r][:30]
    }
    Path("docs/latest-scan.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("Universe:", len(symbols), "Scanned:", len(valid), "Failed:", len(symbols)-len(valid), "Candidates:", len(candidates))

if __name__ == "__main__":
    main()
