import { createInterfaceTour } from "./interfaceTour.js";

const STORAGE_PREFIX="neuronet:onboarding:v1:";
const STARTER_TOOLS=["tasks","memory","exam"];
export const LEARNER_PATHS={
 foundations:{
  title:"Build strong study foundations",
  summary:"A clear, guided route from schoolwork to durable understanding and exam practice.",
  guidance:"Start with one real commitment, practise retrieving what you learn, attempt exam questions and let Scheduler help organise the next useful session.",
  tools:["tasks","memory","exam"],
  firstAction:"Add one assignment or topic you want to understand, then practise recalling it."
 },
 efficiency:{
  title:"Work efficiently and offload the admin",
  summary:"Connect your workload, evidence and revision so less mental effort goes into managing the system.",
  guidance:"Use Tasks and Scheduler to hold the plan, Memory and Exam Questions to generate learning evidence, and Tracker/Error Log to see where effort is paying off or marks are being lost. Inspect and override decisions whenever needed.",
  tools:["tasks","memory","exam","scheduler","tracker"],
  firstAction:"Capture your current commitments, then inspect what Scheduler proposes and why."
 },
 research:{
  title:"Research and deep work",
  summary:"Work with sources, connected ideas, questions and long-form thinking without losing the learning loop.",
  guidance:"Use Analysis to work through sources, Mindmap to connect concepts, Journal to develop your thinking, and Tasks/Scheduler to protect and revisit important work. Memory and Exam Questions remain available when retrieval or formal assessment matters.",
  tools:["analysis","mindmap","journal","tasks"],
  firstAction:"Bring one source or research question into Analysis, then link the ideas you want to revisit."
 }
};
export function learnerPathToolIds(path="foundations",defs={}){
 const selected=LEARNER_PATHS[path]||LEARNER_PATHS.foundations;
 return selected.tools.filter(id=>Object.prototype.hasOwnProperty.call(defs||{},id));
}
const FLOW=[
 {n:"01",title:"Capture the work",body:"Tasks keeps assignments and revision commitments visible. Analysis is available when you need to work through a source or build connected notes; you do not need to organise everything before you start.",first:"Add one real assignment or revision commitment. Keep the next action clear and concrete.",tools:["tasks","analysis"]},
 {n:"02",title:"Retrieve what you understand",body:"Memory is for practising recall, not simply storing notes. Try to reconstruct an explanation first, then check what you missed and strengthen it through retrieval.",first:"Open a deck, try to answer before revealing the back, then record whether you knew it.",tools:["memory"]},
 {n:"03",title:"Practise with real questions",body:"Exam Questions lets you attempt full questions, self-mark and keep a record of outcomes. Start with the question itself; specialist mapping and analytics can wait until they are useful.",first:"Attempt a whole question before opening the mark scheme. Then self-mark and record what you missed.",tools:["exam","tracker"]},
 {n:"04",title:"Decide what comes next",body:"Scheduler can organise reviews and other learning work into manageable sessions. You can inspect the plan, change it and return to the work without manually rebuilding the whole routine.",first:"Review the proposed sessions against your actual availability, then adjust anything that does not fit.",tools:["scheduler"]}
];
export function onboardingStorageKey(name="neuronet"){return STORAGE_PREFIX+encodeURIComponent(String(name||"neuronet"));}
export function defaultStarterToolIds(defs={}){return STARTER_TOOLS.filter(id=>Object.prototype.hasOwnProperty.call(defs,id));}
export function normalizeToolSelection(selection,defs={}){const valid=new Set(Object.keys(defs||{}));return [...new Set((Array.isArray(selection)?selection:[]).map(x=>String(x||"").trim()).filter(x=>x&&valid.has(x)))];}
export function shouldOfferOnboarding({status,hasData=false,pinnedCount=0}={}){return !["completed","skipped"].includes(status)&&!hasData&&Number(pinnedCount||0)===0;}
function esc(v){return String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");}
function readState(name){try{const v=JSON.parse(localStorage.getItem(onboardingStorageKey(name))||"null");return v&&typeof v==="object"?v:null;}catch{return null;}}
function writeState(name,value){try{localStorage.setItem(onboardingStorageKey(name),JSON.stringify(value));}catch(e){console.warn("[ONBOARDING] Setup state could not be saved:",e);}}
const CSS=[
".nn-onboard,.nn-catalogue{position:fixed;inset:0;z-index:1200;display:grid;place-items:center;padding:22px;background:rgba(5,12,18,.72);backdrop-filter:blur(13px)}",
".nn-onboard[hidden],.nn-catalogue[hidden],.nn-demo-banner[hidden]{display:none!important}",
".nn-onboard-dialog,.nn-catalogue-dialog{width:min(100%,960px);max-height:90vh;overflow:auto;background:var(--panel-strong,var(--bg-2));color:var(--text-main);border:1px solid var(--glass-border);border-radius:20px;box-shadow:0 24px 80px rgba(0,0,0,.42)}",
".nn-onboard-dialog{display:grid;grid-template-columns:230px minmax(0,1fr);min-height:590px}.nn-onboard-rail{padding:26px 20px;border-right:1px solid var(--glass-border);background:rgba(var(--overlay-rgb),.035);display:flex;flex-direction:column}",
".nn-onboard-eyebrow,.nn-onboard-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:800;color:var(--accent)}.nn-onboard-rail h2{font-size:23px;line-height:1.13;letter-spacing:-.035em;margin:22px 0 8px}",
".nn-onboard-rail p,.nn-onboard-rail-foot{font-size:12px;line-height:1.55;color:var(--text-muted);margin:0}.nn-onboard-progress{display:grid;gap:8px;margin-top:28px}",
".nn-onboard-progress button{display:flex;align-items:center;gap:9px;text-align:left;border:0;background:transparent;color:var(--text-muted);font:inherit;font-size:12px;padding:7px 4px;border-radius:9px;cursor:pointer}.nn-onboard-progress button[aria-current=step]{background:rgba(var(--overlay-rgb),.08);color:var(--text-main);font-weight:750}",
".nn-onboard-progress span{width:25px;height:25px;border:1px solid var(--glass-border);border-radius:50%;display:grid;place-items:center;flex:none}.nn-onboard-progress button[aria-current=step] span{background:var(--accent);color:#071b17;border-color:transparent}.nn-onboard-rail-foot{margin-top:auto;padding-top:22px}",
".nn-onboard-main{padding:28px 32px;display:flex;flex-direction:column;min-width:0}.nn-onboard-top,.nn-onboard-footer,.nn-onboard-footer-left,.nn-onboard-footer-right{display:flex;align-items:center;justify-content:space-between;gap:9px}",
".nn-onboard-close,.nn-catalogue-close{width:36px;height:36px;border:1px solid var(--glass-border);border-radius:10px;background:transparent;color:var(--text-muted);font-size:20px;cursor:pointer}.nn-onboard-main h3{font-size:clamp(24px,3vw,32px);line-height:1.12;letter-spacing:-.04em;margin:18px 0 9px}",
".nn-onboard-intro{font-size:13px;line-height:1.6;color:var(--text-muted);margin:0 0 22px;max-width:680px}.nn-onboard-body{flex:1;min-height:280px}.nn-onboard-footer{border-top:1px solid var(--glass-border);padding-top:18px;margin-top:22px}",
".nn-onboard-btn{border:1px solid var(--glass-border);border-radius:10px;background:rgba(var(--overlay-rgb),.07);color:var(--text-main);font:inherit;font-size:12px;font-weight:700;padding:10px 14px;cursor:pointer}.nn-onboard-btn.primary{background:var(--accent);color:#071b17;border-color:transparent}.nn-onboard-btn.subtle{background:transparent;color:var(--text-muted)}",
".nn-onboard-btn:disabled{opacity:.4;cursor:not-allowed}.nn-onboard-theme-grid,.nn-onboard-tool-grid,.nn-onboard-flow{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}",
".nn-onboard-theme,.nn-onboard-tool{display:flex;align-items:center;gap:11px;text-align:left;border:1px solid var(--glass-border);border-radius:13px;background:rgba(var(--overlay-rgb),.035);color:var(--text-main);padding:12px;cursor:pointer;min-width:0}.nn-onboard-theme[aria-pressed=true],.nn-onboard-tool[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}",
".nn-onboard-swatches{display:flex;gap:3px;flex:none}.nn-onboard-swatches i{width:12px;height:36px;border-radius:4px;display:block}.nn-onboard-copy{display:grid;gap:4px;min-width:0}.nn-onboard-copy strong{font-size:13px}.nn-onboard-copy small{font-size:11px;line-height:1.4;color:var(--text-muted)}",
".nn-onboard-mode{display:flex;gap:8px;margin-top:16px}.nn-onboard-mode button{border:1px solid var(--glass-border);border-radius:9px;padding:8px 12px;background:transparent;color:var(--text-main);cursor:pointer}.nn-onboard-mode button[aria-pressed=true]{border-color:var(--accent);background:rgba(var(--overlay-rgb),.08)}",
".nn-onboard-path-picker{margin:0 0 18px}.nn-onboard-path-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.nn-onboard-path{display:flex;flex-direction:column;gap:7px;text-align:left;border:1px solid var(--glass-border);border-radius:12px;padding:12px;background:rgba(var(--overlay-rgb),.035);color:var(--text-main);cursor:pointer;min-width:0}.nn-onboard-path[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}.nn-onboard-path strong{font-size:12px}.nn-onboard-path span{font-size:10.5px;line-height:1.45;color:var(--text-muted)}.nn-onboard-path small{font-size:9.5px;line-height:1.45;color:var(--accent)}.nn-onboard-path-intro{grid-column:1/-1;border:1px solid var(--accent);border-radius:13px;padding:14px;margin-bottom:10px;background:rgba(var(--overlay-rgb),.035)}.nn-onboard-path-intro b{font-size:10px;letter-spacing:.12em;color:var(--accent)}.nn-onboard-path-intro h4{font-size:15px;margin:7px 0}.nn-onboard-path-intro p{font-size:11px;line-height:1.55;color:var(--text-muted);margin:6px 0}.nn-onboard-tool-group{margin:0 0 15px}.nn-onboard-tool-group h4{font-size:13px;margin:0 0 4px}.nn-onboard-tool-group>p{font-size:10.5px;color:var(--text-muted);margin:0 0 8px}.nn-onboard-tool-icon{width:32px;height:32px;border-radius:9px;display:grid;place-items:center;background:rgba(var(--overlay-rgb),.09);color:var(--accent);flex:none}.nn-onboard-note{font-size:11px;line-height:1.55;color:var(--text-muted);margin:12px 0 0}",
".nn-onboard-flow article,.nn-onboard-demo-card{border:1px solid var(--glass-border);border-radius:13px;padding:14px;background:rgba(var(--overlay-rgb),.035)}",
".nn-onboard-starter-set{border:1px solid var(--glass-border);border-radius:12px;padding:14px;background:rgba(var(--overlay-rgb),.025)}.nn-onboard-starter-set h4{margin:0 0 9px;font-size:13px}.nn-onboard-starter-set>div{display:flex;gap:7px;flex-wrap:wrap}.nn-onboard-starter-chip{border:1px solid var(--glass-border);border-radius:8px;padding:6px 9px;font-size:11px;color:var(--text-main);background:transparent;cursor:pointer}.nn-onboard-starter-chip[aria-pressed=true]{border-color:var(--accent);background:rgba(var(--accent-rgb),.12)}.nn-onboard-flow article b{font-size:10px;letter-spacing:.12em;color:var(--accent)}.nn-onboard-flow h4{font-size:14px;margin:8px 0 6px}",
".nn-onboard-flow p,.nn-onboard-demo-card p{font-size:11px;line-height:1.55;color:var(--text-muted);margin:0 0 10px}.nn-onboard-flow-tools{display:flex;gap:5px;flex-wrap:wrap}.nn-onboard-flow-tools button{border:1px solid var(--glass-border);border-radius:7px;background:transparent;color:var(--text-main);padding:6px 8px;font-size:10px;cursor:pointer}",
".nn-onboard-demo-badge{font-size:10px;font-weight:800;color:var(--accent);letter-spacing:.13em}.nn-onboard-demo-card h4{font-size:20px;margin:9px 0}.nn-onboard-demo-points{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 17px}.nn-onboard-demo-points span{border:1px solid var(--glass-border);border-radius:24px;padding:5px 8px;font-size:10px;color:var(--text-muted)}.nn-onboard-error{font-size:11px;color:var(--danger,#e66);margin-top:10px}",
".nn-catalogue-dialog{padding:26px;width:min(100%,920px)}.nn-catalogue-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}.nn-catalogue-head h3{font-size:25px;margin:0;letter-spacing:-.035em}.nn-catalogue-head p{font-size:12px;line-height:1.5;color:var(--text-muted);margin:6px 0 16px}",
".nn-catalogue-search{width:100%;border:1px solid var(--glass-border);border-radius:10px;padding:11px 12px;background:rgba(var(--overlay-rgb),.05);color:var(--text-main);font:inherit;margin-bottom:14px}.nn-catalogue-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.nn-catalogue-card{display:flex;flex-direction:column;gap:8px;border:1px solid var(--glass-border);border-radius:12px;padding:12px;background:rgba(var(--overlay-rgb),.035)}",
".nn-catalogue-card h4{font-size:12px;margin:0}.nn-catalogue-card p{flex:1;font-size:10.5px;line-height:1.5;color:var(--text-muted);margin:0}.nn-catalogue-card-top{display:flex;align-items:center;gap:8px}.nn-catalogue-card-top i{color:var(--accent)}.nn-catalogue-actions{display:flex;gap:6px}",
".nn-catalogue-actions button{flex:1;border:1px solid var(--glass-border);border-radius:7px;background:transparent;color:var(--text-main);padding:7px;font-size:10px;cursor:pointer}.nn-catalogue-actions button.primary{background:var(--accent);color:#071b17;border-color:transparent;font-weight:750}",
".nn-tool-browser-btn{width:100%;display:flex;justify-content:center;gap:8px;padding:9px;margin:8px 0 12px;border:1px dashed var(--glass-border);border-radius:9px;background:transparent;color:var(--text-muted);font:inherit;font-size:11px;cursor:pointer}",
".nn-demo-banner{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:1100;display:flex;align-items:center;gap:9px;max-width:calc(100vw - 20px);padding:8px 10px;border:1px solid var(--accent);border-radius:11px;background:var(--panel-strong,var(--bg-2));box-shadow:0 8px 28px rgba(0,0,0,.25);font-size:11px;color:var(--text-main)}.nn-demo-banner strong{color:var(--accent);white-space:nowrap}.nn-demo-banner span{color:var(--text-muted)}.nn-demo-banner button{border:1px solid var(--glass-border);border-radius:7px;padding:6px 8px;background:transparent;color:var(--text-main);font:inherit;cursor:pointer;white-space:nowrap}.nn-demo-banner button.primary{background:var(--accent);color:#071b17;border-color:transparent;font-weight:750}",
"@media(max-width:760px){.nn-onboard,.nn-catalogue{padding:8px;align-items:end}.nn-onboard-dialog{grid-template-columns:1fr;min-height:0;max-height:95vh}.nn-onboard-rail{padding:13px 16px;border:0;border-bottom:1px solid var(--glass-border)}.nn-onboard-rail h2{font-size:17px;margin:5px 0}.nn-onboard-rail p,.nn-onboard-rail-foot{display:none}.nn-onboard-progress{display:flex;gap:5px;margin-top:9px}.nn-onboard-progress button{font-size:0;padding:3px}.nn-onboard-progress span{width:23px;height:23px}.nn-onboard-main{padding:18px 16px}.nn-onboard-body{min-height:220px}.nn-catalogue-dialog{padding:19px 15px;max-height:95vh}.nn-catalogue-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.nn-demo-banner{left:7px;right:7px;transform:none;justify-content:space-between;gap:5px}.nn-demo-banner span{display:none}}",
"@media(max-width:760px){.nn-onboard-path-grid{grid-template-columns:1fr}}\n@media(max-width:460px){.nn-onboard-theme-grid,.nn-onboard-tool-grid,.nn-onboard-flow{grid-template-columns:1fr}.nn-onboard-main h3{font-size:24px}.nn-onboard-footer{align-items:stretch}.nn-onboard-btn{padding:9px 10px}.nn-catalogue-grid{grid-template-columns:1fr}}",
"@media(prefers-reduced-motion:reduce){.nn-onboard *,.nn-catalogue *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}"
].join("\n");

export function createOnboarding({
  toolDefinitions={},themes=[],getDatabaseName=()=> "neuronet",getPinnedTools,pinTool,unpinTool,replacePinnedTools,
  setPinnedToolsOrder,renderPinnedToolsSidebar,applyTheme,applyMode,getThemeId,getMode,openTool,enterDemoWorkspace
}={}) {
  const root=document.createElement("div");root.className="nn-onboard";root.hidden=true;root.setAttribute("aria-hidden","true");
  const catalogue=document.createElement("div");catalogue.className="nn-catalogue";catalogue.hidden=true;catalogue.setAttribute("aria-hidden","true");
  const banner=document.createElement("div");banner.className="nn-demo-banner";banner.hidden=true;
  banner.innerHTML='<strong>DEMO WORKSPACE</strong><span>Your sample changes stay separate and are not synced.</span><button type="button" data-demo-reset>Reset sample</button><button type="button" class="primary" data-demo-exit>Exit demo</button>';
  let step=0,themeId="graphite",mode="light",learnerPath="foundations",selected=new Set(),restoreFocus=null,catalogueTrigger=null,busy=false;
  const interfaceTour=createInterfaceTour({getDatabaseName});
  const name=()=>String(getDatabaseName?.()||"neuronet");
  const state=()=>readState(name());
  const setGlobalError=(message="")=>{const slot=root.querySelector("[data-onboard-global-error]");if(slot)slot.textContent=String(message||"");};
  const save=(status)=>writeState(name(),{status,step,learnerPath,selectedTools:[...selected],themeId,mode,updatedAt:Date.now()});
  function setAppearance(nextTheme=themeId,nextMode=mode){
    if(themes.some(t=>t.id===nextTheme)){themeId=nextTheme;applyTheme?.(themeId);}
    if(nextMode==="light"||nextMode==="dark"){mode=nextMode;applyMode?.(mode);}
  }
  async function setPins(){
    const ids=normalizeToolSelection([...selected],toolDefinitions);
    if(typeof replacePinnedTools==="function"){
      await replacePinnedTools(ids);
    }else{
      const current=await getPinnedTools(),known=new Set(current.map(x=>x.toolId));
      for(const item of current)if(!ids.includes(item.toolId))await unpinTool(item.toolId);
      for(const id of ids)if(!known.has(id))await pinTool(id);
      await setPinnedToolsOrder?.(ids);
    }
    await renderPinnedToolsSidebar?.();
  }
  function hide(){root.hidden=true;root.setAttribute("aria-hidden","true");document.body.classList.remove("nn-onboarding-open");if(restoreFocus?.isConnected)restoreFocus.focus();}
  async function finish(status="completed",launch="",{offerTour=true}={}){
    if(busy)return false;busy=true;
    try{setAppearance();await setPins();save(status);hide();if(launch&&toolDefinitions[launch])await openTool?.(launch);if(offerTour)interfaceTour.maybeOpen();return true;}
    catch(error){setGlobalError(error?.message||"Could not save these choices.");return false;}
    finally{busy=false;}
  }
  function progress(){return ["Appearance","Your starting point","How it connects","Sample workspace"].map((label,i)=>'<button type="button" data-step="'+i+'" aria-current="'+(step===i?"step":"false")+'"><span>'+(i+1)+'</span>'+label+'</button>').join("");}
  function appearance(){
    return '<div class="nn-onboard-theme-grid">'+themes.map(t=>'<button type="button" class="nn-onboard-theme" data-theme="'+esc(t.id)+'" aria-pressed="'+(t.id===themeId)+'"><span class="nn-onboard-swatches">'+(t.swatches?.[mode]||t.swatches?.dark||[]).map(c=>'<i style="background:'+esc(c)+'"></i>').join("")+'</span><span class="nn-onboard-copy"><strong>'+esc(t.name)+'</strong><small>'+esc(t.desc||"")+'</small></span></button>').join("")+'</div><div class="nn-onboard-mode" role="group" aria-label="Surface brightness"><button type="button" data-mode="dark" aria-pressed="'+(mode==="dark")+'">Dark surface</button><button type="button" data-mode="light" aria-pressed="'+(mode==="light")+'">Light surface</button></div><p class="nn-onboard-note">You can change these settings later in Appearance. Palette and surface choices are kept on this device; they do not alter your learning data.</p>';
  }
  function toolPicker(){
    const pathCards=Object.entries(LEARNER_PATHS).map(([id,path])=>'<button type="button" class="nn-onboard-path" data-persona="'+esc(id)+'" aria-pressed="'+(learnerPath===id)+'"><strong>'+esc(path.title)+'</strong><span>'+esc(path.summary)+'</span><small>Suggested pins: '+esc(path.tools.map(tool=>toolDefinitions[tool]?.name||tool).join(", "))+'</small></button>').join("");
    const pins=(LEARNER_PATHS[learnerPath]?.tools||[]).filter(id=>toolDefinitions[id]).map(id=>'<button type="button" class="nn-onboard-starter-chip" data-select="'+esc(id)+'" aria-pressed="'+selected.has(id)+'">'+esc(toolDefinitions[id].name||id)+'</button>').join("");
    return '<section class="nn-onboard-path-picker"><div class="nn-onboard-path-grid">'+pathCards+'</div><p class="nn-onboard-note">Choose the approach that best describes your work. These paths suggest a small set of starting pins; they never restrict tools or engine capabilities.</p></section><section class="nn-onboard-starter-set"><h4>Starting pins</h4><div>'+(pins||'<span class="nn-onboard-note">No tools pinned yet.</span>')+'</div><p class="nn-onboard-note">Start with the tools you need now. Browse all tools remains available for everything else, and you can change your pins at any time.</p></section>';
  }
  function workflow(){
    const path=LEARNER_PATHS[learnerPath]||LEARNER_PATHS.foundations;
    const tailored='<article class="nn-onboard-path-intro"><b>YOUR STARTING LOOP</b><h4>'+esc(path.title)+'</h4><p>'+esc(path.guidance)+'</p><p><strong>First useful action:</strong> '+esc(path.firstAction)+'</p></article>';
    return tailored+'<div class="nn-onboard-flow">'+FLOW.map(f=>'<article><b>'+f.n+'</b><h4>'+esc(f.title)+'</h4><p>'+esc(f.body)+'</p><p class="nn-onboard-first-action"><strong>First useful action:</strong> '+esc(f.first||"")+'</p><div class="nn-onboard-flow-tools">'+f.tools.filter(id=>toolDefinitions[id]).map(id=>'<button type="button" data-open-tool="'+esc(id)+'">'+esc(toolDefinitions[id].name||id)+' ↗</button>').join("")+'</div></article>').join("")+'</div><p class="nn-onboard-note">This is a mental model, not a compulsory sequence. Enter through any tool, use only what helps, and shape a workflow around the work you actually do.</p>';
  }
  function demo(){
    return '<div class="nn-onboard-demo-card"><span class="nn-onboard-demo-badge">OPTIONAL HANDS-ON PRACTICE</span><h4>Explore a separate example workspace</h4><p>Try realistic sample Biology content, change records and see how the tools connect. The sample is a separate local workspace: it never mixes with your real subjects, cards, tasks or cloud data. Leave and return later; reset it for a clean start, or delete it completely from Workspace settings.</p><div class="nn-onboard-demo-points"><span>Separate database</span><span>No cloud sync</span><span>Resume later</span><span>Reset or delete</span></div><button type="button" class="nn-onboard-btn primary" data-try-demo>Open sample workspace</button><p class="nn-onboard-note">You can skip this completely. The sample environment is not a requirement for using NeuroNet.</p><p class="nn-onboard-error" data-onboard-error role="status"></p></div>';
  }
  function render(){
    const heads=[
      ["Set your appearance","Pick a palette and light level that work for you. Nothing here is permanent; the same Appearance controls remain available later."],
      ["Choose how NeuroNet should start with you","Pick the approach that best describes what you want from NeuroNet. You can change the pins yourself; this never changes which capabilities you can use."],
      ["Understand the basic learning loop","NeuroNet is easier to learn as small practical loops than as one enormous system. Here is the basic shape, with direct routes into the tools."],
      ["Practise without risking real data","A safe place to experiment can make unfamiliar tools easier to understand. The sample lives separately from your actual workspace."]
    ];
    const bodies=[appearance,toolPicker,workflow,demo];
    root.innerHTML='<section class="nn-onboard-dialog" role="dialog" aria-modal="true" aria-labelledby="nnOnboardTitle"><aside class="nn-onboard-rail"><div class="nn-onboard-eyebrow">NEURONET · FIRST SETUP</div><h2>Start with the tools you need.</h2><p>Choose the tools you need now; the rest can be discovered when they become useful.</p><nav class="nn-onboard-progress" aria-label="Setup sections">'+progress()+'</nav><div class="nn-onboard-rail-foot">No features are locked behind setup. Skip it, return later, or explore independently.</div></aside><div class="nn-onboard-main"><div class="nn-onboard-top"><span class="nn-onboard-kicker">STEP '+(step+1)+' OF 4</span><button type="button" class="nn-onboard-close" data-finish aria-label="Close setup">×</button></div><h3 id="nnOnboardTitle">'+heads[step][0]+'</h3><p class="nn-onboard-intro">'+heads[step][1]+'</p><div class="nn-onboard-body">'+bodies[step]()+'</div><p class="nn-onboard-error nn-onboard-global-error" data-onboard-global-error role="status" aria-live="polite"></p><div class="nn-onboard-footer"><div class="nn-onboard-footer-left"><button type="button" class="nn-onboard-btn subtle" data-skip>Not now</button><button type="button" class="nn-onboard-btn" data-back '+(step===0?"disabled":"")+'>Back</button></div><div class="nn-onboard-footer-right">'+(step<3?'<button type="button" class="nn-onboard-btn primary" data-next>Continue</button>':'<button type="button" class="nn-onboard-btn primary" data-finish>Finish setup</button>')+'</div></div></div></section>';
  }
  async function open({ fresh = false } = {}) {
    interfaceTour.close("skipped");
    restoreFocus=document.activeElement;
    const pinned=await getPinnedTools(),saved=state();
    learnerPath=Object.prototype.hasOwnProperty.call(LEARNER_PATHS,saved?.learnerPath)?saved.learnerPath:"foundations";
    const selection = pinned.length
      ? pinned.map(x=>x.toolId)
      : Array.isArray(saved?.selectedTools)
        ? saved.selectedTools
        : fresh ? learnerPathToolIds(learnerPath,toolDefinitions) : [];
    selected=new Set(normalizeToolSelection(selection,toolDefinitions));
    const savedTheme=getThemeId?.();themeId=themes.some(t=>t.id===savedTheme)?savedTheme:"graphite";
    mode=getMode?.()==="dark"?"dark":"light";
    step=Number.isInteger(saved?.step)&&saved.step>=0&&saved.step<=3?saved.step:0;
    busy=false;render();root.hidden=false;root.setAttribute("aria-hidden","false");document.body.classList.add("nn-onboarding-open");setGlobalError("");root.querySelector(".nn-onboard-close")?.focus();
  }
  async function openForFreshWorkspace({hasData=false,pinnedCount=0}={}){
    const saved=state();
    if(!shouldOfferOnboarding({status:saved?.status,hasData,pinnedCount})){interfaceTour.maybeOpen();return false;}
    await open({ fresh:true });return true;
  }
  async function skip(){
    if(busy)return;
    // Dismissal is not consent to apply the suggested theme or starter pins.
    save("skipped");
    hide();
    interfaceTour.maybeOpen();
  }
  async function tryDemo(){
    if(busy||!(await finish("completed","",{offerTour:false})))return;
    try{await enterDemoWorkspace?.();}
    catch(error){await open();setGlobalError(error?.message||"The sample workspace could not be opened.");}
  }
  async function renderCatalogue(query=""){
    const pinned=await getPinnedTools(),pinnedIds=new Set(pinned.map(x=>x.toolId)),q=String(query||"").trim().toLowerCase(),grid=catalogue.querySelector(".nn-catalogue-grid");
    if(!grid)return;
    const rows=Object.entries(toolDefinitions).filter(([id,t])=>!q||[id,t.name,t.desc].some(x=>String(x||"").toLowerCase().includes(q)));
    grid.innerHTML=rows.map(([id,t])=>'<article class="nn-catalogue-card"><div class="nn-catalogue-card-top"><i class="'+esc(t.icon||"fa-solid fa-cube")+'" aria-hidden="true"></i><h4>'+esc(t.name||id)+'</h4></div><p>'+esc(t.desc||"")+'</p><div class="nn-catalogue-actions"><button type="button" class="primary" data-open="'+esc(id)+'">Open</button><button type="button" data-pin="'+esc(id)+'">'+(pinnedIds.has(id)?"Unpin":"Pin")+'</button></div></article>').join("")||'<p class="nn-onboard-note">No tools match that search.</p>';
  }
  async function openCatalogue(){
    catalogueTrigger=document.activeElement;
    catalogue.innerHTML='<section class="nn-catalogue-dialog" role="dialog" aria-modal="true" aria-labelledby="nnCatalogueTitle"><div class="nn-catalogue-head"><div><h3 id="nnCatalogueTitle">All tools</h3><p>Every NeuroNet capability is available here. Pin the tools you use often; open the rest whenever they are relevant.</p></div><button type="button" class="nn-catalogue-close" data-close aria-label="Close tool browser">×</button></div><input type="search" class="nn-catalogue-search" aria-label="Search tools" placeholder="Search tools by name or purpose"><div class="nn-catalogue-grid"></div></section>';
    catalogue.hidden=false;catalogue.setAttribute("aria-hidden","false");await renderCatalogue();catalogue.querySelector(".nn-catalogue-search")?.focus();
  }
  function closeCatalogue(){
    catalogue.hidden=true;
    catalogue.setAttribute("aria-hidden","true");
    if(catalogueTrigger?.isConnected)catalogueTrigger.focus();
  }
  async function setDemoMode(active,handlers={}){
    banner.hidden=!active;
    if(active)interfaceTour.maybeOpen();else interfaceTour.close("skipped");
    const exit=banner.querySelector("[data-demo-exit]"),reset=banner.querySelector("[data-demo-reset]");
    if(exit)exit.onclick=active?handlers.onExit:null;
    if(reset)reset.onclick=active?handlers.onReset:null;
  }
  root.addEventListener("click",async event=>{
    const b=event.target.closest("button");if(!b)return;
    if(b.dataset.step!=null){step=Number(b.dataset.step);save("in-progress");render();return;}
    if(b.dataset.theme){setAppearance(b.dataset.theme);render();return;}
    if(b.dataset.mode){setAppearance(themeId,b.dataset.mode);render();return;}
    if(b.dataset.persona){if(!Object.prototype.hasOwnProperty.call(LEARNER_PATHS,b.dataset.persona))return;learnerPath=b.dataset.persona;selected=new Set(learnerPathToolIds(learnerPath,toolDefinitions));save("in-progress");render();return;}
    if(b.dataset.select){const id=b.dataset.select;selected.has(id)?selected.delete(id):selected.add(id);save("in-progress");render();return;}
    if(b.dataset.openTool){await finish("completed",b.dataset.openTool);return;}
    if(b.hasAttribute("data-next")){step=Math.min(3,step+1);save("in-progress");render();return;}
    if(b.hasAttribute("data-back")){step=Math.max(0,step-1);save("in-progress");render();return;}
    if(b.hasAttribute("data-skip")){await skip();return;}
    if(b.hasAttribute("data-finish")){await finish();return;}
    if(b.hasAttribute("data-try-demo"))await tryDemo();
  });
  catalogue.addEventListener("click",async event=>{
    const b=event.target.closest("button");if(!b)return;
    if(b.hasAttribute("data-close")||event.target===catalogue){closeCatalogue();return;}
    if(b.dataset.open){const id=b.dataset.open;closeCatalogue();await openTool?.(id);return;}
    if(b.dataset.pin){const id=b.dataset.pin,p=await getPinnedTools();if(p.some(x=>x.toolId===id))await unpinTool(id);else await pinTool(id);await renderPinnedToolsSidebar?.();await renderCatalogue(catalogue.querySelector(".nn-catalogue-search")?.value||"");}
  });
  catalogue.addEventListener("input",event=>{if(event.target.matches(".nn-catalogue-search"))void renderCatalogue(event.target.value);});
  document.addEventListener("keydown",async event=>{
    if(!root.hidden&&event.key==="Tab"){
      const focusable=[...root.querySelectorAll("button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex=\"-1\"])")].filter(el=>el.offsetParent!==null);
      if(focusable.length){const first=focusable[0],last=focusable[focusable.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
      return;
    }
    if(event.key!=="Escape")return;
    if(!root.hidden){event.preventDefault();await skip();}
    else if(!catalogue.hidden)closeCatalogue();
  });
  function mount(){
    if(!root.isConnected)document.body.appendChild(root);
    if(!catalogue.isConnected)document.body.appendChild(catalogue);
    if(!banner.isConnected)document.body.appendChild(banner);
    interfaceTour.mount();
    if(!document.getElementById("nnOnboardingStyles")){const s=document.createElement("style");s.id="nnOnboardingStyles";s.textContent=CSS;document.head.appendChild(s);}
  }
  return {mount,open,openForFreshWorkspace,openCatalogue,closeCatalogue,setDemoMode,openTour:({returnFocus=null}={})=>interfaceTour.open({force:true,returnFocus}),getTourState:interfaceTour.getState,getState:state};
}
