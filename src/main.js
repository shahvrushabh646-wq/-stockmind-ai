import{AGENTS,runAgents}from"./agents.js";
import{getPriceHistory}from"./data.js";
import{makeReport}from"./report.js";
const $=id=>document.getElementById(id);
const grid=$("agents"),form=$("researchForm"),btn=$("researchBtn");
const status=$("runStatus");
let mode="both",running=false;
function safe(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function render(states={}){grid.innerHTML=AGENTS.map((a,i)=>'<div class="agent"><span class="num">AGENT '+String(i+1).padStart(2,"0")+'</span><b>'+a.name+'</b><small>'+a.role+'</small><div class="state">'+(states[a.id]==="done"?"✓ Reviewed":states[a.id]==="running"?"◌ Running":"○ Standby")+'</div></div>').join("");}
function display(r){
 $("report").classList.remove("hidden");$("reportTitle").textContent=r.symbol+" · Research report";$("reportTime").textContent="Generated "+r.generated+" · "+r.source;
 $("verdict").textContent=r.verdict;$("summary").textContent=r.summary;
 $("known").innerHTML=r.known.map(x=>"<li>"+safe(x)+"</li>").join("");
 $("missing").innerHTML=r.missing.map(x=>"<li>"+safe(x)+"</li>").join("");
 $("risks").innerHTML=r.risks.map(x=>"<li>"+safe(x)+"</li>").join("");
 $("findings").innerHTML=AGENTS.map(a=>'<article class="finding"><b>'+safe(a.name)+'</b><p>'+safe(r.agents[a.id]?.finding||"No finding")+'</p></article>').join("");
 if(r.error){const n=document.createElement("p");n.className="warning";n.textContent="Price data warning: "+r.error;$("summary").append(n);}
 $("report").scrollIntoView({behavior:"smooth",block:"start"});
}
async function start(symbol){
 if(running)return;running=true;btn.disabled=true;status.textContent="Researching "+symbol+"…";$("report").classList.add("hidden");
 const states=Object.fromEntries(AGENTS.map(a=>[a.id,"running"]));render(states);
 let market=null,error=null;try{market=await getPriceHistory(symbol);}catch(e){error=e.message;}
 const agents=runAgents(market?.candles,market?.source);
 for(const a of AGENTS){states[a.id]="done";}render(states);
 display(makeReport(symbol,market,agents,error));status.textContent=error?"Finished with source warning":"Research completed · evidence gaps disclosed";
 running=false;btn.disabled=false;
}
form?.addEventListener("submit",e=>{e.preventDefault();const s=$("symbol").value.trim();if(s)start(s);});
document.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{mode=b.dataset.mode;document.querySelectorAll("[data-mode]").forEach(x=>x.classList.toggle("active",x===b));}));
render();
