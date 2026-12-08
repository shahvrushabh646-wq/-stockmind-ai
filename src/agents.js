export const AGENTS=[
{id:"market",name:"Market Regime",role:"NIFTY trend, breadth and volatility context."},
{id:"fundamental",name:"Fundamental Quality",role:"Revenue, earnings, margins, debt and cash flow."},
{id:"technical",name:"Technical Trend",role:"Trend, moving averages, momentum and price structure."},
{id:"volume",name:"Volume & Delivery",role:"Volume participation and delivery confirmation."},
{id:"institutional",name:"FII / DII Holdings",role:"Institutional ownership and shareholding changes."},
{id:"promoter",name:"Promoter Governance",role:"Promoter holding, pledge and corporate disclosures."},
{id:"news",name:"News & Filings",role:"Results, exchange announcements and material events."},
{id:"valuation",name:"Valuation",role:"PE, PB and peer comparison using verified data."},
{id:"sector",name:"Sector & Macro",role:"Sector strength, peers and macro risk."},
{id:"risk",name:"Risk & Skeptic",role:"Challenges evidence, missing data and invalidation."}
];

export function runAgents(candles,priceSource){
 const out={};
 for(const a of AGENTS)out[a.id]={name:a.name,finding:"Not verified in this build. No number or conclusion has been invented.",confidence:"Low"};
 out.market.finding="Official NIFTY 50 / NIFTY 200 market breadth feed is not connected. Check the broad market before interpreting a single stock.";
 out.fundamental.finding="Latest quarterly and annual statements are not connected. Revenue, profit, margins, debt and cash flow are withheld pending verified filings.";
 out.technical=technical(candles,priceSource);
 out.volume.finding="Daily chart volume may be present, but NSE/BSE delivery percentage and delivery quantity are not verified.";
 out.institutional.finding="Latest FII/DII ownership and quarter-on-quarter shareholding changes are not connected.";
 out.promoter.finding="Promoter holding and pledged-share percentage are not connected. Verify the latest exchange shareholding pattern.";
 out.news.finding="Live news and corporate announcements are not fetched in this build. Review NSE/BSE filings and company investor relations.";
 out.valuation.finding="PE, PB, EV/EBITDA and peer comparisons are withheld because a verified financial dataset is not connected.";
 out.sector.finding="Sector relative strength, peer breadth and macro calendar are not connected.";
 out.risk.finding="Evidence gap is material. Price history alone cannot establish a trade thesis; missing fundamental, event and ownership checks force caution.";
 return out;
}
function technical(candles,source){
 if(!candles||candles.length<50)return{name:"Technical Trend",finding:"Insufficient daily candles for a 20/50-session trend check.",confidence:"Low"};
 const c=candles.map(x=>x.close),last=c.at(-1),s20=avg(c.slice(-20)),s50=avg(c.slice(-50));
 const high=Math.max(...candles.slice(-20).map(x=>x.high)),low=Math.min(...candles.slice(-20).map(x=>x.low));
 const trend=last>s20&&s20>s50?"Positive 20/50-session structure":last<s20&&s20<s50?"Negative 20/50-session structure":"Mixed 20/50-session structure";
 return{name:"Technical Trend",finding:`${trend}. Last close ${last.toFixed(2)}; SMA20 ${s20.toFixed(2)}; SMA50 ${s50.toFixed(2)}; 20-session range ${low.toFixed(2)}–${high.toFixed(2)}. Source: ${source}.`,confidence:"Arithmetic only; low for trade decision"};
}
function avg(a){return a.reduce((x,y)=>x+y,0)/a.length;}
