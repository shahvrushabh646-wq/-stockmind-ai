import{AGENTS,runAgents}from"./agents.js";
import{AGENT_SOURCES}from"./agentSources.js";
import{getPriceHistory}from"./data.js";
import{makeReport}from"./report.js";
const $=id=>document.getElementById(id);
const grid=$("agents"),form=$("researchForm"),btn=$("researchBtn");
const status=$("runStatus");
let mode="both",running=false;
function safe(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function logActivity(message){const box=$("activityLog");if(!box)return;const p=document.createElement("p");p.textContent=new Date().toLocaleTimeString()+" · "+message;box.prepend(p);while(box.children.length>12)box.lastElementChild.remove();}
function render(states={}){states=Object.fromEntries(AGENTS.map(a=>[a.id,states[a.id]||"unavailable"]));grid.innerHTML=AGENTS.map((a,i)=>{const links=AGENT_SOURCES[a.id]||[];return '<div class="agent '+(states[a.id]==="running"?"active":"")+'"><span class="num">AGENT '+String(i+1).padStart(2,"0")+'</span><b>'+safe(a.name)+'</b><small>'+safe(a.role)+'</small><div class="state">'+(states[a.id]==="done"?"✓ Completed":states[a.id]==="running"?"◌ Working":states[a.id]==="unavailable"?"! Source not connected":"○ Standby")+'</div><div class="agentlinks">'+links.map(x=>'<a href="'+safe(x.url)+'" target="_blank" rel="noopener noreferrer">'+safe(x.label)+'</a>').join("")+'</div></div>';}).join("");}
function display(r){
 $("report").classList.remove("hidden");$("reportTitle").textContent=r.symbol+" · Research report";$("reportTime").textContent="Generated "+r.generated+" · "+r.source;
 $("verdict").textContent=r.verdict;$("summary").textContent=r.summary;
 $("known").innerHTML=r.known.map(x=>"<li>"+safe(x)+"</li>").join("");
 $("missing").innerHTML=r.missing.map(x=>"<li>"+safe(x)+"</li>").join("");
 $("risks").innerHTML=r.risks.map(x=>"<li>"+safe(x)+"</li>").join("");
 $("findings").innerHTML=AGENTS.map(a=>'<article class="finding"><b>'+safe(a.name)+'</b><p>'+safe(r.agents[a.id]?.finding||"No finding")+'</p><p class="findinglinks">'+(AGENT_SOURCES[a.id]||[]).map(x=>'<a href="'+safe(x.url)+'" target="_blank" rel="noopener noreferrer">'+safe(x.label)+'</a>').join(" · ")+'</p></article>').join("");
 if(r.error){const n=document.createElement("p");n.className="warning";n.textContent="Price data warning: "+r.error;$("summary").append(n);}
 $("report").scrollIntoView({behavior:"smooth",block:"start"});
}
async function start(symbol){
 if(running)return;running=true;btn.disabled=true;status.textContent="Researching "+symbol+"…";$("report").classList.add("hidden");
 const states=Object.fromEntries(AGENTS.map(a=>[a.id,"unavailable"]));states.technical="running";render(states);
 logActivity("Research task accepted for "+symbol+".");
 logActivity("Candle Analyst is requesting six months of daily OHLCV history.");
 let market=null,error=null;try{market=await getPriceHistory(symbol);}catch(e){error=e.message;}
 const agents=runAgents(market?.candles,market?.source);
 states.technical=market?.candles?.length>=50?"done":"unavailable";
 states.volume=market?.candles?.length>=22?"done":"unavailable";
 for(const a of AGENTS){if(!["technical","volume"].includes(a.id))states[a.id]="unavailable";}
 render(states);
 logActivity(market?.candles?.length>=50?"Candle Analyst calculated trend, RSI, MACD, Bollinger Bands, ATR, relative volume, basic candle patterns and scenario levels.":"Candle Analyst could not verify sufficient daily OHLCV history: "+(error||"insufficient candles")+".");
 logActivity(market?.candles?.length>=22?"Volume Analyst calculated chart relative volume; official delivery data remains unverified.":"Volume Analyst could not calculate relative volume.");
 logActivity("Eight other specialist data feeds are not connected; missing evidence is disclosed, not fabricated.");
 logActivity("Lead analyst is compiling the technical view and risk checklist.");
 display(makeReport(symbol,market,agents,error));status.textContent=error?"Finished with source warning":"Technical research completed · other evidence feeds missing";logActivity("Research report published. Verdict: "+$("verdict").textContent+".");
 running=false;btn.disabled=false;
}
form?.addEventListener("submit",e=>{e.preventDefault();const s=$("symbol").value.trim();if(s)start(s);});
document.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{mode=b.dataset.mode;document.querySelectorAll("[data-mode]").forEach(x=>x.classList.toggle("active",x===b));}));
render();


