export async function getPriceHistory(raw){
 const symbol=raw.trim().toUpperCase();
 if(!/^[A-Z0-9.^=_-]{1,30}$/.test(symbol))throw new Error("Use a valid ticker such as RELIANCE.NS or TCS.NS.");
 const url=`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=6mo&interval=1d`;
 const res=await fetch(url);
 if(!res.ok)throw new Error(`Public price endpoint returned HTTP ${res.status}; it may be blocked, delayed or rate-limited.`);
 const json=await res.json(),r=json?.chart?.result?.[0];
 if(!r)throw new Error(json?.chart?.error?.description||"No chart data returned for this symbol.");
 const q=r.indicators?.quote?.[0],ts=r.timestamp||[];
 const candles=ts.map((t,i)=>({date:new Date(t*1000).toISOString().slice(0,10),open:q?.open?.[i],high:q?.high?.[i],low:q?.low?.[i],close:q?.close?.[i],volume:q?.volume?.[i]})).filter(x=>Number.isFinite(x.close)&&Number.isFinite(x.high)&&Number.isFinite(x.low));
 if(!candles.length)throw new Error("No usable daily candles returned.");
 return{symbol,candles,currency:r.meta?.currency||"Unknown",exchange:r.meta?.exchangeName||"Unknown",source:"Yahoo Finance public chart endpoint (unofficial; may be delayed)"};
}
