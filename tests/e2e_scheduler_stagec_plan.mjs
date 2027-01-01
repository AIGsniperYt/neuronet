// Stage C: Plan stage — contextual popovers, placement, break creation, focus/Esc/outside close.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const ROOT = process.cwd();
const MIME = { ".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".ico":"image/x-icon",".woff2":"font/woff2" };
const server = createServer(async (req,res)=>{ try { let p = decodeURIComponent((req.url||"/").split("?")[0]); if(p.endsWith("/")) p+="index.html"; const file=normalize(join(ROOT,p)); if(!file.startsWith(ROOT)){res.writeHead(403);res.end();return;} if(!existsSync(file)){res.writeHead(404);res.end();return;} const data=await readFile(file); res.writeHead(200,{"content-type":MIME[extname(file)]||"application/octet-stream"}); res.end(data);} catch { res.writeHead(500); res.end(); }});
await new Promise((r)=>server.listen(0,"127.0.0.1",r));
const port=server.address().port;
const base=`http://127.0.0.1:${port}/`;
const executablePath=["/usr/bin/google-chrome","/usr/bin/chromium-browser","/usr/bin/chromium","/usr/bin/google-chrome-stable"].find(p=>existsSync(p));
if(!executablePath) { console.error("No Chrome found"); process.exit(1); }
const browser = await puppeteer.launch({ executablePath, headless:true, args:["--no-sandbox","--disable-gpu"] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 1000 });
const errs=[]; page.on("pageerror", e=>errs.push(String(e.message||e))); page.on("console", msg=>{ if(msg.type()==='error') errs.push(msg.text()); });
function ok(name, cond){ if(!cond) { console.error("FAIL", name); process.exitCode=1; } else console.log("ok  ", name); }
const delay=(ms)=>new Promise(r=>setTimeout(r,ms));
async function getTasks(){ return page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows; }); }
try {
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  const todayKey = await page.evaluate(()=>{ const d=new Date(); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; });
  await page.evaluate(async (todayKey) => {
    localStorage.clear();
    localStorage.setItem("neuronet:scheduler-day-flow:v1", JSON.stringify({ dateKey: todayKey }));
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    const stores = ["tasks","commitments"].filter(s=>db.objectStoreNames.contains(s));
    if (stores.length) await new Promise((resolve, reject) => { const tx = db.transaction(stores, "readwrite"); for(const s of stores) tx.objectStore(s).clear(); tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks","commitments"], "readwrite");
      tx.objectStore("tasks").put({ id:"t1", title:"Plan me", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:60, primary:true, timeEntries:[], schedulerBlocks:[], plannedDate:todayKey, schedulerIntent:{ defaultSessionMinutes:30, breakMinutes:5 } });
      tx.objectStore("tasks").put({ id:"t2", title:"Other today task", done:false, dueDate:"", createdAt:2, updatedAt:2, estimateMinutes:30, primary:false, timeEntries:[], schedulerBlocks:[], plannedDate:todayKey });
      tx.objectStore("tasks").put({ id:"tOpen", title:"Not in today task", done:false, dueDate:"", createdAt:3, updatedAt:3, estimateMinutes:30, primary:false, timeEntries:[], schedulerBlocks:[], plannedDate:"" });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    });
    db.close();
  }, todayKey);
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(400);

  ok("initialized day lands on Today", await page.evaluate(()=>getComputedStyle(document.getElementById("schedulerHomeView")).display !== "none"));
  await page.evaluate(()=>document.getElementById("schedulerViewPlan")?.click());
  await delay(300);
  const rail = await page.evaluate(()=>document.getElementById("schedulerTodayList")?.textContent || "");
  ok("Plan rail only shows today items", rail.includes("Plan me") && rail.includes("Other today task") && !rail.includes("Not in today task"));
  ok("no inspector in DOM", await page.evaluate(()=>!document.getElementById("schedulerInspectorWrap")));
  ok("first Plan visit shows stage guide", await page.evaluate(()=>localStorage.getItem("neuronet:scheduler-guide:plan:v1") === "1" && (document.body.innerText || "").includes("Plan today: click a task to arm it")));
  ok("timeline shows fixed/plan controls", await page.evaluate(()=>!!document.querySelector('[data-action="slot"]') && !!document.getElementById("schedulerAddBreakHeader")));

  // Open task planning popover from card click
  await page.evaluate(()=>{ const btn=document.querySelector('#schedulerTodayList .scheduler-task-card[data-task-id="t1"] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(250);
  const pop = await page.evaluate(()=>{
    const p=document.getElementById("schedulerPopover");
    const r=p.getBoundingClientRect();
    return {
      visible: p && getComputedStyle(p).display !== "none",
      role: p?.getAttribute("role"),
      modal: p?.getAttribute("aria-modal"),
      labelledby: p?.getAttribute("aria-labelledby"),
      titleId: document.getElementById("schedulerPopoverTitle")?.id,
      title: document.getElementById("schedulerPopoverTitle")?.textContent,
      active: document.activeElement?.id,
      inside: r.left >= 8 && r.top >= 8 && r.right <= window.innerWidth - 8 && r.bottom <= window.innerHeight - 8,
      estimate: document.getElementById("schedulerPlanEstimate")?.value,
      session: document.getElementById("schedulerPlanSessionMinutes")?.value,
      derived: document.getElementById("schedulerPlanDerived")?.textContent || "",
      hasPlanNext: !!document.getElementById("schedulerPlanNext")
    };
  });
  ok("task card opens planning popover", pop.visible && pop.title === "Plan me");
  ok("popover dialog semantics", pop.role === "dialog" && pop.modal === "false" && pop.labelledby === "schedulerPopoverTitle" && pop.titleId === "schedulerPopoverTitle");
  ok("popover focuses first control", pop.active === "schedulerPlanEstimate");
  ok("popover clamped inside viewport", pop.inside);
  const popStyle = await page.evaluate(()=>{ const cs=getComputedStyle(document.getElementById("schedulerPopover")); return { bg: cs.backgroundColor, text: document.getElementById("schedulerTimeline")?.closest("#schedulerPlanView")?.textContent || "", minorLines: Array.from(document.querySelectorAll("#schedulerTimeline .scheduler-slot")).filter(x=>!x.classList.contains("is-hour") && getComputedStyle(x).borderBottomStyle !== "none").length }; });
  ok("popover has opaque background", /^rgb\(/.test(popStyle.bg) && !/rgba\(/.test(popStyle.bg));
  ok("30-minute grid retained without overlap hint copy", popStyle.minorLines > 0 && !/overlaps are allowed|30-minute grid/i.test(popStyle.text));
  ok("planning popover shows estimate/session/derived", pop.estimate === "60" && pop.session === "30" && pop.derived.includes("2 sessions"));
  ok("planning popover has Plan next", pop.hasPlanNext);

  // Changing inputs re-renders data but must not move the popover
  const beforeMove = await page.evaluate(()=>{ const r=document.getElementById("schedulerPopover").getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top) }; });
  await page.evaluate(()=>{ const est=document.getElementById("schedulerPlanEstimate"); if(est){ est.value="45"; est.dispatchEvent(new Event("change",{bubbles:true})); } });
  await delay(350);
  await page.evaluate(()=>{ document.getElementById("schedulerPlanSessionMinutes")?.focus(); });
  await delay(200);
  const afterMove = await page.evaluate(()=>{ const r=document.getElementById("schedulerPopover").getBoundingClientRect(); const close=document.getElementById("schedulerPopoverClose"); return { left: Math.round(r.left), top: Math.round(r.top), closeBorder: close ? getComputedStyle(close).borderTopWidth : "missing" }; });
  ok("popover stays put when moving between inputs", afterMove.left === beforeMove.left && afterMove.top === beforeMove.top);
  ok("popover close button has no pill border", afterMove.closeBorder === "0px");
  await page.evaluate(()=>{ const est=document.getElementById("schedulerPlanEstimate"); if(est){ est.value="60"; est.dispatchEvent(new Event("change",{bubbles:true})); } });
  await delay(350);

  // Esc closes and returns focus to rail trigger
  await page.keyboard.press("Escape");
  await delay(200);
  const afterEsc = await page.evaluate(()=>({
    hidden: getComputedStyle(document.getElementById("schedulerPopover")).display === "none",
    activeTask: document.activeElement?.closest?.("#schedulerTodayList")?.querySelector?.(".scheduler-task-card")?.dataset?.taskId || document.activeElement?.dataset?.taskId || ""
  }));
  ok("Esc closes popover", afterEsc.hidden);
  ok("Esc returns focus to trigger area", afterEsc.activeTask === "t1" || await page.evaluate(()=>document.activeElement?.getAttribute("data-task-id") === "t1"));

  // Open via explicit Plan sessions button; add session + break keeping popover open
  await page.evaluate(()=>{ const b=document.querySelector('#schedulerTodayList [data-action="plan-sessions"][data-task-id="t1"]'); if(b) b.click(); });
  await delay(250);
  await page.evaluate(()=>{
    const d=document.getElementById("schedulerPopoverDate"); const s=document.getElementById("schedulerPopoverStart"); const dur=document.getElementById("schedulerPopoverDuration");
    if(d) d.value=window.__todayKey || d.value; if(s) s.value="09:00"; if(dur) dur.value="30";
    document.getElementById("schedulerAddSession")?.click();
  });
  await delay(400);
  let tasks = await getTasks();
  let t1 = tasks.find(t=>t.id==="t1");
  ok("Add session creates focus block", (t1?.schedulerBlocks||[]).some(b=>b.kind==="focus" && b.startTime==="09:00" && b.durationMinutes===30 && b.dateKey===todayKey));
  ok("task planning popover stays open after Add session", await page.evaluate(()=>getComputedStyle(document.getElementById("schedulerPopover")).display !== "none"));
  await page.evaluate(()=>{
    const s=document.getElementById("schedulerPopoverStart"); const br=document.getElementById("schedulerBreakMinutes");
    if(s) s.value="09:30"; if(br) br.value="10";
    document.getElementById("schedulerAddBreak")?.click();
  });
  await delay(400);
  tasks = await getTasks();
  t1 = tasks.find(t=>t.id==="t1");
  ok("Add break creates break block with configured minutes", (t1?.schedulerBlocks||[]).some(b=>b.kind==="break" && b.durationMinutes===10 && b.startTime==="09:30"));

  // Outside pointerdown closes
  await page.evaluate(()=>{ document.getElementById("schedulerHeader")?.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true})); });
  await delay(150);
  ok("outside pointerdown closes popover", await page.evaluate(()=>getComputedStyle(document.getElementById("schedulerPopover")).display === "none"));

  // Click block opens session popover; mark done logs time and keeps task open; Esc returns focus to block
  await page.evaluate(()=>{ const b=Array.from(document.querySelectorAll('#schedulerTimeline [data-action="select-block"]')).find(x=>(x.getAttribute("aria-label")||"").includes("09:00")); if(b) b.click(); });
  await delay(250);
  const blockPop = await page.evaluate(()=>({
    visible: getComputedStyle(document.getElementById("schedulerPopover")).display !== "none",
    title: document.getElementById("schedulerPopoverTitle")?.textContent,
    hasDone: !!document.getElementById("schedulerPopoverDone"),
    hasRemove: !!document.getElementById("schedulerPopoverRemoveBlock"),
    hasStart: !!document.getElementById("schedulerPopoverStart"),
    hasDuration: !!document.getElementById("schedulerPopoverDuration")
  }));
  ok("session block opens session popover", blockPop.visible && blockPop.title === "Plan me");
  ok("session popover controls present", blockPop.hasDone && blockPop.hasRemove && blockPop.hasStart && blockPop.hasDuration);
  await page.evaluate(()=>document.getElementById("schedulerPopoverDone")?.click());
  await delay(400);
  tasks = await getTasks();
  t1 = tasks.find(t=>t.id==="t1");
  ok("Mark session done logs allocated time only", (t1?.timeEntries||[]).some(e=>e.source==="scheduler" && e.minutes===30) && t1.done === false);
  ok("Mark session done keeps session popover open", await page.evaluate(()=>getComputedStyle(document.getElementById("schedulerPopover")).display !== "none"));

  await page.keyboard.press("Escape");
  await delay(200);
  const focusAfterBlockEsc = await page.evaluate(()=>{
    const a=document.activeElement;
    return { hidden: getComputedStyle(document.getElementById("schedulerPopover")).display === "none", block: a?.dataset?.blockId || "" };
  });
  ok("Esc closes session popover and returns focus to block", focusAfterBlockEsc.hidden && !!focusAfterBlockEsc.block);

  // Break popover has no focus/session done controls, then removes break
  await page.evaluate(()=>{ const b=Array.from(document.querySelectorAll('#schedulerTimeline [data-action="select-block"]')).find(x=>(x.getAttribute("aria-label")||"").startsWith("Break")); if(b) b.click(); });
  await delay(250);
  const breakPop = await page.evaluate(()=>({
    hasDone: !!document.getElementById("schedulerPopoverDone"),
    hasRemove: document.getElementById("schedulerPopoverRemoveBlock")?.getAttribute("aria-label") || "",
    duration: document.getElementById("schedulerPopoverDuration")?.value
  }));
  ok("break popover has no done controls", !breakPop.hasDone);
  ok("break popover shows duration and Remove break", breakPop.duration === "10" && breakPop.hasRemove.includes("Remove break"));
  await page.evaluate(()=>document.getElementById("schedulerPopoverRemoveBlock")?.click());
  await delay(300);
  tasks = await getTasks();
  t1 = tasks.find(t=>t.id==="t1");
  ok("Remove break removes only break block", !(t1?.schedulerBlocks||[]).some(b=>b.kind==="break") && (t1?.schedulerBlocks||[]).some(b=>b.kind==="focus"));

  // Header Add break creation popover enforces min 5
  await page.evaluate(()=>document.getElementById("schedulerAddBreakHeader")?.click());
  await delay(200);
  const createBreak = await page.evaluate(()=>({
    visible: getComputedStyle(document.getElementById("schedulerPopover")).display !== "none",
    title: document.getElementById("schedulerPopoverTitle")?.textContent,
    owner: !!document.getElementById("schedulerBreakOwner"),
    hasAddBreak: !!document.getElementById("schedulerAddBreak")
  }));
  ok("Add break header opens creation popover", createBreak.visible && createBreak.title === "Add break" && createBreak.owner && createBreak.hasAddBreak);
  await page.evaluate(()=>{
    const s=document.getElementById("schedulerPopoverStart"); const dur=document.getElementById("schedulerPopoverDuration");
    if(s) s.value="11:00"; if(dur) dur.value="2";
    document.getElementById("schedulerAddBreak")?.click();
  });
  await delay(350);
  tasks = await getTasks();
  t1 = tasks.find(t=>t.id==="t1");
  ok("break creation clamps duration to min 5", (t1?.schedulerBlocks||[]).some(b=>b.kind==="break" && b.durationMinutes===5 && b.startTime==="11:00"));

  // Palette flow: clicking a task arms it without opening a form; repeated slot clicks add multiple sessions.
  await page.evaluate(()=>{ const card=document.querySelector('#schedulerTodayList .scheduler-task-card[data-task-id="t2"]'); if(card) card.click(); });
  await delay(200);
  const armed = await page.evaluate(()=>({
    selected: !!document.querySelector('#schedulerTodayList .scheduler-task-card[data-task-id="t2"].is-selected'),
    popoverHidden: getComputedStyle(document.getElementById("schedulerPopover")).display === "none",
    status: document.getElementById("schedulerStatus")?.textContent || ""
  }));
  ok("clicking task arms it without opening a form", armed.selected && armed.popoverHidden && /time slot/i.test(armed.status));
  await page.evaluate(()=>{ document.querySelector('[data-action="slot"][data-start-minutes="840"]')?.click(); });
  await delay(400);
  tasks = await getTasks();
  let t2 = tasks.find(t=>t.id==="t2");
  ok("slot click places armed task", (t2?.schedulerBlocks||[]).some(b=>b.dateKey===todayKey && b.startTime==="14:00"));
  ok("task stays armed after placing", await page.evaluate(()=>!!document.querySelector('#schedulerTodayList .scheduler-task-card[data-task-id="t2"].is-selected')));
  await page.evaluate(()=>{ document.querySelector('[data-action="slot"][data-start-minutes="870"]')?.click(); });
  await delay(400);
  tasks = await getTasks();
  t2 = tasks.find(t=>t.id==="t2");
  const t2Focus = (t2?.schedulerBlocks||[]).filter(b=>b.dateKey===todayKey && b.kind==="focus");
  ok("second slot click adds another session for same task", t2Focus.length === 2 && t2Focus.some(b=>b.startTime==="14:00") && t2Focus.some(b=>b.startTime==="14:30"));

  // Inline remove control on a block removes only that session.
  await page.evaluate(()=>{ const block=Array.from(document.querySelectorAll('#schedulerTimeline [data-action="select-block"]')).find(x=>(x.getAttribute("aria-label")||"").includes("14:30 to 15:00")); block?.querySelector('[data-action="remove-block"]')?.click(); });
  await delay(400);
  tasks = await getTasks();
  t2 = tasks.find(t=>t.id==="t2");
  const t2AfterRemove = (t2?.schedulerBlocks||[]).filter(b=>b.dateKey===todayKey && b.kind==="focus");
  ok("inline remove button removes one session", t2AfterRemove.length === 1 && t2AfterRemove[0].startTime === "14:00");

  // Delete key removes the selected block.
  await page.evaluate(()=>{ const block=Array.from(document.querySelectorAll('#schedulerTimeline [data-action="select-block"]')).find(x=>(x.getAttribute("aria-label")||"").includes("14:00 to 14:30")); block?.click(); });
  await delay(250);
  await page.evaluate(()=>{ if (document.activeElement && typeof document.activeElement.blur === "function") document.activeElement.blur(); });
  await page.keyboard.press("Delete");
  await delay(400);
  tasks = await getTasks();
  t2 = tasks.find(t=>t.id==="t2");
  ok("Delete key removes selected block", (t2?.schedulerBlocks||[]).filter(b=>b.dateKey===todayKey && b.kind==="focus").length === 0);

  const hard = errs.filter(m=>!/favicon|ResizeObserver|third-party|Failed to load resource/i.test(m));
  ok("no hard page errors", hard.length === 0);
  if (hard.length) console.log(hard);
} finally {
  await browser.close();
  server.close();
}
if (process.exitCode) process.exit(process.exitCode);
console.log("Scheduler stage C plan e2e: PASS");
