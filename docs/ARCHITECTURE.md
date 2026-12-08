# StockMind AI architecture

## Current implementation
- Static, mobile-first web application (HTML/CSS/ES modules).
- Ten specialist analysis modules with a lead-report synthesizer.
- Public Yahoo Finance chart endpoint is attempted for six months of daily candles.
- Technical calculations are deterministic and visible in the report.
- Unsupported datasets are explicitly labelled unavailable.
- Static hosting is suitable for Vercel; no server, paid API, account or secret is needed.

## Important distinction
The current ten specialists are **rule-based research modules**, not ten autonomous language-model instances. The UI coordinates their separate checks, but only the technical module currently calculates from returned candles. Other roles identify required evidence and report that it is not connected. A future optional local-model adapter can add natural-language reasoning without making paid cloud APIs mandatory.

## Planned phases
1. Reliable price data adapter with source timestamp and stale-data checks.
2. Company financials from official annual reports and quarterly filings.
3. Shareholding, FII/DII and promoter pledge from exchange disclosures.
4. News and corporate-announcement retrieval with source links.
5. Local-model integration where a user-controlled local inference endpoint is available.
6. Historical backtesting and walk-forward validation before any scoring is exposed.

## Data flow
User ticker -> public chart adapter -> candle validation -> specialist modules -> lead report -> missing-evidence and risk checks -> report.

No order execution, broker credentials, auto-trading or guaranteed prediction.
