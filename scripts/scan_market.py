#!/usr/bin/env python3
"""Resilient NSE/BSE equity technical scan. Never labels partial source coverage as complete."""
import concurrent.futures
from collections import Counter
import csv
import datetime as dt
import json
import random
import time
import urllib.error
import urllib.request
from pathlib import Path

OUT = Path("docs/latest-scan.json")
UA = ("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/126.0 Safari/537.36")
NSE_URLS = [
    "https://nsearchives.nseindia.com/content/equities/EQUITY_L.csv",
    "https://archives.nseindia.com/content/equities/EQUITY_L.csv",
]
NSE_SME_URLS = [
    "https://nsearchives.nseindia.com/emerge/corporates/content/SME_EQUITY_L.csv",
    "https://archives.nseindia.com/emerge/corporates/content/SME_EQUITY_L.csv",
]
BSE_URLS = [
    "https://api.bseindia.com/BseIndiaAPI/api/ListofScripData/w?Group=&Scripcode=&industry=&segment=Equity&status=Active",
]
YAHOO_HOSTS = ("query1.finance.yahoo.com", "query2.finance.yahoo.com")
EQUITY_SERIES = {"EQ", "BE", "BZ", "SM", "ST", "SZ"}

def get(url, referer="https://www.nseindia.com/", timeout=25, attempts=3):
    last = None
    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA,
                "Accept": "application/json,text/csv,*/*",
                "Referer": referer,
                "Origin": referer.rstrip("/"),
                "Cache-Control": "no-cache",
            })
            with urllib.request.urlopen(req, timeout=timeout) as response:
                return response.read()
        except urllib.error.HTTPError as exc:
            last = exc
            if exc.code not in (403, 408, 425, 429, 500, 502, 503, 504):
                raise
            retry_after = exc.headers.get("Retry-After")
            delay = min(20, float(retry_after)) if retry_after and retry_after.isdigit() else (2 ** attempt) + random.random()
        except Exception as exc:
            last = exc
            delay = (2 ** attempt) + random.random()
        if attempt + 1 < attempts:
            time.sleep(delay)
    raise RuntimeError(f"Request failed after {attempts} attempts: {last}")

def parse_nse_csv(raw, board):
    rows = list(csv.DictReader(raw.decode("utf-8-sig").splitlines()))
    out = []
    for original in rows:
        r = {str(k).strip().upper(): (v or "").strip() for k, v in original.items() if k}
        sym = (r.get("SYMBOL") or "").upper()
        series = (r.get("SERIES") or "").upper()
        isin = (r.get("ISIN NUMBER") or r.get("ISIN") or r.get("ISIN CODE") or "").upper()
        name = r.get("NAME OF COMPANY") or r.get("COMPANY NAME") or ""
        if sym and (series in EQUITY_SERIES if board == "MAIN" else True):
            out.append({"symbol": sym, "ticker": sym + ".NS", "exchange": "NSE",
                        "isin": isin, "company": name, "series": series, "board": board})
    return out

def first_working_csv(urls, board, minimum):
    errors = []
    for url in urls:
        try:
            rows = parse_nse_csv(get(url), board)
            if len(rows) >= minimum:
                return rows, None
            errors.append(f"{url}: only {len(rows)} records")
        except Exception as exc:
            errors.append(f"{url}: {str(exc)[:180]}")
    return [], " | ".join(errors)

def nse_master():
    main, main_error = first_working_csv(NSE_URLS, "MAIN", 1000)
    sme, sme_error = first_working_csv(NSE_SME_URLS, "SME", 1)
    if not main and not sme:
        raise RuntimeError("NSE master unavailable. " + str(main_error) + " | " + str(sme_error))
    return main + sme, {"status": "ok" if main else "partial", "main_count": len(main),
                        "sme_count": len(sme), "error": " | ".join(x for x in [main_error, sme_error] if x) or None}

