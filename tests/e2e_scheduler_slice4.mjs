import { assert } from "node:console";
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
const errs=[]; page.on("pageerror", e=>errs.push(String(e.message||e))); page.on("console", msg=>{ if(msg.type()==='error') errs.push(msg.text()); });
function ok(name, cond){ if(!cond) { console.error("FAIL", name); process.exitCode=1; } else console.log("ok  ", name); }
const delay=(ms)=>new Promise(r=>setTimeout(r,ms));
try {
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  const todayKey = await page.evaluate(()=>{ const d=new Date(); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; });
  const tomorrowKey = await page.evaluate(()=>{ const d=new Date(); d.setDate(d.getDate()+1); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; });

  await page.evaluate(async ({todayKey}) => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks","commitments"], "readwrite"); tx.objectStore("tasks").clear(); tx.objectStore("commitments").clear(); tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks","commitments"], "readwrite"); const ts=tx.objectStore("tasks"); const cs=tx.objectStore("commitments");
      ts.put({ id:"t1", title:"Multi task", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:"", schedulerIntent:{ defaultSessionMinutes:30 } });
      cs.put({ id:"c1", title:"Read daily", commitmentType:"obligation", recurrence:{ frequency:"daily" }, completions:{}, createdAt:1, updatedAt:1, timeEntries:[], schedulerBlocks:[], schedulerIntent:{ defaultSessionMinutes:30 } });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    });
    db.close();
  }, {todayKey});
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(300);
  // Stage C: stage task in Choose, then continue to Plan for placement.
  await page.evaluate(()=>document.getElementById('schedulerViewChoose')?.click());
  await delay(200);
  await page.evaluate(()=>{ const btn=Array.from(document.querySelectorAll('[data-action="choose-add"]')).find(b=>b.dataset.taskId==='t1'); if(btn) btn.click(); });
  await delay(300);
  await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseContinue'); if(b && !b.disabled) b.click(); });
  await delay(300);

  // select task and add future session
  await page.evaluate(()=>{ const btn=document.querySelector('.scheduler-task-card[data-task-id] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(100);
  await page.evaluate((tomorrowKey)=>{ const d=document.getElementById("schedulerPopoverDate"); const s=document.getElementById("schedulerPopoverStart"); const dur=document.getElementById("schedulerPopoverDuration"); if(d) d.value=tomorrowKey; if(s) s.value="09:00"; if(dur) dur.value="30"; document.getElementById("schedulerAddSession")?.click(); }, tomorrowKey);
  await delay(400);
  // add another session today
  await page.evaluate((todayKey)=>{ const d=document.getElementById("schedulerPopoverDate"); const s=document.getElementById("schedulerPopoverStart"); const dur=document.getElementById("schedulerPopoverDuration"); if(d) d.value=todayKey; if(s) s.value="10:00"; if(dur) dur.value="30"; document.getElementById("schedulerAddSession")?.click(); }, todayKey);
  await delay(400);
  const tasks1 = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows; });
  const t1 = tasks1.find(t=>t.id==="t1");
  ok("multi-session created (2 blocks)", (t1?.schedulerBlocks||[]).length === 2);
  ok("future-day session exists", (t1?.schedulerBlocks||[]).some(b=>b.dateKey===tomorrowKey));
  ok("today session exists", (t1?.schedulerBlocks||[]).some(b=>b.dateKey===todayKey));

  // add break to today
  await page.evaluate((todayKey)=>{ const d=document.getElementById("schedulerPopoverDate"); const s=document.getElementById("schedulerPopoverStart"); const br=document.getElementById("schedulerBreakMinutes"); if(d) d.value=todayKey; if(s) s.value="10:30"; if(br) br.value="10"; document.getElementById("schedulerAddBreak")?.click(); }, todayKey);
  await delay(400);
  const tasks2 = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows; });
  const t2 = tasks2.find(t=>t.id==="t1");
  ok("break block created", (t2?.schedulerBlocks||[]).some(b=>b.kind==="break" && b.durationMinutes===10));

  // log session (no clock block)
  const blocksBeforeLog = (t2?.schedulerBlocks||[]).length;
  await page.evaluate((todayKey)=>{ const d=document.getElementById("schedulerPopoverDate"); const sm=document.getElementById("schedulerSessionMinutes"); if(d) d.value=todayKey; if(sm) sm.value="30"; document.getElementById("schedulerLogSession")?.click(); }, todayKey);
  await delay(400);
  const tasks3 = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows; });
  const t3 = tasks3.find(t=>t.id==="t1");
  const logEntries = (t3?.timeEntries||[]).filter(e=>e && e.source==="scheduler" && String(e.schedulerBlockId||"").startsWith("log:"));
  ok("log session created scheduler time entry", logEntries.length === 1);
  ok("log session did not create clock block", (t3?.schedulerBlocks||[]).length === blocksBeforeLog);

  // commitment occurrence selection and add session
  await page.evaluate(()=>{ document.getElementById('schedulerPopoverClose')?.click(); });
  await delay(100);
  await page.evaluate(()=>{ const btn=document.querySelector('.scheduler-task-card[data-home-kind="commitment-occurrence"] [data-action="plan-sessions-occ"]'); if(btn) btn.click(); });
  await delay(200);
  await page.evaluate((todayKey)=>{ 
    const d=document.getElementById("schedulerPopoverDate"); const s=document.getElementById("schedulerPopoverStart"); const dur=document.getElementById("schedulerPopoverDuration"); 
    if(d) d.value=todayKey; if(s) s.value="07:00"; if(dur) dur.value="20"; 
    document.getElementById("schedulerAddSession")?.click(); 
  }, todayKey);
  await delay(500);
  const commitments = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("commitments","readonly"); const r=tx.objectStore("commitments").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows; });
  const c1 = commitments.find(c=>c.id==="c1");
  ok("commitment occurrence session block created", (c1?.schedulerBlocks||[]).some(b=>b.dateKey===todayKey && b.durationMinutes===20));

  // open plan day and verify timeline shows blocks
  await page.evaluate(()=>document.getElementById("schedulerViewPlan")?.click());
  await delay(300);
  const blockCount = await page.$$eval('[data-action="select-block"]', els=>els.length);
  ok("plan day shows commitment and task blocks", blockCount >= 2);


  // repeated log dedupe (rapid clicks) + undo log
  await page.evaluate(()=>{ document.getElementById('schedulerPopoverClose')?.click(); });
  await delay(100);
  await page.evaluate(()=>{ const btn=document.querySelector('.scheduler-task-card[data-task-id] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(100);
  const logCountBefore = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); const t=rows.find(x=>x.id==='t1'); return (t?.timeEntries||[]).filter(e=>e&&e.source==='scheduler'&&String(e.schedulerBlockId||'').startsWith('log:')).length; });
  await page.evaluate((todayKey)=>{ const d=document.getElementById("schedulerPopoverDate"); const sm=document.getElementById("schedulerSessionMinutes"); if(d) d.value=todayKey; if(sm) sm.value="30"; const b=document.getElementById("schedulerLogSession"); b?.click(); b?.click(); }, todayKey);
  await delay(500);
  const logCountAfter = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); const t=rows.find(x=>x.id==='t1'); return (t?.timeEntries||[]).filter(e=>e&&e.source==='scheduler'&&String(e.schedulerBlockId||'').startsWith('log:')).length; });
  ok("repeated rapid log click does not duplicate", logCountAfter === logCountBefore + 1);
  await page.evaluate(()=>document.getElementById("schedulerUndoLogSession")?.click());
  await delay(400);
  const logCountUndo = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); const t=rows.find(x=>x.id==='t1'); return (t?.timeEntries||[]).filter(e=>e&&e.source==='scheduler'&&String(e.schedulerBlockId||'').startsWith('log:')).length; });
  ok("undo log removes only that log entry", logCountUndo === logCountBefore);

  // break removal
  await page.evaluate(()=>document.getElementById("schedulerViewPlan")?.click());
  await delay(200);
  await page.evaluate(()=>{ const btn=[...document.querySelectorAll('[data-action="select-block"]')].find(b=>/Break/i.test(b.textContent||'')); if(btn) btn.click(); });
  await delay(200);
  await page.evaluate(()=>document.getElementById("schedulerPopoverRemoveBlock")?.click());
  await delay(400);
  const tasksAfterBreakRemove = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows; });
  const tAfterBreak = tasksAfterBreakRemove.find(t=>t.id==="t1");
  ok("break removal removes break block", !(tAfterBreak?.schedulerBlocks||[]).some(b=>b.kind==="break"));

  // Complete today separate from block done
  await page.evaluate(()=>{ document.getElementById('schedulerPopoverClose')?.click(); });
  await delay(100);
  await page.evaluate(()=>{ const btn=document.querySelector('#schedulerTodayList .scheduler-task-card[data-home-kind="commitment-occurrence"] [data-action="plan-sessions-occ"]'); if(btn) btn.click(); });
  await delay(200);
  await page.evaluate(()=>document.getElementById("schedulerPopoverCompleteToday")?.click());
  await delay(400);
  const commAfterComplete = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("commitments","readonly"); const r=tx.objectStore("commitments").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows.find(c=>c.id==='c1'); });
  ok("Complete today marks commitment occurrence done", JSON.stringify(commAfterComplete?.completions||{}).includes(todayKey));
  ok("Complete today does not mark commitment block done", (commAfterComplete?.schedulerBlocks||[]).every(b=>b.done !== true));

  // remove-from-today preserves other-day sessions and Timer entries
  await page.evaluate(async ({todayKey, tomorrowKey}) => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks"], "readwrite"); const ts=tx.objectStore("tasks");
      ts.put({ id:"t2", title:"Preserve task", done:false, dueDate:"", createdAt:2, updatedAt:2, estimateMinutes:30, timeEntries:[{id:"timer-keep", minutes:15, startedAt:1000, endedAt:2000, dateKey:todayKey, source:"timer"}], schedulerBlocks:[{id:"b-today", dateKey:todayKey, startTime:"08:00", durationMinutes:30, done:false, completedAt:null, kind:"focus"},{id:"b-tomorrow", dateKey:tomorrowKey, startTime:"08:00", durationMinutes:30, done:false, completedAt:null, kind:"focus"}], plannedDate:todayKey, schedulerIntent:null });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    }); db.close();
  }, {todayKey, tomorrowKey});
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseGoToday'); if(b && getComputedStyle(b).display!=='none') b.click(); const h=document.getElementById('schedulerViewHome'); if(h) h.click(); });
  await new Promise(r=>setTimeout(r,150));
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(300);
  await page.evaluate(()=>document.getElementById("schedulerViewPlan")?.click());
  await delay(200);
  await page.evaluate(()=>{ const btn=[...document.querySelectorAll('[data-action="select-block"]')].find(b=>(b.getAttribute('aria-label')||'').includes('Preserve task')); if(btn) btn.click(); });
  await delay(200);
  await page.evaluate(()=>document.getElementById("schedulerPopoverRemoveToday")?.click());
  await delay(400);
  const t2After = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows.find(t=>t.id==='t2'); });
  ok("remove-from-today preserves other-day session", (t2After?.schedulerBlocks||[]).some(b=>b.dateKey===tomorrowKey));
  ok("remove-from-today removes today's session", !(t2After?.schedulerBlocks||[]).some(b=>b.dateKey===todayKey));
  ok("remove-from-today preserves Timer entries", (t2After?.timeEntries||[]).some(e=>e.id==="timer-keep" && e.source==="timer"));

  // fixed-time task exclusion from Home/Plan next 30m
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks","commitments"], "readwrite"); tx.objectStore("tasks").clear(); tx.objectStore("commitments").clear(); tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks"], "readwrite"); const ts=tx.objectStore("tasks");
      ts.put({ id:"fixed1", title:"Fixed class", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:"", fixedStartTime:"09:00", fixedEndTime:"10:00" });
      ts.put({ id:"open1", title:"Open movable", done:false, dueDate:"", createdAt:2, updatedAt:2, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:"" });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    }); db.close();
  });
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(300);
  // Stage C: fixed-time task excluded from movable Choose lists; movable open task appears.
  const chooseText = await page.evaluate(() => {
    const open = document.getElementById('schedulerChooseOpenList')?.textContent || '';
    const today = document.getElementById('schedulerChooseTodayList')?.textContent || '';
    return open + "\n" + today;
  });
  const onChoose = await page.evaluate(()=>{ const cv=document.getElementById('schedulerChooseView'); return !!(cv && getComputedStyle(cv).display!=='none'); });
  if (onChoose) {
    ok("fixed-time task excluded from movable Choose list", !chooseText.includes("Fixed class") && chooseText.includes("Open movable"));
    // Move open1 to today so Plan next 30m can schedule it
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('[data-action="choose-add"]')).find((b)=>b.dataset.taskId==='open1');
      if (btn) btn.click();
    });
    await delay(250);
    await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseGoToday'); if(b) b.click(); });
    await delay(200);
  } else {
    const homeText2 = await page.evaluate(()=>document.getElementById("schedulerHomeList")?.textContent || "");
    ok("fixed-time task excluded from Home movable list", !homeText2.includes("Fixed class"));
  }
  await page.evaluate(()=>document.getElementById("schedulerPlanNext30")?.click());
  await delay(400);
  const tasksAfterPlan = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows; });
  const fixed = tasksAfterPlan.find(t=>t.id==='fixed1');
  const open = tasksAfterPlan.find(t=>t.id==='open1');
  ok("Plan next 30m does not schedule fixed-time task", !((fixed?.schedulerBlocks||[]).length > 0));
  ok("Plan next 30m schedules movable task", (open?.schedulerBlocks||[]).length > 0);
  const hard = errs.filter(m=>!/favicon|ResizeObserver|third-party|Failed to load resource/i.test(m));
  ok("no hard page errors", hard.length === 0);
  if (hard.length) console.log(hard);
} finally {
  await browser.close();
  server.close();
}
if (process.exitCode) process.exit(process.exitCode);
console.log("Scheduler slice 4 e2e: PASS");
