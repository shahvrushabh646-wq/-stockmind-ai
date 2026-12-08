# StockMind AI

A mobile-first Indian equity research workspace for Indian listed equities. StockMind has ten separate specialist research modules and a lead report. The current modules are transparent rule-based scaffolding, not ten autonomous LLMs. The current default outcome is **NO TRADE** when critical evidence is missing.

## Design goals
- Free to host as a static site on Vercel; no paid API keys required.
- No fake prices, financial figures, FII/DII values, pledging data, or fabricated citations.
- Source timestamps and data-quality warnings are shown wherever data is available.
- Research-only: no broker connection, order placement, or promise of accuracy.
- Works on Android browsers and desktop browsers.

## Ten specialist agents
1. Market Regime — broad index and risk context.
2. Fundamental Quality — revenue, profit, margins, debt, cash flow.
3. Valuation — PE/PB and peer/own-history context when verified data exists.
4. Technical Trend — trend, moving averages, momentum and structure.
5. Volume & Delivery — participation and delivery confirmation.
6. Institutional Holdings — FII/DII/shareholding changes.
7. Promoter Governance — pledge, promoter holding and disclosures.
8. News & Events — company announcements, results and material events.
9. Sector & Macro — sector strength and macro risks.
10. Risk & Skeptic — invalidation, missing evidence, conflicts and downside.

A lead analyst combines agent outputs. Agents do not invent unavailable metrics; missing evidence reduces confidence and can force NO TRADE.

## Run locally
Open `index.html` in a browser, or run a static server:
```bash
python -m http.server 8080
```
Then open `http://localhost:8080`.

## Deploy on Vercel
Import this GitHub repository into Vercel. Framework preset: **Other**. Build command: leave blank. Output directory: `.`. No environment variables are required for the starter version.

## Data and limitations
The starter uses public Yahoo Finance chart endpoints where browser access is permitted. These are unofficial, may be delayed, rate-limited, blocked by CORS, or unavailable. A successful price-history response is not a substitute for NSE/BSE filings. FII/DII, promoter pledge, financial statements, delivery data and corporate announcements are marked **Not verified / unavailable** unless a reliable source adapter is added and validated.

Do not use this app as an automated trading system. Verify all information with NSE, BSE and company filings before making decisions. StockMind is educational research software, not investment advice.


## Automatic NIFTY 200 screening
A GitHub Actions workflow is included at `.github/workflows/market-scan.yml`. It schedules a technical scan on weekdays during the Indian cash-market session and once after the close. It can also be started manually from the repository's **Actions** tab using **StockMind scheduled market scan → Run workflow**.

The Python scanner fetches the current NIFTY 200 constituent CSV from Nifty Indices and attempts daily price/volume history from Yahoo Finance's public chart endpoint. It writes `docs/latest-scan.json`; the Vercel dashboard reads this file and refreshes the displayed snapshot every two minutes. GitHub Actions scheduling is best-effort, not a guaranteed real-time service. The public Yahoo endpoint is unofficial and can be blocked, delayed, or rate-limited.

**Important:** this scheduled job is a technical shortlist, not ten autonomous AI analysts and not a buy/sell signal. It does not yet verify audited financials, valuation, official FII/DII shareholding, promoter pledge, NSE/BSE delivery statistics, or current news. No trade is recommended from the score alone. The dashboard must show missing data honestly.


## Expanded NSE + BSE universe
The scheduled universe builder now combines the official NSE active equity master with BSE's active equity scrip list and deduplicates cross-listed companies by ISIN where available. Eligible equity series include main-board and SME equity; ETFs, mutual funds, debt and preference instruments are excluded. BSE-exclusive records are represented by their BSE scrip code for price-history lookup. The public Yahoo Finance chart endpoint remains unofficial and may not provide reliable history for every BSE-exclusive security. Coverage is reported; a partial data pull must never be described as a complete market scan.


## Specialist research sources
The dashboard now provides source links on each of the ten agent cards and repeats them beside each agent's findings. See [docs/AGENT_SOURCES.md](docs/AGENT_SOURCES.md) for the full source map and evidence protocol. Official NSE/BSE/SEBI/company disclosures are preferred; Screener, Tickertape, Trendlyne, TradingView and media are secondary cross-checks. These links are research references, not an assertion that the app has automatically fetched every source. Only the technical price-history calculation is currently automated in the manual stock research flow; the other nine source-ingestion connectors remain future work.

## Price endpoint fix
The manual price-history request now goes through `/api/price` on Vercel to avoid direct browser-to-Yahoo CORS failures. NSE symbols are normalized to `.NS`; numeric BSE scrip codes are normalized to `.BO`. Yahoo Finance remains unofficial and may be delayed or unavailable.
