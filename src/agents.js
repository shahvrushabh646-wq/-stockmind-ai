export const AGENTS=[
{id:"market",name:"Market Regime",role:"NIFTY trend, breadth and volatility context."},
{id:"fundamental",name:"Fundamental Quality",role:"Revenue, earnings, margins, debt and cash flow."},
{id:"technical",name:"Technical & Candle Analyst",role:"Multi-timeframe trend, candle patterns, momentum and strategy checks."},
{id:"volume",name:"Volume & Delivery",role:"Volume participation, relative volume and official delivery confirmation."},
{id:"institutional",name:"FII / DII Holdings",role:"Institutional ownership and shareholding changes."},
{id:"promoter",name:"Promoter Governance",role:"Promoter holding, pledge and corporate disclosures."},
{id:"news",name:"News & Filings",role:"Results, exchange announcements and material events."},
{id:"valuation",name:"Valuation",role:"PE, PB and peer comparison using verified data."},
{id:"sector",name:"Sector & Macro",role:"Sector strength, peers and macro risk."},
{id:"risk",name:"Risk & Skeptic",role:"Challenges evidence, missing data and invalidation."}
];

export function runAgents(candles,priceSource){
 const out={};
 for(const a of AGENTS)out[a.id]={name:a.name,finding:"Not connected to a verified data feed in this build. No conclusion or number has been invented.",confidence:"Unavailable"};
 out.market.finding="Market index, India VIX, breadth and global-market feeds are not yet ingested automatically. Market regime is unverified.";
 out.fundamental.finding="Latest quarterly/annual statements are not yet parsed automatically. Revenue, profit, margins, debt and cash flow remain unverified.";
 out.technical=technical(candles,priceSource);
 out.volume=volumeAgent(candles);
 out.institutional.finding="Official FII/DII shareholding patterns and quarter-on-quarter changes are not yet ingested. No ownership figure is assumed.";
 out.promoter.finding="Promoter holding, pledged shares and insider disclosures are not yet parsed from exchange filings.";
 out.news.finding="Live company news and NSE/BSE announcements are not yet collected automatically. Event risk remains unverified.";
 out.valuation.finding="PE, PB, EV/EBITDA and peer comparisons require verified financial statements and price snapshots; unavailable in this build.";
 out.sector.finding="Sector index relative strength and peer breadth are not yet calculated from verified sector feeds.";
 out.risk.finding="Critical evidence gaps remain across market regime, fundamentals, ownership, governance, news and valuation. A technical setup alone is not sufficient for a trade recommendation.";
 return out;
}
function technical(candles,source){
 if(!candles||candles.length<50)return{name:"Technical & Candle Analyst",finding:"Insufficient daily candles for reliable multi-strategy checks; at least 50 valid observations are required.",confidence:"Unavailable"};
 const rows=candles.filter(x=>[x.open,x.high,x.low,x.close].every(Number.isFinite));
 if(rows.length<50)return{name:"Technical & Candle Analyst",finding:"Insufficient valid OHLC candles.",confidence:"Unavailable"};
 const c=rows.map(x=>x.close),v=rows.map(x=>Number(x.volume)||0),last=rows.at(-1),prev=rows.at(-2),close=last.close;
 const sma20=avg(c.slice(-20)),sma50=avg(c.slice(-50)),ema20=ema(c,20),ema50=ema(c,50);
 const rsi14=rsi(c,14),macdData=macd(c),bb= Bollinger(c.slice(-20));
 const tr=rows.slice(-14).map((x,i)=>Math.max(x.high-x.low,Math.abs(x.high-(rows[Math.max(0,rows.length-15+i)].close)),Math.abs(x.low-(rows[Math.max(0,rows.length-15+i)].close))));
 const atr14=avg(tr),avgVol=avg(v.slice(-21,-1)),relVol=avgVol>0?v.at(-1)/avgVol:null;
 const recent=rows.slice(-20),resistance=Math.max(...recent.slice(0,-1).map(x=>x.high)),support=Math.min(...recent.slice(0,-1).map(x=>x.low));
 const body=Math.abs(last.close-last.open),range=Math.max(last.high-last.low,1e-9),upper=last.high-Math.max(last.open,last.close),lower=Math.min(last.open,last.close)-last.low;
 const patterns=[];
 if(last.close>last.open&&prev.close<prev.open&&last.close>=prev.open&&last.open<=prev.close)patterns.push("bullish engulfing");
 if(last.close<last.open&&prev.close>prev.open&&last.open>=prev.close&&last.close<=prev.open)patterns.push("bearish engulfing");
 if(body/range<0.12)patterns.push("small-body / indecision candle");
 if(lower/range>0.6&&body/range<0.3)patterns.push("long lower-wick rejection");
 if(upper/range>0.6&&body/range<0.3)patterns.push("long upper-wick rejection");
 const weekly=rows.length>=100?rows.slice(-25).filter((x,i)=>i%5===4).map(x=>x.close):[];
 const weeklyTrend=weekly.length>=5?(weekly.at(-1)>avg(weekly.slice(-5))?"weekly close above 5-week average":"weekly close below 5-week average"):"weekly view unavailable";
 const checks=[
  ["Close above SMA20",close>sma20],["SMA20 above SMA50",sma20>sma50],
  ["Close above EMA20",close>ema20],["EMA20 above EMA50",ema20>ema50],
  ["RSI bullish zone (50–70)",rsi14>=50&&rsi14<=70],
  ["MACD above signal",macdData.macd>macdData.signal],
  ["Relative volume above 1.5x",relVol!==null&&relVol>=1.5],
  ["Close above Bollinger midline",close>bb.mid],
  ["Positive 5-session momentum",c.length>=6&&close>c.at(-6)]
 ];
 const positives=checks.filter(x=>x[1]).length,score=Math.round(positives/checks.length*100);
 const direction=score>=67?"Bullish technical bias":score<=33?"Bearish technical bias":"Mixed / neutral technical bias";
 const candle=patterns.length?patterns.join(", "):"no strong basic reversal candle detected";
 const momentum5=(close/c.at(-6)-1)*100,momentum20=(close/c.at(-21)-1)*100;
 const nextUp=Number((resistance+0.1*atr14).toFixed(2)),nextDown=Number((support-0.1*atr14).toFixed(2));
 const lines=checks.map(x=>(x[1]?"PASS: ":"NOT PASS: ")+x[0]).join("; ");
 return{name:"Technical & Candle Analyst",finding:`${direction} (${score}/100 technical checklist score; not a probability). Last close ${close.toFixed(2)}. SMA20 ${sma20.toFixed(2)}, SMA50 ${sma50.toFixed(2)}, EMA20 ${ema20.toFixed(2)}, EMA50 ${ema50.toFixed(2)}. RSI14 ${rsi14.toFixed(1)}; MACD ${macdData.macd.toFixed(3)} vs signal ${macdData.signal.toFixed(3)}; Bollinger mid ${bb.mid.toFixed(2)} / upper ${bb.upper.toFixed(2)} / lower ${bb.lower.toFixed(2)}. ATR14 ${atr14.toFixed(2)}. Relative volume ${relVol===null?"unavailable":relVol.toFixed(2)+"x"}. 5-session return ${momentum5.toFixed(2)}%; 20-session return ${momentum20.toFixed(2)}%. Candle: ${candle}. ${weeklyTrend}. 20-session support ${support.toFixed(2)}; resistance ${resistance.toFixed(2)}. Scenario only: bullish confirmation above ${nextUp}; bearish breakdown below ${nextDown}. Checklist: ${lines}. Source: ${source}. Daily candles only; not an intraday signal.`,confidence:"Calculated from returned OHLCV; source is unofficial/delayed and technical-only"};
}
function volumeAgent(candles){
 if(!candles||candles.length<22)return{name:"Volume & Delivery",finding:"Insufficient candles to calculate relative volume.",confidence:"Unavailable"};
 const vols=candles.map(x=>Number(x.volume)||0),base=avg(vols.slice(-21,-1)),last=vols.at(-1);
 return{name:"Volume & Delivery",finding:`Chart volume ${last.toLocaleString("en-IN")}; versus prior 20-session average ${base.toLocaleString("en-IN")}, relative volume ${base>0?(last/base).toFixed(2)+"x":"unavailable"}. Official NSE/BSE delivery percentage and delivery quantity are not connected, so delivery confirmation is unavailable.`,confidence:"Chart volume only; delivery data unverified"};
}
function avg(a){return a.length?a.reduce((x,y)=>x+y,0)/a.length:0;}
function ema(values,period){const k=2/(period+1);let out=values[0];for(let i=1;i<values.length;i++)out=values[i]*k+out*(1-k);return out;}
function rsi(values,period){let gain=0,loss=0;for(let i=values.length-period;i<values.length;i++){const d=values[i]-values[i-1];if(d>0)gain+=d;else loss-=d;}if(loss===0)return 100;const rs=(gain/period)/(loss/period);return 100-100/(1+rs);}
function macd(values){const e12=ema(values,12),e26=ema(values,26);const macdLine=e12-e26;const series=[];for(let i=25;i<values.length;i++)series.push(ema(values.slice(0,i+1),12)-ema(values.slice(0,i+1),26));return{macd:macdLine,signal:ema(series.slice(-9),9)};}
function Bollinger(values){const mid=avg(values),sd=Math.sqrt(avg(values.map(x=>(x-mid)**2)));return{mid,upper:mid+2*sd,lower:mid-2*sd};}
