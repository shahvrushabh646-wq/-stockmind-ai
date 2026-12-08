export async function getPriceHistory(raw){
 const input=raw.trim().toUpperCase();
 if(!/^[A-Z0-9.^=_-]{1,30}$/.test(input))throw new Error("Use an NSE symbol (e.g. RELIANCE), BSE scrip code (e.g. 500325), or ticker (RELIANCE.NS).");
 const symbol=/^\d{5,6}$/.test(input)?input+".BO":/\.(NS|BO)$/.test(input)?input:input+".NS";
 const res=await fetch("/api/price?symbol="+encodeURIComponent(input),{headers:{"Accept":"application/json"}});
 const json=await res.json();
 if(!res.ok)throw new Error(json?.error||"Price endpoint failed with HTTP "+res.status);
 const r=json?.chart?.result?.[0];
 if(!r)throw new Error(json?.chart?.error?.description||"No chart data returned for "+symbol+".");
 const q=r.indicators?.quote?.[0],ts=r.timestamp||[];
 const candles=ts.map((t,i)=>({date:new Date(t*1000).toISOString().slice(0,10),open:q?.open?.[i],high:q?.high?.[i],low:q?.low?.[i],close:q?.close?.[i],volume:q?.volume?.[i]})).filter(x=>Number.isFinite(x.close)&&Number.isFinite(x.high)&&Number.isFinite(x.low));
 if(!candles.length)throw new Error("No usable daily candles returned for "+symbol+".");
 return{symbol,candles,currency:r.meta?.currency||"Unknown",exchange:r.meta?.exchangeName||"Unknown",source:"Yahoo Finance public chart endpoint via same-origin Vercel proxy (unofficial; may be delayed)"};
}
