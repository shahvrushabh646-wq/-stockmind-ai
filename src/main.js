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
function render(states={}){grid.innerHTML=AGENTS.map((a,i)=>{const links=AGENT_SOURCES[a.id]||[];return '<div class="agent '+(states[a.id]==="running"?"active":"")+'"><span class="num">AGENT '+String(i+1).padStart(2,"0")+'</span><b>'+safe(a.name)+'</b><small>'+safe(a.role)+'</small><div class="state">'+(states[a.id]==="done"?"✓ Completed":states[a.id]==="running"?"◌ Working":states[a.id]==="unavailable"?"! Source not connected":"○ Standby")+'</div><div class="agentlinks">'+links.map(x=>'<a href="'+safe(x.url)+'" target="_blank" rel="noopener noreferrer">'+safe(x.label)+'</a>').join("")+'</div></div>';}).join("");}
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
 const states=Object.fromEntries(AGENTS.map(a=>[a.id,"standby"]));states.technical="running";render(states);
 logActivity("Research task accepted for "+symbol+".");
 logActivity("Technical Trend agent is requesting daily price history.");
 let market=null,error=null;try{market=await getPriceHistory(symbol);}catch(e){error=e.message;}
 states.technical=market?.candles?.length>=50?"done":"unavailable";render(states);
 logActivity(market?.candles?.length>=50?"Technical agent received price candles and calculated trend measures.":"Technical agent could not verify price history: "+(error||"insufficient candles")+".");
 const agents=runAgents(market?.candles,market?.source);
 for(const a of AGENTS){if(a.id!=="technical")states[a.id]="unavailable";}render(states);
 logActivity("Other specialist roles returned explicit data gaps; no unconnected source was treated as verified.");
 logActivity("Lead analyst is compiling the evidence and risk checklist.");
 display(makeReport(symbol,market,agents,error));status.textContent=error?"Finished with source warning":"Research completed · evidence gaps disclosed";logActivity("Research report published. Verdict: "+$("verdict").textContent+".");
 running=false;btn.disabled=false;
}
form?.addEventListener("submit",e=>{e.preventDefault();const s=$("symbol").value.trim();if(s)start(s);});
document.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{mode=b.dataset.mode;document.querySelectorAll("[data-mode]").forEach(x=>x.classList.toggle("active",x===b));}));
render();


async function loadAutomaticScan(){
 const meta=$("scanMeta"),rows=$("scanRows"),notice=$("scanNotice");
 try{
  const response=await fetch("./docs/latest-scan.json?refresh="+Date.now(),{cache:"no-store"});
  if(!response.ok)throw new Error("Saved scan is not available yet.");
  const data=await response.json();
  meta.innerHTML=[
   "Status: "+(data.scan_status||"unknown"),
   "Universe: "+(data.universe_count??"—"),
   "NSE listings: "+(data.nse_listing_count??"—"),
   "BSE listings: "+(data.bse_listing_count??"—"),
   "Scanned: "+(data.scanned_count??0),
   "Coverage: "+(data.data_coverage_pct??0)+"%",
   "Failed: "+(data.failed_count??0),
   "Updated: "+(data.generated_at?new Date(data.generated_at).toLocaleString():"Not run")
  ].map(x=>"<span>"+safe(x)+"</span>").join("");
  const candidates=(data.candidates||[]).slice(0,10);
  rows.innerHTML=candidates.length?candidates.map((x,i)=>"<tr><td>"+(i+1)+". "+safe(x.symbol)+" <small>("+safe((x.exchanges||[]).join("+"))+")</small></td><td>"+x.score+"/100</td><td>"+x.last_close+"</td><td>"+(x.return_20d_pct>0?"+":"")+x.return_20d_pct+"%</td><td>"+(x.relative_volume==null?"—":x.relative_volume+"x")+"</td><td class='candidate'>"+safe(x.classification)+"</td></tr>").join(""):"<tr><td colspan='6'>No stocks passed all three core trend checks in the latest scan. No forced picks.</td></tr>";
  notice.textContent=data.important_limit||data.method||"Technical scan results only.";
  logActivity("Latest exchange-wide scan loaded: "+(data.scanned_count||0)+" of "+(data.universe_count||0)+" companies have price data.");
 }catch(error){
  meta.innerHTML="<span>Waiting for first successful scheduled scan</span>";
  notice.textContent=error.message+" Open GitHub → Actions → StockMind scheduled market scan and run it once manually if needed.";
 }
}
loadAutomaticScan();
setInterval(loadAutomaticScan,120000);
