// Vercel serverless proxy with provider-host fallback and explicit upstream diagnostics.
export default async function handler(req, res) {
  const raw = String(req.query?.symbol || "").trim().toUpperCase();
  if (!/^[A-Z0-9.^=_-]{1,30}$/.test(raw)) {
    return res.status(400).json({ error: "Invalid symbol. Use an NSE ticker, BSE scrip code or Yahoo ticker." });
  }

  const symbol = /^\\d{5,6}$/.test(raw) ? raw + ".BO" :
    /\\.(NS|BO)$/.test(raw) ? raw : raw + ".NS";
  const hosts = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];
  const failures = [];

  for (const host of hosts) {
    try {
      const upstream = "https://" + host + "/v8/finance/chart/" +
        encodeURIComponent(symbol) + "?range=6mo&interval=1d";
      const response = await fetch(upstream, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
          "Accept": "application/json,text/plain,*/*",
          "Referer": "https://finance.yahoo.com/"
        },
        signal: AbortSignal.timeout(12000)
      });
      const body = await response.text();
      if (!response.ok) {
        failures.push(host + " HTTP " + response.status);
        continue;
      }

      let payload;
      try { payload = JSON.parse(body); }
      catch { failures.push(host + " returned invalid JSON"); continue; }

      const result = payload?.chart?.result?.[0];
      if (!result || !Array.isArray(result.timestamp) || !result.timestamp.length) {
        const reason = payload?.chart?.error?.description || "no usable chart result";
        failures.push(host + ": " + String(reason).slice(0, 160));
        continue;
      }

      res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("X-StockMind-Price-Host", host);
      return res.status(200).send(JSON.stringify(payload));
    } catch (error) {
      failures.push(host + ": " + String(error.message || error).slice(0, 140));
    }
  }

  return res.status(502).json({
    error: "No price history returned for " + symbol + ". Provider attempts: " + failures.join(" | "),
    source_status: "unavailable"
  });
}
