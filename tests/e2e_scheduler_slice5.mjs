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
const dialogAnswers = [];
let dialogCount = 0;
page.on("dialog", async (dialog) => {
  dialogCount += 1;
  const next = dialogAnswers.length ? dialogAnswers.shift() : { accept: true };
  try {
    if (dialog.type() === "prompt") await dialog.accept(next.text ?? "");
    else if (next.accept) await dialog.accept();
    else await dialog.dismiss();
  } catch {}
});
function ok(name, cond){ if(!cond) { console.error("FAIL", name); process.exitCode=1; } else console.log("ok  ", name); }
const delay=(ms)=>new Promise(r=>setTimeout(r,ms));
try {
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  const todayKey = await page.evaluate(()=>{ const d=new Date(); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; });

  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks","commitments"], "readwrite"); if(db.objectStoreNames.contains("tasks")) tx.objectStore("tasks").clear(); if(db.objectStoreNames.contains("commitments")) tx.objectStore("commitments").clear(); tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks"], "readwrite"); const ts=tx.objectStore("tasks");
      ts.put({ id:"t1", title:"Suggest task", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:"", schedulerIntent:{ defaultSessionMinutes:30, breakMinutes:5 } });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    });
    db.close();
  });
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

  // select task
  await page.evaluate(()=>{ const btn=document.querySelector('.scheduler-task-card[data-task-id] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(100);

  // Suggest times: first confirm (accept)
  dialogAnswers.push({ accept: true });
  await page.evaluate(()=>document.getElementById("schedulerSuggestTimes")?.click());
  await delay(500);
  const previewVisible = await page.evaluate(()=>{ const el=document.getElementById("schedulerSuggestionPreview"); return !!el && getComputedStyle(el).display !== "none"; });
  ok("suggestion preview visible", previewVisible);
  const previewText = await page.evaluate(()=>document.getElementById("schedulerSuggestionList")?.textContent || "");
  ok("suggestion preview list has no redundant slot dump", !previewText.includes("08:00–"));
  const ghostState = await page.evaluate(()=>{
    const ghosts = Array.from(document.querySelectorAll("#schedulerTimeline .scheduler-ghost[data-suggest-accept]"));
    const opacity = ghosts.length ? Number(getComputedStyle(ghosts[0]).opacity) : 0;
    const abstractButtons = document.querySelectorAll('#schedulerSuggestionList [data-suggest-accept]').length;
    return { count: ghosts.length, opacity, abstractButtons };
  });
  ok("suggestion previews render as lowered-opacity timeline ghosts", ghostState.count >= 1 && ghostState.opacity > 0 && ghostState.opacity < 1);
  ok("suggestion previews are not abstract slot buttons", ghostState.abstractButtons === 0);
  const blocksBeforeAccept = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return (rows.find(t=>t.id==="t1")?.schedulerBlocks||[]).length; });
  ok("no blocks before accept", blocksBeforeAccept === 0);

  // Accept one
  await page.evaluate(()=>{ const btn=document.querySelector('[data-suggest-accept="0"]'); if(btn) btn.click(); });
  await delay(400);
  const blocksAfterOne = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return (rows.find(t=>t.id==="t1")?.schedulerBlocks||[]).length; });
  ok("accept one creates one block", blocksAfterOne === 1);
  const ghostAfterAccept = await page.evaluate(()=>document.querySelectorAll("#schedulerTimeline .scheduler-ghost[data-suggest-accept]").length);
  ok("accept one removes its timeline ghost", ghostAfterAccept < ghostState.count);

  // Dismiss remaining
  await page.evaluate(()=>document.getElementById("schedulerDismissSuggestions")?.click());
  await delay(100);
  const previewGone = await page.evaluate(()=>{ const el=document.getElementById("schedulerSuggestionPreview"); return !el || getComputedStyle(el).display === "none"; });
  ok("dismiss hides preview", previewGone);
  const ghostsAfterDismiss = await page.evaluate(()=>document.querySelectorAll("#schedulerTimeline .scheduler-ghost[data-suggest-accept]").length);
  ok("dismiss removes timeline ghosts", ghostsAfterDismiss === 0);

  // Suggest again (reuse prompt -> accept) then accept all
  dialogAnswers.push({ accept: true });
  await page.evaluate(()=>document.getElementById("schedulerSuggestTimes")?.click());
  await delay(500);
  const preview2 = await page.evaluate(()=>{ const el=document.getElementById("schedulerSuggestionPreview"); return !!el && getComputedStyle(el).display !== "none"; });
  ok("second suggestion preview visible", preview2);
  await page.evaluate(()=>document.getElementById("schedulerAcceptAllSuggestions")?.click());
  await delay(600);
  const blocksAfterAll = await page.evaluate(async ()=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction("tasks","readonly"); const r=tx.objectStore("tasks").getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return (rows.find(t=>t.id==="t1")?.schedulerBlocks||[]).length; });
  ok("accept all creates remaining suggested blocks", blocksAfterAll >= 2);

  // Third suggest should auto-apply ratio (no dialog). We do not push an answer.
  const dialogCountBefore = dialogCount;
  await page.evaluate(()=>document.getElementById("schedulerSuggestTimes")?.click());
  await delay(500);
  ok("auto-apply used no dialog", dialogCount === dialogCountBefore);
  const preview3 = await page.evaluate(()=>{ const el=document.getElementById("schedulerSuggestionPreview"); return !!el && getComputedStyle(el).display !== "none"; });
  ok("auto-apply still shows preview", preview3);

  // stale preview clears on view change (Plan -> Today)
  await page.evaluate(()=>document.getElementById("schedulerViewHome")?.click());
  await delay(200);
  const previewAfterViewChange = await page.evaluate(()=>{ const el=document.getElementById("schedulerSuggestionPreview"); return !el || getComputedStyle(el).display === "none"; });
  ok("preview clears on view change", previewAfterViewChange);

  // future-date window uses 08:00-22:00
  await page.evaluate(()=>document.getElementById("schedulerViewPlan")?.click());
  await delay(200);
  await page.evaluate(()=>{ const btn=document.querySelector('#schedulerTodayList .scheduler-task-card[data-task-id] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(100);
  const tomorrow = await page.evaluate(()=>{ const d=new Date(); d.setDate(d.getDate()+1); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; });
  await page.evaluate((tomorrow)=>{ const d=document.getElementById("schedulerPopoverDate"); if(d) d.value=tomorrow; }, tomorrow);
  const dialogCountBeforeFuture = dialogCount;
  await page.evaluate(()=>document.getElementById("schedulerSuggestTimes")?.click());
  await delay(500);
  ok("future-date suggest auto-applies without dialog", dialogCount === dialogCountBeforeFuture);
  const futureNote = await page.evaluate(()=>document.getElementById("schedulerSuggestionNote")?.textContent || "");
  ok("future-date suggestion note names date", futureNote.includes(tomorrow));
  const futureGhosts = await page.evaluate(()=>document.querySelectorAll("#schedulerTimeline .scheduler-ghost[data-suggest-accept]").length);
  ok("future-date suggestions stay summarized off today's timeline", futureGhosts === 0);

  // stale preview clears on selection clear/close
  await page.evaluate(()=>document.getElementById("schedulerPopoverClose")?.click());
  await delay(100);
  const previewAfterClose = await page.evaluate(()=>{ const el=document.getElementById("schedulerSuggestionPreview"); return !el || getComputedStyle(el).display === "none"; });
  ok("preview clears on popover close", previewAfterClose);

  // system message visible and survives tool switch
  const msgVisible = await page.evaluate(()=>{ const t = document.body.innerText || ""; return t.includes("rhythm") || t.includes("I'll use"); });
  ok("system message visible", msgVisible);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("tasks",{}); });
  await delay(300);
  const msgSurvives = await page.evaluate(()=>{ const t = document.body.innerText || ""; return t.includes("rhythm") || t.includes("I'll use"); });
  ok("system message survives tool switch", msgSurvives);

  // date-mismatch preview rejection
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks"], "readwrite"); const ts=tx.objectStore("tasks");
      ts.put({ id:"t3", title:"Date mismatch task", done:false, dueDate:"", createdAt:3, updatedAt:3, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:"", schedulerIntent:{ defaultSessionMinutes:30, breakMinutes:0 } });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    }); db.close();
  });
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(300);
  // Stage C: add to today then plan
  await page.evaluate(()=>{
    const chooseBtn=document.getElementById('schedulerViewChoose'); if(chooseBtn) chooseBtn.click();
  });
  await delay(200);
  await page.evaluate(()=>{ const btn=Array.from(document.querySelectorAll('[data-action="choose-add"]')).find(b=>b.dataset.taskId==='t3'); if(btn) btn.click(); });
  await delay(300);
  await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseContinue'); if(b && !b.disabled) b.click(); });
  await delay(300);
  await page.evaluate(()=>{ const btn=document.getElementById('schedulerViewPlan'); if(btn) btn.click(); });
  await delay(200);
  await page.evaluate(()=>{ const btn=document.querySelector('.scheduler-task-card[data-task-id="t3"] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(200);
  // ratio already learned? no, fresh task no learned ratio; but we are in same origin and localStorage may have ratio? no ratio stored globally. Need to accept confirm.
  dialogAnswers.push({ accept: true }); // confirm ratio
  await page.evaluate(()=>document.getElementById("schedulerSuggestTimes")?.click());
  await delay(500);
  const previewBeforeDateChange = await page.evaluate(()=>{ const el=document.getElementById("schedulerSuggestionPreview"); return !!el && getComputedStyle(el).display !== "none"; });
  ok("date-mismatch: preview shown", previewBeforeDateChange);
  const tomorrow2 = await page.evaluate(()=>{ const d=new Date(); d.setDate(d.getDate()+1); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; });
  await page.evaluate((tomorrow2)=>{ const d=document.getElementById("schedulerPopoverDate"); if(d){ d.value=tomorrow2; d.dispatchEvent(new Event('change',{bubbles:true})); } }, tomorrow2);
  await delay(200);
  const previewAfterDateChange = await page.evaluate(()=>{ const el=document.getElementById("schedulerSuggestionPreview"); return !el || getComputedStyle(el).display === "none"; });
  ok("date-mismatch: preview cleared on date change", previewAfterDateChange);

  // habit hint/bimodal option
  await page.evaluate(async ({todayKey}) => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    const yesterday = (()=>{ const d=new Date(); d.setDate(d.getDate()-1); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; })();
    const twoDays = (()=>{ const d=new Date(); d.setDate(d.getDate()-2); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; })();
    const threeDays = (()=>{ const d=new Date(); d.setDate(d.getDate()-3); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; })();
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks"], "readwrite"); const ts=tx.objectStore("tasks");
      ts.put({ id:"tHabit", title:"Habit task", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, timeEntries:[], schedulerBlocks:[
        {id:"h1", dateKey:yesterday, startTime:"09:00", durationMinutes:30, done:true, completedAt:Date.now(), kind:"focus"},
        {id:"h2", dateKey:twoDays, startTime:"09:30", durationMinutes:30, done:true, completedAt:Date.now(), kind:"focus"},
        {id:"h3", dateKey:threeDays, startTime:"10:00", durationMinutes:30, done:true, completedAt:Date.now(), kind:"focus"}
      ], plannedDate:"", schedulerIntent:{ defaultSessionMinutes:30, breakMinutes:0, learnedRatio:{focusMinutes:30,breakMinutes:0,samples:2,updatedAt:Date.now(),autoApply:true} } });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    }); db.close();
  }, {todayKey});
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(300);
  await page.evaluate(()=>{ const chooseBtn=document.getElementById('schedulerViewChoose'); if(chooseBtn) chooseBtn.click(); });
  await delay(200);
  await page.evaluate(()=>{ const btn=Array.from(document.querySelectorAll('[data-action="choose-add"]')).find(b=>b.dataset.taskId==='tHabit'); if(btn) btn.click(); });
  await delay(300);
  await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseContinue'); if(b && !b.disabled) b.click(); });
  await delay(300);
  await page.evaluate(()=>{ const btn=document.getElementById('schedulerViewPlan'); if(btn) btn.click(); });
  await delay(200);
  await page.evaluate(()=>{ const btn=document.querySelector('.scheduler-task-card[data-task-id="tHabit"] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(200);
  const dialogCountBeforeHabit = dialogCount;
  await page.evaluate(()=>document.getElementById("schedulerSuggestTimes")?.click());
  await delay(500);
  ok("habit suggest uses auto ratio (no dialog)", dialogCount === dialogCountBeforeHabit);
  const habitNote = await page.evaluate(()=>document.getElementById("schedulerSuggestionNote")?.textContent || "");
  ok("habit hint shown", habitNote.toLowerCase().includes("usual time") || habitNote.toLowerCase().includes("morning"));

  // decline keeps asking
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks"], "readwrite"); const ts=tx.objectStore("tasks");
      ts.put({ id:"t2", title:"Decline task", done:false, dueDate:"", createdAt:2, updatedAt:2, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:"", schedulerIntent:{ defaultSessionMinutes:30, breakMinutes:5 } });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    }); db.close();
  });
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(300);
  await page.evaluate(()=>{ const chooseBtn=document.getElementById('schedulerViewChoose'); if(chooseBtn) chooseBtn.click(); });
  await delay(200);
  await page.evaluate(()=>{ const btn=Array.from(document.querySelectorAll('[data-action="choose-add"]')).find(b=>b.dataset.taskId==='t2'); if(btn) btn.click(); });
  await delay(300);
  await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseContinue'); if(b && !b.disabled) b.click(); });
  await delay(300);
  await page.evaluate(()=>{ const btn=document.getElementById('schedulerViewPlan'); if(btn) btn.click(); });
  await delay(200);
  await page.evaluate(()=>{ const btn=document.querySelector('.scheduler-task-card[data-task-id="t2"] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(200);
  dialogAnswers.push({ accept: false }); // decline
  await page.evaluate(()=>document.getElementById("schedulerSuggestTimes")?.click());
  await delay(500);
  const declinedPreview = await page.evaluate(()=>{ const el=document.getElementById("schedulerSuggestionPreview"); return !!el && getComputedStyle(el).display !== "none"; });
  ok("decline still shows preview for this action", declinedPreview);
  // next time should ask again
  dialogAnswers.push({ accept: false });
  await page.evaluate(()=>document.getElementById("schedulerSuggestTimes")?.click());
  await delay(500);
  ok("decline causes re-ask on next suggest", dialogAnswers.length === 0);

  const hard = errs.filter(m=>!/favicon|ResizeObserver|third-party|Failed to load resource/i.test(m));
  ok("no hard page errors", hard.length === 0);
  if (hard.length) console.log(hard);
} finally {
  await browser.close();
  server.close();
}
if (process.exitCode) process.exit(process.exitCode);
console.log("Scheduler slice 5 e2e: PASS");
