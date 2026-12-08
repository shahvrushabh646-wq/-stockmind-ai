#!/usr/bin/env python3
"""Free NSE + BSE listed-equity technical scan. Exchange masters define the universe."""
import concurrent.futures, csv, datetime as dt, json, time, urllib.request
from pathlib import Path

NSE_URLS = [
    "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv",
    "https://archives.nseindia.com/content/equities/EQUITY_L.csv",
]
NSE_SME_URLS = [
    "https://nsearchives.nseindia.com/emerge/corporates/content/SME_EQUITY_L.csv",
    "https://archives.nseindia.com/emerge/corporates/content/SME_EQUITY_L.csv",
]
BSE_URL = "https://api.bseindia.com/BseIndiaAPI/api/ListofScripData/w?Group=&Scripcode=&industry=&segment=Equity&status=Active"
YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/{}?range=6mo&interval=1d"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36"
EQUITY_SERIES = {"EQ", "BE", "BZ", "SM", "ST", "SZ"}

def get(url, referer="https://www.nseindia.com/"):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json,text/csv,*/*", "Referer": referer, "Origin": referer.rstrip("/")})
    with urllib.request.urlopen(req, timeout=12) as response:
        return response.read()

def parse_nse_csv(raw, board):
    rows = list(csv.DictReader(raw.decode("utf-8-sig").splitlines()))
    out = []
    for original in rows:
        r = {str(k).strip().upper(): (v or "").strip() for k, v in original.items() if k}
        sym = (r.get("SYMBOL") or "").upper()
        series = (r.get("SERIES") or "").upper()
        isin = (r.get("ISIN NUMBER") or r.get("ISIN") or r.get("ISIN CODE") or "").upper()
        name = r.get("NAME OF COMPANY") or r.get("COMPANY NAME") or ""
        if sym and (series in EQUITY_SERIES or board == "SME"):
            out.append({"symbol": sym, "ticker": sym + ".NS", "exchange": "NSE",
                        "isin": isin, "company": name, "series": series, "board": board})
    return out

def nse_master():
    main = None
    last_error = None
    for url in NSE_URLS:
        try:
            main = parse_nse_csv(get(url), "MAIN")
            if len(main) >= 1500:
                break
            main = None
        except Exception as e:
            last_error = str(e)
    if main is None:
        raise RuntimeError("Could not load official NSE main-board equity master: " + str(last_error or "too few records"))
    sme = []
    for url in NSE_SME_URLS:
        try:
            sme = parse_nse_csv(get(url), "SME")
            if len(sme) >= 100:
                break
            sme = []
        except Exception:
            continue
    return main + sme

def bse_master():
    payload = json.loads(get(BSE_URL, "https://www.bseindia.com/").decode("utf-8"))
    if not isinstance(payload, list) or len(payload) < 1000:
        raise RuntimeError("BSE active equity list returned an unexpected or incomplete response")
    out = []
    for r in payload:
        code = str(r.get("SCRIP_CD") or r.get("Scrip_cd") or r.get("scrip_cd") or "").strip()
        isin = str(r.get("ISIN_NUMBER") or r.get("ISIN") or r.get("isin") or "").strip().upper()
        name = str(r.get("Issuer_Name") or r.get("Scrip_Name") or r.get("scrip_name") or "").strip()
        symbol = str(r.get("Scrip_Name") or r.get("Issuer_Name") or code).strip()
        if code.isdigit():
            out.append({"symbol": symbol, "ticker": code + ".BO", "exchange": "BSE", "isin": isin, "company": name, "series": str(r.get("GROUP") or "")})
    if len(out) < 1000:
        raise RuntimeError("BSE master parsed too few equity records; refusing an incomplete universe")
    return out

def build_universe():
    nse, bse = nse_master(), bse_master()
    by_isin = {}
    for item in nse + bse:
        key = item["isin"] or item["exchange"] + ":" + item["ticker"]
        if key not in by_isin:
            by_isin[key] = {"isin": item["isin"], "company": item["company"], "listings": []}
        by_isin[key]["listings"].append(item)
    universe = []
    for company in by_isin.values():
        listings = company["listings"]
        primary = next((x for x in listings if x["exchange"] == "NSE"), listings[0])
        exchanges = sorted({x["exchange"] for x in listings})
        universe.append({"symbol": primary["symbol"], "ticker": primary["ticker"], "isin": company["isin"],
                         "company": company["company"], "exchanges": exchanges,
                         "tickers": [x["ticker"] for x in listings]})
    return universe, len(nse), len(bse)

def avg(xs):
    return sum(xs) / len(xs) if xs else None

def scan_one(item):
    errors = []
    for ticker in item["tickers"]:
        try:
            payload = json.loads(get(YAHOO.format(ticker), "https://finance.yahoo.com/").decode("utf-8"))
            result = (payload.get("chart", {}).get("result") or [None])[0]
            if not result:
                raise ValueError("No chart result")
            quote = result.get("indicators", {}).get("quote", [{}])[0]
            rows = [(float(c), float(v or 0)) for c, v in zip(quote.get("close") or [], quote.get("volume") or []) if c is not None]
            if len(rows) < 55:
                raise ValueError("Fewer than 55 valid daily closes")
            prices, vols = [x[0] for x in rows], [x[1] for x in rows]
            last = prices[-1]; sma20 = avg(prices[-20:]); sma50 = avg(prices[-50:])
            ret20 = (last / prices[-21] - 1) * 100
            ret60 = (last / prices[-61] - 1) * 100 if len(prices) >= 61 else None
            avgvol = avg(vols[-21:-1]); relvol = vols[-1] / avgvol if avgvol and avgvol > 0 else None
            checks = {"above_sma20": last > sma20, "sma20_above_sma50": sma20 > sma50,
                      "positive_20d_momentum": ret20 > 0, "relative_volume_above_1": relvol is not None and relvol > 1}
            score = (30 if checks["above_sma20"] else 0) + (30 if checks["sma20_above_sma50"] else 0) + (25 if checks["positive_20d_momentum"] else 0) + (15 if checks["relative_volume_above_1"] else 0)
            passed = sum(checks[k] for k in ("above_sma20", "sma20_above_sma50", "positive_20d_momentum"))
            return {"symbol": item["symbol"], "company": item["company"], "isin": item["isin"],
                    "exchanges": item["exchanges"], "price_ticker": ticker, "last_close": round(last, 2),
                    "sma20": round(sma20, 2), "sma50": round(sma50, 2), "return_20d_pct": round(ret20, 2),
                    "return_60d_pct": round(ret60, 2) if ret60 is not None else None,
                    "relative_volume": round(relvol, 2) if relvol is not None else None,
                    "score": score, "classification": "TECHNICAL WATCH" if passed == 3 else "MIXED",
                    "checks": checks, "data_points": len(rows), "source": "Yahoo Finance public chart endpoint (unofficial)"}
        except Exception as exc:
            errors.append(ticker + ": " + str(exc)[:100])
    return {"symbol": item["symbol"], "isin": item["isin"], "exchanges": item["exchanges"], "error": "; ".join(errors)}

def main():
    now = dt.datetime.now(dt.timezone.utc)
    universe, nse_count, bse_count = build_universe()
    print("Universe ready:", len(universe), "unique companies | NSE:", nse_count, "| BSE:", bse_count, flush=True)
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
        futures = {pool.submit(scan_one, item): item for item in universe}
        for future in concurrent.futures.as_completed(futures):
            results.append(future.result())
            if len(results) % 100 == 0:
                print("Price history checked:", len(results), "/", len(universe), flush=True)
    valid = [r for r in results if "score" in r]
    valid.sort(key=lambda r: (r["score"], r["return_20d_pct"]), reverse=True)
    candidates = [r for r in valid if r["classification"] == "TECHNICAL WATCH"][:30]
    report = {
        "product": "StockMind AI", "scan_status": "completed" if len(valid) >= len(universe)*0.8 else "partial",
        "generated_at": now.isoformat(), "timezone_note": "Timestamp is UTC; dashboard displays local time.",
        "universe": "All eligible active NSE + BSE equity listings, deduplicated by ISIN where available",
        "nse_sme_included": True,
        "universe_count": len(universe), "nse_listing_count": nse_count, "bse_listing_count": bse_count,
        "scanned_count": len(valid), "failed_count": len(universe)-len(valid),
        "data_coverage_pct": round(len(valid)/len(universe)*100, 1),
        "source": "Official NSE equity master + BSE active equity scrip list; Yahoo Finance price history (unofficial)",
        "method": "Technical screen only: close vs SMA20, SMA20 vs SMA50, 20-session momentum, relative volume. Score is not probability or expected return.",
        "important_limit": "Broad NSE+BSE equity universe. Includes NSE main-board plus NSE SME and BSE active equity scrips; ETFs, mutual funds, debt and preference instruments are intended to be excluded where exchange masters classify them separately. Price history is unofficial and may be delayed or rate-limited. This is not a ten-agent autonomous fundamental research result. FII/DII, audited financials, promoter pledge, official delivery data, live news and valuation remain unverified. No buy/sell recommendation.",
        "candidates": candidates, "top_ranked": valid[:50],
        "errors": [{"symbol": r["symbol"], "exchanges": r.get("exchanges", []), "error": r["error"]} for r in results if "error" in r][:50]
    }
    Path("docs/latest-scan.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    print("Finished | Universe:", len(universe), "| scanned:", len(valid), "| failed:", len(universe)-len(valid), "| watchlist:", len(candidates))

if __name__ == "__main__":
    main()