def bse_master():
    errors = []
    for url in BSE_URLS:
        try:
            payload = json.loads(get(url, "https://www.bseindia.com/").decode("utf-8-sig"))
            if isinstance(payload, dict):
                for key in ("Table", "table", "data", "Data", "result", "Result"):
                    if isinstance(payload.get(key), list):
                        payload = payload[key]
                        break
            if not isinstance(payload, list):
                raise ValueError("response is not a list of scrip records")
            out = []
            for r in payload:
                if not isinstance(r, dict):
                    continue
                upper = {str(k).upper(): v for k, v in r.items()}
                code = str(upper.get("SCRIP_CD") or upper.get("SCRIP_CODE") or upper.get("SCRIP_CD") or upper.get("SCRIPCODE") or "").strip()
                isin = str(upper.get("ISIN_NUMBER") or upper.get("ISIN") or "").strip().upper()
                name = str(upper.get("ISSUER_NAME") or upper.get("SCRIP_NAME") or upper.get("COMPANY_NAME") or "").strip()
                if code.isdigit():
                    out.append({"symbol": name or code, "ticker": code + ".BO", "exchange": "BSE",
                                "isin": isin, "company": name, "series": str(upper.get("GROUP") or "")})
            if len(out) < 500:
                raise ValueError(f"only {len(out)} valid BSE scrip records")
            return out, {"status": "ok", "count": len(out), "error": None}
        except Exception as exc:
            errors.append(str(exc)[:180])
    return [], {"status": "unavailable", "count": 0, "error": " | ".join(errors)}

def build_universe():
    sources = {}
    nse, sources["nse"] = [], {"status": "unavailable", "count": 0}
    bse, sources["bse"] = [], {"status": "unavailable", "count": 0}
    try:
        nse, sources["nse"] = nse_master()
        sources["nse"]["count"] = len(nse)
    except Exception as exc:
        sources["nse"]["error"] = str(exc)[:300]
    bse, sources["bse"] = bse_master()
    if not nse and not bse:
        raise RuntimeError("Both exchange masters failed. NSE: " + str(sources["nse"].get("error")) +
                           " | BSE: " + str(sources["bse"].get("error")))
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
        universe.append({"symbol": primary["symbol"], "ticker": primary["ticker"],
                         "isin": company["isin"], "company": company["company"],
                         "exchanges": sorted({x["exchange"] for x in listings}),
                         "tickers": [x["ticker"] for x in listings]})
    return universe, sources

def avg(values):
    return sum(values) / len(values) if values else None

def get_yahoo_chart(ticker):
    errors = []
    for host in YAHOO_HOSTS:
        url = f"https://{host}/v8/finance/chart/{ticker}?range=6mo&interval=1d"
        try:
            return get(url, "https://finance.yahoo.com/", timeout=20, attempts=2)
        except Exception as exc:
            errors.append(f"{host}: {str(exc)[:140]}")
    raise RuntimeError(" | ".join(errors))

def scan_one(item):
    errors = []
    for ticker in item["tickers"]:
        try:
            raw = get_yahoo_chart(ticker)
            payload = json.loads(raw.decode("utf-8"))
            result = (payload.get("chart", {}).get("result") or [None])[0]
            if not result:
                detail = payload.get("chart", {}).get("error")
                raise ValueError(str(detail or "No chart result"))
            quote = result.get("indicators", {}).get("quote", [{}])[0]
            closes = quote.get("close") or []
            volumes = quote.get("volume") or []
            rows = [(float(c), float(v or 0)) for c, v in zip(closes, volumes) if c is not None]
            if len(rows) < 55:
                raise ValueError(f"Only {len(rows)} valid daily candles")
            prices, vols = [x[0] for x in rows], [x[1] for x in rows]
            last = prices[-1]
            sma20, sma50 = avg(prices[-20:]), avg(prices[-50:])
            ret20 = (last / prices[-21] - 1) * 100
            ret60 = (last / prices[-61] - 1) * 100 if len(prices) >= 61 else None
            avgvol = avg(vols[-21:-1])
            relvol = vols[-1] / avgvol if avgvol and avgvol > 0 else None
            checks = {"above_sma20": last > sma20, "sma20_above_sma50": sma20 > sma50,
                      "positive_20d_momentum": ret20 > 0,
                      "relative_volume_above_1": relvol is not None and relvol > 1}
            score = (30 if checks["above_sma20"] else 0) + (30 if checks["sma20_above_sma50"] else 0) + (25 if checks["positive_20d_momentum"] else 0) + (15 if checks["relative_volume_above_1"] else 0)
            passed = sum(bool(checks[k]) for k in ("above_sma20", "sma20_above_sma50", "positive_20d_momentum"))
            return {"symbol": item["symbol"], "company": item["company"], "isin": item["isin"],
                    "exchanges": item["exchanges"], "price_ticker": ticker,
                    "last_close": round(last, 2), "sma20": round(sma20, 2), "sma50": round(sma50, 2),
                    "return_20d_pct": round(ret20, 2),
                    "return_60d_pct": round(ret60, 2) if ret60 is not None else None,
                    "relative_volume": round(relvol, 2) if relvol is not None else None,
                    "score": score, "classification": "TECHNICAL WATCH" if passed == 3 else "MIXED",
                    "checks": checks, "data_points": len(rows),
                    "source": "Yahoo Finance public chart endpoint (unofficial)"}
        except Exception as exc:
            errors.append(ticker + ": " + str(exc)[:120])
    return {"symbol": item["symbol"], "isin": item["isin"],
            "exchanges": item["exchanges"], "error": "; ".join(errors)}

