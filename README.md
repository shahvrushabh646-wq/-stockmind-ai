# StockMind AI

A mobile-first Indian equity research workspace for NIFTY 200 stocks. StockMind has ten separate specialist research modules and a lead report. The current modules are transparent rule-based scaffolding, not ten autonomous LLMs. The current default outcome is **NO TRADE** when critical evidence is missing.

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