let lastScanActivityKey="";
async function loadAutomaticScan(){
 const meta=$("scanMeta"),rows=$("scanRows"),notice=$("scanNotice");
 try{
  const response=await fetch("./docs/latest-scan.json?refresh="+Date.now(),{cache:"no-store"});
  if(!response.ok)throw new Error("Saved scan is not available yet.");
  const data=await response.json();
  const hasRun=Boolean(data.generated_at)&&data.scan_status!=="not_run_yet";
  let latestRun=null;
  try{
   const wr=await fetch("https://api.github.com/repos/shahvrushabh646-wq/-stockmind-ai/actions/workflows/445386973/runs?per_page=1",{cache:"no-store",headers:{"Accept":"application/vnd.github+json"}});
   if(wr.ok){const wd=await wr.json();latestRun=wd.workflow_runs?.[0]||null;}
  }catch(_){}
  const scanRunning=latestRun&&["queued","in_progress"].includes(latestRun.status);
  const scanFailed=latestRun&&latestRun.status==="completed"&&latestRun.conclusion!=="success";
  meta.innerHTML=[
   "Status: "+(hasRun?(data.scan_status||"unknown"):"Waiting for first scan"),
   "Universe: "+(hasRun?(data.universe_count??"—"):"Not loaded"),
   "NSE listings: "+(hasRun?(data.nse_listing_count??"—"):"—"),
   "BSE listings: "+(hasRun?(data.bse_listing_count??"—"):"—"),
   "Scanned: "+(hasRun?(data.scanned_count??0):"—"),
   "Coverage: "+(hasRun?(data.data_coverage_pct??0)+"%":"—"),
   "Failed: "+(hasRun?(data.failed_count??0):"—"),
   "Updated: "+(hasRun?new Date(data.generated_at).toLocaleString():"Not run")
  ].map(x=>"<span>"+safe(x)+"</span>").join("");
  const candidates=hasRun?(data.candidates||[]).slice(0,10):[];
  rows.innerHTML=candidates.length?candidates.map((x,i)=>"<tr><td>"+(i+1)+". "+safe(x.symbol)+" <small>("+safe((x.exchanges||[]).join("+"))+")</small></td><td>"+x.score+"/100</td><td>"+x.last_close+"</td><td>"+(x.return_20d_pct>0?"+":"")+x.return_20d_pct+"%</td><td>"+(x.relative_volume==null?"—":x.relative_volume+"x")+"</td><td class='candidate'>"+safe(x.classification)+"</td></tr>").join(""):"<tr><td colspan='6'>"+(hasRun?"No stocks passed all three core trend checks in the latest scan. No forced picks.":"The first scheduled scan has not completed. No market coverage or stock results are available yet.")+"</td></tr>";
  const reportNotice=hasRun?(data.important_limit||data.method||"Technical scan results only."):"No successful scan report has been published yet. No market coverage or candidate count can be assumed.";
  if(scanRunning){
   const started=latestRun.run_started_at||latestRun.created_at;
   notice.textContent="AUTOMATIC SCAN "+latestRun.status.toUpperCase()+" · Started "+new Date(started).toLocaleString()+". The scanner is still processing the exchange universe; results will appear after the report is published. "+(hasRun?"Previous published report remains visible. ":"")+"Live workflow: https://github.com/shahvrushabh646-wq/-stockmind-ai/actions/runs/"+latestRun.id;
  }else if(scanFailed){
   notice.textContent="LATEST AUTOMATIC SCAN FAILED ("+(latestRun.conclusion||"unknown")+"). No fresh scan result has been published. Open GitHub Actions to inspect the scanner and data-source errors: "+latestRun.html_url;
  }else{
   notice.textContent=reportNotice+(hasRun?"":" Check the latest workflow in GitHub Actions before assuming the scan has run.");
  }
  const activityKey=hasRun?(data.generated_at+"|"+data.scanned_count+"|"+data.universe_count):"waiting";
  if(activityKey!==lastScanActivityKey){
   lastScanActivityKey=activityKey;
   if(hasRun)logActivity("Saved scan loaded: "+data.scanned_count+" of "+data.universe_count+" companies have price data (coverage "+data.data_coverage_pct+"%).");
   else logActivity("Waiting for the first successful exchange-universe scan. No scan result has been published yet.");
  }
 }catch(error){
  meta.innerHTML="<span>Scan status unavailable</span>";
  notice.textContent="Saved scan could not be loaded: "+error.message+" Check the latest StockMind scheduled market scan run in GitHub Actions.";
  if(lastScanActivityKey!=="error")logActivity("Could not load saved scan: "+error.message);
  lastScanActivityKey="error";
 }
}
loadAutomaticScan();
setInterval(loadAutomaticScan,120000);