def write_report(report):
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, indent=2), encoding="utf-8")

def main():
    now = dt.datetime.now(dt.timezone.utc)
    try:
        universe, sources = build_universe()
    except Exception as exc:
        report = {"product": "StockMind AI", "scan_status": "failed",
                  "generated_at": now.isoformat(), "universe_count": 0,
                  "scanned_count": 0, "failed_count": 0, "data_coverage_pct": 0,
                  "source_status": {"nse": {"status": "failed"}, "bse": {"status": "failed"}},
                  "source": "Exchange universe could not be loaded.",
                  "important_limit": str(exc), "candidates": [], "top_ranked": [], "errors": [str(exc)]}
        write_report(report)
        print("SCAN FAILED:", exc, flush=True)
        raise SystemExit(1)

    print("Universe loaded:", len(universe), "| NSE:", sources["nse"].get("count", 0),
          "| BSE:", sources["bse"].get("count", 0), flush=True)
    results = []
    # Keep concurrency conservative to reduce Yahoo throttling. Each stock is retried.
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(scan_one, item) for item in universe]
        for index, future in enumerate(concurrent.futures.as_completed(futures), 1):
            try:
                results.append(future.result())
            except Exception as exc:
                results.append({"error": str(exc)})
            if index % 100 == 0:
                good = sum("score" in row for row in results)
                print(f"Progress {index}/{len(universe)} | price histories {good}", flush=True)

    valid = [r for r in results if "score" in r]
    valid.sort(key=lambda r: (r["score"], r["return_20d_pct"]), reverse=True)
    candidates = [r for r in valid if r["classification"] == "TECHNICAL WATCH"][:30]
    coverage = round(len(valid) / len(universe) * 100, 1) if universe else 0
    error_counts = Counter((r.get("error", "Unknown error").split(": ", 1)[-1][:140]) for r in results if "error" in r)
    print("Most common price-source errors:", error_counts.most_common(8), flush=True)
    both_masters = sources["nse"]["status"] == "ok" and sources["bse"]["status"] == "ok"
    status = "completed" if both_masters and coverage >= 80 else "partial"
    report = {
        "product": "StockMind AI", "scan_status": status,
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "timezone_note": "Timestamp is UTC; dashboard displays local time.",
        "universe": "Active NSE and/or BSE equity listings, deduplicated by ISIN where available",
        "nse_sme_included": True, "source_status": sources,
        "universe_count": len(universe), "nse_listing_count": sources["nse"].get("count", 0),
        "bse_listing_count": sources["bse"].get("count", 0),
        "scanned_count": len(valid), "failed_count": len(universe) - len(valid),
        "data_coverage_pct": coverage,
        "price_source_status": "ok" if valid else "failed",
        "price_source_error_summary": [{"error": msg, "count": count} for msg, count in error_counts.most_common(10)],
        "source": "Official exchange masters where accessible; Yahoo Finance price history (unofficial)",
        "method": "Technical screen: close vs SMA20, SMA20 vs SMA50, 20-session momentum and relative volume. Score is not probability or expected return.",
        "important_limit": "A partial result is not full NSE+BSE coverage. Yahoo Finance is unofficial, may be delayed or rate-limited. FII/DII, audited financials, promoter pledge, official delivery data, live news and valuation are not verified by this scan. No buy/sell recommendation.",
        "candidates": candidates, "top_ranked": valid[:50],
        "errors": [{"symbol": r.get("symbol", "unknown"), "exchanges": r.get("exchanges", []),
                    "error": r["error"]} for r in results if "error" in r][:100]
    }
    write_report(report)
    print(f"FINISHED status={status} universe={len(universe)} scanned={len(valid)} "
          f"failed={len(universe)-len(valid)} coverage={coverage}% watchlist={len(candidates)}", flush=True)
    if not valid:
        raise SystemExit(1)

if __name__ == "__main__":
    main()
