
const STORAGE_PREFIX="neuronet:onboarding:v1:";
const STARTER_TOOLS=["tasks","memory","exam","timer"];
export const STARTER_PROFILES={
 bareMinimum:{title:"Bare minimum",summary:"Tasks, Memory, Exam Questions and Timer for everyday use.",tools:STARTER_TOOLS},
 modestSetup:{title:"Modest setup",summary:"Everything except Journal, Cloud Sync and Scraper.",exclude:["journal","observatory","scraper"]},
 fullSetup:{title:"Everything",summary:"Pins every tool in the catalogue.",all:true}
};
export function starterProfileToolIds(profile="bareMinimum",defs={}){
 const selected=STARTER_PROFILES[profile]||STARTER_PROFILES.bareMinimum;
 if(selected.all)return Object.keys(defs||{});
 if(selected.exclude)return Object.keys(defs||{}).filter(id=>!selected.exclude.includes(id));
 return selected.tools.filter(id=>Object.prototype.hasOwnProperty.call(defs||{},id));
}
export function matchStarterProfile(ids,defs={}){
 const chosen=new Set(normalizeToolSelection(ids,defs));
 for(const profile of Object.keys(STARTER_PROFILES)){
  const candidate=starterProfileToolIds(profile,defs);
  if(candidate.length===chosen.size&&candidate.every(id=>chosen.has(id)))return profile;
 }
 return "custom";
}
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
".nn-onboard-dialog{display:grid;grid-template-columns:230px minmax(0,1fr);height:min(380px,90vh);overflow:hidden}.nn-onboard-rail{padding:26px 20px;border-right:1px solid var(--glass-border);background:rgba(var(--overlay-rgb),.035);display:flex;flex-direction:column}",
".nn-onboard-eyebrow,.nn-onboard-kicker{font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:800;color:var(--accent)}.nn-onboard-rail h2{font-size:23px;line-height:1.13;letter-spacing:-.035em;margin:22px 0 8px}",
".nn-onboard-rail p,.nn-onboard-rail-foot{font-size:12px;line-height:1.55;color:var(--text-muted);margin:0}.nn-onboard-progress{display:grid;gap:8px;margin-top:28px}",
".nn-onboard-progress button{display:flex;align-items:center;gap:9px;text-align:left;border:0;background:transparent;color:var(--text-muted);font:inherit;font-size:12px;padding:7px 4px;border-radius:9px;cursor:pointer}.nn-onboard-progress button[aria-current=step]{background:rgba(var(--overlay-rgb),.08);color:var(--text-main);font-weight:750}",
".nn-onboard-progress span{width:25px;height:25px;border:1px solid var(--glass-border);border-radius:50%;display:grid;place-items:center;flex:none}.nn-onboard-progress button[aria-current=step] span{background:var(--accent);color:#071b17;border-color:transparent}.nn-onboard-rail-foot{margin-top:auto;padding-top:22px}",
".nn-onboard-main{padding:16px 32px;display:flex;flex-direction:column;min-width:0;min-height:0}.nn-onboard-top,.nn-onboard-footer,.nn-onboard-footer-left,.nn-onboard-footer-right{display:flex;align-items:center;justify-content:space-between;gap:9px}",
".nn-onboard-close,.nn-catalogue-close{width:36px;height:36px;border:1px solid var(--glass-border);border-radius:10px;background:transparent;color:var(--text-muted);font-size:20px;cursor:pointer}.nn-onboard-main h3{font-size:clamp(24px,3vw,30px);line-height:1.15;letter-spacing:-.02em;margin:4px 0 4px}",
".nn-onboard-intro{font-size:14px;line-height:1.5;color:var(--text-muted);margin:0 0 8px;max-width:680px}.nn-onboard-body{flex:1 1 auto;min-height:0;overflow-y:auto}.nn-onboard-footer{flex:none;border-top:1px solid var(--glass-border);padding-top:12px;margin-top:12px}",
".nn-onboard-btn{border:1px solid var(--glass-border);border-radius:10px;background:rgba(var(--overlay-rgb),.07);color:var(--text-main);font:inherit;font-size:12px;font-weight:700;padding:10px 14px;cursor:pointer}.nn-onboard-btn.primary{background:var(--accent);color:#071b17;border-color:transparent}.nn-onboard-btn.subtle{background:transparent;color:var(--text-muted)}",
".nn-onboard-btn:disabled{opacity:.4;cursor:not-allowed}.nn-onboard-theme-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.nn-onboard-profile-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}",
".nn-onboard-theme,.nn-onboard-profile,.nn-onboard-tool{border:1px solid var(--glass-border);border-radius:12px;background:rgba(var(--overlay-rgb),.035);color:var(--text-main);cursor:pointer;min-width:0;transition:background .16s ease,border-color .16s ease,box-shadow .16s ease}.nn-onboard-theme{display:flex;align-items:center;gap:11px;text-align:left;padding:8px}.nn-onboard-theme:hover{background:rgba(var(--accent-rgb),.08);border-color:var(--accent-soft)}.nn-onboard-theme:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.nn-onboard-theme[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);background:rgba(var(--accent-rgb),.08)}.nn-onboard-profile{display:flex;flex-direction:column;align-items:flex-start;gap:7px;text-align:left;padding:12px}.nn-onboard-profile[aria-pressed=true],.nn-onboard-tool[aria-pressed=true]{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);background:rgba(var(--accent-rgb),.055)}",
".nn-onboard-swatches{display:flex;gap:3px;flex:none}.nn-onboard-swatches i{width:12px;height:28px;border-radius:4px;display:block}.nn-onboard-copy{display:grid;gap:4px;min-width:0}.nn-onboard-copy strong{font-size:13px}.nn-onboard-copy small{font-size:11px;line-height:1.4;color:var(--text-muted)}",
".nn-onboard-mode{display:flex;gap:8px;margin-top:8px}.nn-onboard-mode button{border:1px solid var(--glass-border);border-radius:9px;padding:8px 12px;background:transparent;color:var(--text-main);cursor:pointer}.nn-onboard-mode button[aria-pressed=true]{border-color:var(--accent);background:rgba(var(--overlay-rgb),.08)}",
".nn-onboard-profile strong{font-size:13px}.nn-onboard-profile span{font-size:11.5px;line-height:1.45;color:var(--text-muted)}.nn-onboard-profile-grid{margin-bottom:14px}.nn-onboard-tool-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:2px 4px 2px 0}.nn-onboard-tool{display:grid;grid-template-columns:22px minmax(0,1fr) 18px;align-items:start;gap:9px;text-align:left;padding:11px}.nn-onboard-tool:hover{background:rgba(var(--accent-rgb),.07);border-color:var(--accent-soft)}.nn-onboard-tool:focus-visible,.nn-onboard-profile:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.nn-onboard-tool>i{width:22px;text-align:center;color:var(--accent);padding-top:2px}.nn-onboard-tool-copy{display:grid;gap:4px;min-width:0}.nn-onboard-tool-copy strong{font-size:13px}.nn-onboard-tool-copy span{font-size:11.5px;line-height:1.45;color:var(--text-muted)}.nn-onboard-tool-check{color:var(--accent);font-size:15px;text-align:center}.nn-onboard-demo-card{display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:14px;width:100%;box-sizing:border-box;border:1px solid var(--glass-border);border-radius:13px;padding:10px;background:rgba(var(--overlay-rgb),.035)}.nn-onboard-demo-card>i{width:36px;height:36px;display:grid;place-items:center;border-radius:10px;background:rgba(var(--accent-rgb),.1);color:var(--accent)}.nn-onboard-demo-copy{display:grid;gap:5px}.nn-onboard-demo-copy strong{font-size:14px}.nn-onboard-demo-copy span{font-size:12px;line-height:1.45;color:var(--text-muted)}.nn-onboard-body-demo{display:block}.nn-onboard-error{font-size:12px;color:var(--danger,#e66);margin-top:10px}.nn-onboard-error:empty{display:none}",
".nn-catalogue-dialog{padding:26px;width:min(100%,920px)}.nn-catalogue-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}.nn-catalogue-head h3{font-size:25px;margin:0;letter-spacing:-.035em}.nn-catalogue-head p{font-size:14px;line-height:1.55;color:var(--text-muted);margin:6px 0 18px}",
".nn-catalogue-search{width:100%;box-sizing:border-box;border:1px solid var(--glass-border);border-radius:10px;padding:12px 14px;background:rgba(var(--overlay-rgb),.05);color:var(--text-main);font:inherit;margin-bottom:16px}.nn-catalogue-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.nn-catalogue-card{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:'title actions' 'description description';align-content:start;align-items:center;column-gap:8px;row-gap:8px;min-width:0;border:1px solid var(--glass-border);border-radius:12px;padding:12px;background:rgba(var(--overlay-rgb),.035)}",
".nn-catalogue-card h4{font-size:15px;margin:0}.nn-catalogue-card p{grid-area:description;font-size:13px;line-height:1.45;color:var(--text-muted);margin:0}.nn-catalogue-card-top{grid-area:title;display:flex;align-items:center;gap:9px;min-width:0}.nn-catalogue-card-top h4{overflow-wrap:anywhere}.nn-catalogue-card-top i{flex:none;color:var(--accent);font-size:15px}.nn-catalogue-actions{grid-area:actions;display:flex;gap:5px}",
".nn-catalogue-actions button{display:grid;place-items:center;flex:0 0 30px;width:30px;height:30px;border:1px solid var(--glass-border);border-radius:8px;background:transparent;color:var(--text-main);padding:0;font-size:13px;cursor:pointer}.nn-catalogue-actions button:hover{background:rgba(var(--accent-rgb),.09);border-color:var(--accent-soft);color:var(--accent)}.nn-catalogue-actions button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}.nn-catalogue-actions button[data-pin]{color:var(--accent);background:rgba(var(--accent-rgb),.06)}.nn-catalogue-actions button[data-pin][aria-pressed=true]{background:rgba(var(--accent-rgb),.16)}.nn-catalogue-actions button[data-pin] i{transition:transform .15s ease}.nn-catalogue-actions button[data-pin][aria-pressed=true] i{transform:rotate(45deg)}.nn-catalogue-actions button.primary{background:var(--accent);color:#071b17;border-color:transparent;font-weight:750}",
".nn-tool-browser-btn{display:flex;align-items:center;gap:11px;width:100%;min-height:44px;box-sizing:border-box;margin:7px 0 0;padding:9px 11px;border:0;border-top:1px solid rgba(var(--overlay-rgb),.1);border-radius:0;background:transparent;color:rgba(var(--text-rgb),.74);font:inherit;font-size:var(--text-md);font-weight:500;text-align:left;cursor:pointer;transition:color .18s ease,background .18s ease,transform .18s ease}.nn-tool-browser-btn .tool-icon{color:var(--accent)}.nn-tool-browser-btn:hover,.nn-tool-browser-btn:focus-visible{color:var(--text-main);background:rgba(var(--overlay-rgb),.055);transform:translateX(2px)}.nn-tool-browser-btn:focus-visible{outline:2px solid var(--accent);outline-offset:1px;border-radius:9px}#sidebar.collapsed .nn-tool-browser-btn{justify-content:center;width:56px;padding:8px;margin-top:7px}#sidebar.collapsed .nn-tool-browser-btn .tool-label{display:none}",
".nn-demo-banner{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:1100;display:flex;align-items:center;gap:9px;max-width:calc(100vw - 20px);padding:8px 10px;border:1px solid var(--accent);border-radius:11px;background:var(--panel-strong,var(--bg-2));box-shadow:0 8px 28px rgba(0,0,0,.25);font-size:11px;color:var(--text-main)}.nn-demo-banner strong{color:var(--accent);white-space:nowrap}.nn-demo-banner span{color:var(--text-muted)}.nn-demo-banner button{border:1px solid var(--glass-border);border-radius:7px;padding:6px 8px;background:transparent;color:var(--text-main);font:inherit;cursor:pointer;white-space:nowrap}.nn-demo-banner button.primary{background:var(--accent);color:#071b17;border-color:transparent;font-weight:750}",
"@media(max-width:900px){.nn-catalogue-grid{grid-template-columns:1fr}}@media(max-width:760px){.nn-onboard,.nn-catalogue{padding:8px;align-items:end}.nn-onboard-dialog{grid-template-columns:1fr;min-height:0;max-height:95vh}.nn-onboard-rail{padding:13px 16px;border:0;border-bottom:1px solid var(--glass-border)}.nn-onboard-rail h2{font-size:17px;margin:5px 0}.nn-onboard-progress{display:flex;gap:5px;margin-top:9px}.nn-onboard-progress button{font-size:0;padding:3px}.nn-onboard-progress span{width:23px;height:23px}.nn-onboard-main{padding:18px 16px}.nn-onboard-body{min-height:0}.nn-onboard-profile-grid{grid-template-columns:1fr}.nn-onboard-tool-grid{grid-template-columns:1fr}.nn-onboard-demo-card{grid-template-columns:32px minmax(0,1fr);gap:10px;padding:14px}.nn-onboard-demo-card>i{width:32px;height:32px}.nn-onboard-demo-card>.nn-onboard-btn{grid-column:1/-1}.nn-catalogue-dialog{padding:19px 15px;max-height:95vh}.nn-demo-banner{left:7px;right:7px;transform:none;justify-content:space-between;gap:5px}.nn-demo-banner span{display:none}}",
"@media(max-width:460px){.nn-onboard-theme-grid{grid-template-columns:1fr}.nn-onboard-main h3{font-size:24px}.nn-onboard-footer{align-items:stretch}.nn-onboard-btn{padding:9px 10px}.nn-catalogue-grid{grid-template-columns:1fr}}",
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
  let step=0,themeId="graphite",mode="light",starterProfile="bareMinimum",selected=new Set(),restoreFocus=null,catalogueTrigger=null,busy=false;
  const name=()=>String(getDatabaseName?.()||"neuronet");
  const state=()=>readState(name());
  const setGlobalError=(message="")=>{const slot=root.querySelector("[data-onboard-global-error]");if(slot)slot.textContent=String(message||"");};
  const save=(status)=>writeState(name(),{status,step,starterProfile,selectedTools:[...selected],themeId,mode,updatedAt:Date.now()});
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
  async function finish(status="completed",launch=""){
    if(busy)return false;busy=true;
    try{setAppearance();await setPins();save(status);hide();if(launch&&toolDefinitions[launch])await openTool?.(launch);return true;}
    catch(error){setGlobalError(error?.message||"Could not save these choices.");return false;}
    finally{busy=false;}
  }
  function progress(){return ["Appearance","Tools","Sample workspace"].map((label,i)=>'<button type="button" data-step="'+i+'" aria-current="'+(step===i?"step":"false")+'"><span>'+(i+1)+'</span>'+label+'</button>').join("");}
  function appearance(){
    return '<div class="nn-onboard-theme-grid">'+themes.map(t=>'<button type="button" class="nn-onboard-theme" data-theme="'+esc(t.id)+'" aria-pressed="'+(t.id===themeId)+'"><span class="nn-onboard-swatches">'+(t.swatches?.[mode]||t.swatches?.dark||[]).map(c=>'<i style="background:'+esc(c)+'"></i>').join("")+'</span><span class="nn-onboard-copy"><strong>'+esc(t.name)+'</strong><small>'+esc(t.desc||"")+'</small></span></button>').join("")+'</div><div class="nn-onboard-mode" role="group" aria-label="Surface brightness"><button type="button" data-mode="dark" aria-pressed="'+(mode==="dark")+'">Dark surface</button><button type="button" data-mode="light" aria-pressed="'+(mode==="light")+'">Light surface</button></div>';
  }
  function toolPicker(){
    const profiles=Object.entries(STARTER_PROFILES).map(([id,profile])=>'<button type="button" class="nn-onboard-profile" data-profile="'+esc(id)+'" aria-pressed="'+(starterProfile===id)+'"><strong>'+esc(profile.title)+'</strong><span>'+esc(profile.summary)+'</span></button>').join("");
    const tools=Object.entries(toolDefinitions).map(([id,tool])=>'<button type="button" class="nn-onboard-tool" data-tool-toggle="'+esc(id)+'" aria-pressed="'+selected.has(id)+'"><i class="'+esc(tool.icon||"fa-solid fa-cube")+'" aria-hidden="true"></i><span class="nn-onboard-tool-copy"><strong>'+esc(tool.name||id)+'</strong><span>'+esc(tool.desc||"")+'</span></span><span class="nn-onboard-tool-check" aria-hidden="true">'+(selected.has(id)?"✓":"+")+'</span></button>').join("");
    return '<div class="nn-onboard-profile-grid">'+profiles+'</div><div class="nn-onboard-tool-grid" role="group" aria-label="Tools to pin">'+tools+'</div>';
  }
  function demo(){
    return '<div class="nn-onboard-demo-card"><i class="fa-solid fa-flask" aria-hidden="true"></i><span class="nn-onboard-demo-copy"><strong>Biology sample</strong><span>Topics, Memory cards and Exam Questions you can explore. Your edits stay in this sample.</span></span><button type="button" class="nn-onboard-btn primary" data-try-demo>Open sample</button><p class="nn-onboard-error" data-onboard-error role="status"></p></div>';
  }
  function render(){
    const heads=[
      ["Appearance","Choose a theme and light or dark mode."],
      ["Tools","Pin tools to the sidebar. Change them any time in the Tool catalogue."],
      ["Sample workspace","Open the Biology sample to have a look around."]
    ];
    const bodies=[appearance,toolPicker,demo];
    root.innerHTML='<section class="nn-onboard-dialog" role="dialog" aria-modal="true" aria-labelledby="nnOnboardTitle"><aside class="nn-onboard-rail"><div class="nn-onboard-eyebrow">GETTING STARTED</div><h2>Set up NeuroNet</h2><nav class="nn-onboard-progress" aria-label="Getting started">'+progress()+'</nav></aside><div class="nn-onboard-main"><div class="nn-onboard-top"><span class="nn-onboard-kicker">'+(step+1)+' OF 3</span><button type="button" class="nn-onboard-close" data-finish aria-label="Close getting started">×</button></div><h3 id="nnOnboardTitle">'+heads[step][0]+'</h3><p class="nn-onboard-intro">'+heads[step][1]+'</p><div class="nn-onboard-body '+(step===2?"nn-onboard-body-demo":"")+'">'+bodies[step]()+'</div><p class="nn-onboard-error nn-onboard-global-error" data-onboard-global-error role="status" aria-live="polite"></p><div class="nn-onboard-footer"><div class="nn-onboard-footer-left"><button type="button" class="nn-onboard-btn subtle" data-skip>Not now</button><button type="button" class="nn-onboard-btn" data-back '+(step===0?"disabled":"")+'>Back</button></div><div class="nn-onboard-footer-right">'+(step<2?'<button type="button" class="nn-onboard-btn primary" data-next>Continue</button>':'<button type="button" class="nn-onboard-btn primary" data-finish>Finish setup</button>')+'</div></div></div></section>';
  }
  async function open({ fresh = false } = {}) {
    restoreFocus=document.activeElement;
    const pinned=await getPinnedTools(),saved=state();
    starterProfile=Object.prototype.hasOwnProperty.call(STARTER_PROFILES,saved?.starterProfile)?saved.starterProfile:"bareMinimum";
    const selection = pinned.length
      ? pinned.map(x=>x.toolId)
      : Array.isArray(saved?.selectedTools)
        ? saved.selectedTools
        : fresh ? starterProfileToolIds(starterProfile,toolDefinitions) : [];
    selected=new Set(normalizeToolSelection(selection,toolDefinitions));
    starterProfile=matchStarterProfile([...selected],toolDefinitions);
    const savedTheme=getThemeId?.();themeId=themes.some(t=>t.id===savedTheme)?savedTheme:"graphite";
    mode=getMode?.()==="dark"?"dark":"light";
    step=saved?.status==="in-progress"&&Number.isInteger(saved?.step)&&saved.step>=0&&saved.step<=2?saved.step:0;
    busy=false;render();root.hidden=false;root.setAttribute("aria-hidden","false");document.body.classList.add("nn-onboarding-open");setGlobalError("");root.querySelector(".nn-onboard-close")?.focus();
  }
  async function openForFreshWorkspace({hasData=false,pinnedCount=0}={}){
    const saved=state();
    if(!shouldOfferOnboarding({status:saved?.status,hasData,pinnedCount}))return false;
    await open({ fresh:true });return true;
  }
  async function skip(){
    if(busy)return;
    // Dismissal is not consent to apply the suggested theme or starter pins.
    save("skipped");
    hide();
  }
  async function tryDemo(){
    if(busy||!(await finish("completed","")))return;
    try{await enterDemoWorkspace?.();}
    catch(error){await open();setGlobalError(error?.message||"The sample workspace could not be opened.");}
  }
  async function renderCatalogue(query=""){
    const pinned=await getPinnedTools(),pinnedIds=new Set(pinned.map(x=>x.toolId)),q=String(query||"").trim().toLowerCase(),grid=catalogue.querySelector(".nn-catalogue-grid");
    if(!grid)return;
    const rows=Object.entries(toolDefinitions).filter(([id,t])=>!q||[id,t.name,t.desc].some(x=>String(x||"").toLowerCase().includes(q)));
    grid.innerHTML=rows.map(([id,t])=>{const pinned=pinnedIds.has(id);return '<article class="nn-catalogue-card"><div class="nn-catalogue-card-top"><i class="'+esc(t.icon||"fa-solid fa-cube")+'" aria-hidden="true"></i><h4>'+esc(t.name||id)+'</h4></div><p>'+esc(t.desc||"")+'</p><div class="nn-catalogue-actions"><button type="button" class="primary" data-open="'+esc(id)+'" title="Open '+esc(t.name||id)+'" aria-label="Open '+esc(t.name||id)+'"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></button><button type="button" data-pin="'+esc(id)+'" title="'+(pinned?"Unpin":"Pin")+' '+esc(t.name||id)+'" aria-label="'+(pinned?"Unpin":"Pin")+' '+esc(t.name||id)+'" aria-pressed="'+pinned+'"><i class="fa-solid fa-thumbtack" aria-hidden="true"></i></button></div></article>';}).join("")||'<p class="nn-onboard-note">No tools match that search.</p>';
  }
  async function openCatalogue(){
    catalogueTrigger=document.activeElement;
    catalogue.innerHTML='<section class="nn-catalogue-dialog" role="dialog" aria-modal="true" aria-labelledby="nnCatalogueTitle"><div class="nn-catalogue-head"><div><h3 id="nnCatalogueTitle">Tool catalogue</h3><p>See what each tool does, pin the ones you use often, or open one to get started.</p></div><button type="button" class="nn-catalogue-close" data-close aria-label="Close tool catalogue">×</button></div><input type="search" class="nn-catalogue-search" aria-label="Search tools" placeholder="Search tools by name or purpose"><div class="nn-catalogue-grid"></div></section>';
    catalogue.hidden=false;catalogue.setAttribute("aria-hidden","false");await renderCatalogue();catalogue.querySelector(".nn-catalogue-search")?.focus();
  }
  function closeCatalogue(){
    catalogue.hidden=true;
    catalogue.setAttribute("aria-hidden","true");
    if(catalogueTrigger?.isConnected)catalogueTrigger.focus();
  }
  async function setDemoMode(active,handlers={}){
    banner.hidden=!active;
    const exit=banner.querySelector("[data-demo-exit]"),reset=banner.querySelector("[data-demo-reset]");
    if(exit)exit.onclick=active?handlers.onExit:null;
    if(reset)reset.onclick=active?handlers.onReset:null;
  }
  root.addEventListener("click",async event=>{
    const b=event.target.closest("button");if(!b)return;
    if(b.dataset.step!=null){step=Number(b.dataset.step);save("in-progress");render();return;}
    if(b.dataset.theme){setAppearance(b.dataset.theme);render();return;}
    if(b.dataset.mode){setAppearance(themeId,b.dataset.mode);render();return;}
    if(b.dataset.profile){if(!Object.prototype.hasOwnProperty.call(STARTER_PROFILES,b.dataset.profile))return;starterProfile=b.dataset.profile;selected=new Set(starterProfileToolIds(starterProfile,toolDefinitions));save("in-progress");render();root.querySelector('[data-profile="'+b.dataset.profile+'"]')?.focus();return;}
    if(b.dataset.toolToggle){const id=b.dataset.toolToggle,grid=root.querySelector(".nn-onboard-tool-grid"),scrollTop=grid?.scrollTop||0;selected.has(id)?selected.delete(id):selected.add(id);starterProfile=matchStarterProfile([...selected],toolDefinitions);save("in-progress");render();const nextGrid=root.querySelector(".nn-onboard-tool-grid");if(nextGrid)nextGrid.scrollTop=scrollTop;root.querySelector('[data-tool-toggle="'+id+'"]')?.focus();return;}
    if(b.hasAttribute("data-next")){step=Math.min(2,step+1);save("in-progress");render();return;}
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
    if(!document.getElementById("nnOnboardingStyles")){const s=document.createElement("style");s.id="nnOnboardingStyles";s.textContent=CSS;document.head.appendChild(s);}
  }
  return {mount,open,openForFreshWorkspace,openCatalogue,closeCatalogue,setDemoMode,getState:state};
}
