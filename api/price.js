// Vercel serverless proxy: keeps browser requests same-origin and validates the ticker.
export default async function handler(req, res) {
  const raw = String(req.query?.symbol || "").trim().toUpperCase();
  if (!/^[A-Z0-9.^=_-]{1,30}$/.test(raw)) {
    return res.status(400).json({ error: "Invalid symbol." });
  }
  const symbol = /^\d{5,6}$/.test(raw) ? raw + ".BO" :
    /\.(NS|BO)$/.test(raw) ? raw :
    raw + ".NS";
  const upstream = "https://query1.finance.yahoo.com/v8/finance/chart/" +
    encodeURIComponent(symbol) + "?range=6mo&interval=1d";
  try {
    const response = await fetch(upstream, {
      headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" }
    });
    const body = await response.text();
    if (!response.ok) {
      return res.status(response.status).json({ error: "Price provider returned HTTP " + response.status });
    }
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
    res.setHeader("Content-Type", "application/json");
    return res.status(200).send(body);
  } catch (error) {
    return res.status(502).json({ error: "Price provider unavailable: " + String(error.message || error) });
  }
}
