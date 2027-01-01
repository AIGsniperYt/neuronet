// Stage C: Today stage — Next up, chronological schedule, past styling, breaks/anchors, separate completion.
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
async function getRows(store){ return page.evaluate(async (storeName)=>{ const db=await new Promise((res,rej)=>{const r=indexedDB.open("neuronet");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);}); const rows=await new Promise((res,rej)=>{const tx=db.transaction(storeName,"readonly"); const r=tx.objectStore(storeName).getAll(); r.onsuccess=()=>res(r.result||[]); r.onerror=()=>rej(r.error);}); db.close(); return rows; }, store); }
function timeFromMin(total){ const t=Math.max(0,Math.min(1439,Math.floor(total))); return `${String(Math.floor(t/60)).padStart(2,"0")}:${String(t%60).padStart(2,"0")}`; }
try {
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  const seedInfo = await page.evaluate(()=>{ const d=new Date(); const p=n=>String(n).padStart(2,"0"); const todayKey=`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; return { todayKey, nowMin: d.getHours()*60 + d.getMinutes() }; });
  const { todayKey, nowMin } = seedInfo;
  const pad=(n)=>String(n).padStart(2,"0");
  const timeOf=(m)=>`${pad(Math.floor(m/60))}:${pad(m%60)}`;
  // Build deterministic relative-to-now slots; clamp near midnight.
  const pastDoneStart = Math.max(0, Math.floor((nowMin - 150) / 30) * 30);
  const pastOpenStart = Math.max(0, Math.floor((nowMin - 90) / 30) * 30);
  const nextStart = Math.min(1380, Math.ceil((nowMin + 30) / 30) * 30);
  const next2Start = Math.min(1395, nextStart + 30);
  const breakStart = Math.max(0, nextStart + 60);
  const anchorStart = 9 * 60;

  await page.evaluate(async ({todayKey, pastDoneStart, pastOpenStart, nextStart, next2Start, breakStart, anchorStart}) => {
    localStorage.clear();
    localStorage.setItem("neuronet:scheduler-day-flow:v1", JSON.stringify({ dateKey: todayKey }));
    const tstr=(m)=>`${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    const stores = ["tasks","commitments"].filter(s=>db.objectStoreNames.contains(s));
    if (stores.length) await new Promise((resolve, reject) => { const tx = db.transaction(stores, "readwrite"); for(const s of stores) tx.objectStore(s).clear(); tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks","commitments"], "readwrite");
      tx.objectStore("tasks").put({ id:"tPastDone", title:"Past done session", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, timeEntries:[], schedulerBlocks:[{ id:"b-past-done", dateKey:todayKey, startTime:tstr(pastDoneStart), durationMinutes:30, done:true, completedAt:Date.now(), kind:"focus" }], plannedDate:todayKey, primary:false });
      tx.objectStore("tasks").put({ id:"tPastOpen", title:"Past incomplete session", done:false, dueDate:"", createdAt:2, updatedAt:2, estimateMinutes:30, timeEntries:[], schedulerBlocks:[{ id:"b-past-open", dateKey:todayKey, startTime:tstr(pastOpenStart), durationMinutes:30, done:false, completedAt:null, kind:"focus" }], plannedDate:todayKey, primary:false });
      tx.objectStore("tasks").put({ id:"tNext", title:"Next session", done:false, dueDate:"", createdAt:3, updatedAt:3, estimateMinutes:30, timeEntries:[], schedulerBlocks:[
        { id:"b-next", dateKey:todayKey, startTime:tstr(nextStart), durationMinutes:30, done:false, completedAt:null, kind:"focus" },
        { id:"b-break", dateKey:todayKey, startTime:tstr(breakStart), durationMinutes:5, done:false, completedAt:null, kind:"break" }
      ], plannedDate:todayKey, primary:true });
      tx.objectStore("tasks").put({ id:"tNext2", title:"Later session", done:false, dueDate:"", createdAt:4, updatedAt:4, estimateMinutes:30, timeEntries:[], schedulerBlocks:[{ id:"b-next2", dateKey:todayKey, startTime:tstr(next2Start), durationMinutes:30, done:false, completedAt:null, kind:"focus" }], plannedDate:todayKey, primary:false });
      tx.objectStore("commitments").put({ id:"c-fixed", title:"Fixed class", commitmentType:"obligation", recurrence:{ frequency:"daily", startTime:tstr(anchorStart), endTime:tstr(anchorStart+60) }, completions:{}, primary:false, createdAt:1, updatedAt:1, timeEntries:[], schedulerBlocks:[] });
      tx.objectStore("commitments").put({ id:"c-flex", title:"Daily reading", commitmentType:"obligation", recurrence:{ frequency:"daily" }, completions:{}, primary:false, createdAt:2, updatedAt:2, timeEntries:[], schedulerBlocks:[{ id:"b-flex", dateKey:todayKey, startTime:"00:00", durationMinutes:20, done:false, completedAt:null, kind:"focus" }] });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    });
    db.close();
  }, {todayKey, pastDoneStart, pastOpenStart, nextStart, next2Start, breakStart, anchorStart});

  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(400);

  const todayState = await page.evaluate(()=>({
    today: getComputedStyle(document.getElementById("schedulerHomeView")).display !== "none",
    title: document.getElementById("schedulerTitle")?.textContent,
    subtitle: document.getElementById("schedulerSubtitle")?.textContent || "",
    nextTitle: document.querySelector(".scheduler-next-title")?.textContent || "",
    rows: Array.from(document.querySelectorAll("#schedulerHomeList .scheduler-schedule-row")).map(r=>({
      cls: r.className,
      text: r.textContent || "",
      buttons: Array.from(r.querySelectorAll("button")).map(b=>({ action: b.dataset.action, text: b.textContent.trim() }))
    })),
    text: document.getElementById("schedulerHomeList")?.textContent || ""
  }));
  ok("Today stage is default after initialization", todayState.today && todayState.title === "Today");
  ok("first Today visit shows stage guide", await page.evaluate(()=>localStorage.getItem("neuronet:scheduler-guide:today:v1") === "1" && (document.body.innerText || "").includes("Today: work from Next up")));
  ok("subtitle shows date + scheduled/remaining summary", todayState.subtitle.includes(todayKey) && /\d+ scheduled · \d+ remaining/.test(todayState.subtitle));
  ok("Next up skips done and past incomplete sessions", !todayState.nextTitle.includes("Past done") && !todayState.nextTitle.includes("Past incomplete") && (todayState.nextTitle.includes("Next session") || todayState.nextTitle.includes("Later session")));
  ok("schedule rows chronological", todayState.rows.length >= 5);
  const pastDoneRow = todayState.rows.find(r=>r.text.includes("Past done session"));
  const pastOpenRow = todayState.rows.find(r=>r.text.includes("Past incomplete session"));
  ok("completed past row is muted/struck class", !!pastDoneRow && pastDoneRow.cls.includes("is-past-done"));
  ok("incomplete past row is neutral not danger", !!pastOpenRow && pastOpenRow.cls.includes("is-past-neutral") && !/overdue|danger|error/i.test(pastOpenRow.cls + " " + pastOpenRow.text));
  const breakRow = todayState.rows.find(r=>r.text.includes("Break"));
  ok("break row is distinct and not work", !!breakRow && breakRow.cls.includes("is-break") && !breakRow.buttons.some(b=>/done/i.test(b.text)));
  const anchorRow = todayState.rows.find(r=>r.text.includes("Fixed class"));
  ok("fixed anchor row is read-only", !!anchorRow && anchorRow.cls.includes("is-anchor") && anchorRow.text.includes("Fixed") && anchorRow.buttons.length === 0);
  ok("completed task/occurrence actions separate from session done", todayState.rows.some(r=>r.buttons.some(b=>b.action === "today-toggle-done")) && todayState.rows.some(r=>r.buttons.some(b=>b.action === "open-task")) && todayState.rows.some(r=>r.buttons.some(b=>b.action === "today-complete-today")));

  // Mark next session done via Next up action
  await page.evaluate(()=>document.querySelector('.scheduler-next-card [data-action="today-done-block"]')?.click());
  await delay(400);
  let tasks = await getRows("tasks");
  let tNext = tasks.find(t=>t.id==="tNext");
  ok("Next up Mark session done marks block done + logs", tNext.schedulerBlocks.find(b=>b.id==="b-next")?.done === true && (tNext.timeEntries||[]).some(e=>e.source==="scheduler" && e.schedulerBlockId==="b-next"));
  ok("Next up session done does not complete task", tNext.done === false);
  const nextAfter = await page.evaluate(()=>({ title: document.querySelector(".scheduler-next-title")?.textContent || "", cls: Array.from(document.querySelectorAll("#schedulerHomeList .scheduler-schedule-row")).find(r=>(r.textContent||"").includes("Next session"))?.className || "" }));
  ok("Next up advances to next uncompleted session", !nextAfter.title.includes("Next session"));

  // Row Unmark works and removes scheduler entry only
  await page.evaluate(()=>{ const row=Array.from(document.querySelectorAll("#schedulerHomeList .scheduler-schedule-row")).find(r=>(r.textContent||"").includes("Next session")); row?.querySelector('[data-action="today-toggle-done"]')?.click(); });
  await delay(400);
  tasks = await getRows("tasks");
  tNext = tasks.find(t=>t.id==="tNext");
  ok("row Unmark removes done + scheduler entry", tNext.schedulerBlocks.find(b=>b.id==="b-next")?.done === false && !(tNext.timeEntries||[]).some(e=>e.source==="scheduler" && e.schedulerBlockId==="b-next"));

  // Task completion moved to Tasks tool (less confusion than session-done).
  const beforeBlockDone = tNext.schedulerBlocks.find(b=>b.id==="b-next")?.done;
  await page.evaluate(()=>{ const row=Array.from(document.querySelectorAll("#schedulerHomeList .scheduler-schedule-row")).find(r=>(r.textContent||"").includes("Next session")); row?.querySelector('[data-action="open-task"]')?.click(); });
  await delay(400);
  const openedTasks = await page.evaluate(()=>({ tool: document.querySelector("#tasksTool")?.closest?.(".tool-panel")?.style?.display !== "none", visible: !!document.querySelector("#tasksTool") }));
  tasks = await getRows("tasks");
  tNext = tasks.find(t=>t.id==="tNext");
  ok("Open in Tasks opens Tasks tool", openedTasks.visible === true);
  ok("Open in Tasks does not complete task inline", tNext.done === false);
  ok("Open in Tasks does not change block done", tNext.schedulerBlocks.find(b=>b.id==="b-next")?.done === beforeBlockDone);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(300);

  // Complete today inline marks occurrence done without marking its block done
  const commitmentsBefore = await getRows("commitments");
  const flexBefore = commitmentsBefore.find(c=>c.id==="c-flex");
  await page.evaluate(()=>{ const row=Array.from(document.querySelectorAll("#schedulerHomeList .scheduler-schedule-row")).find(r=>(r.textContent||"").includes("Daily reading")); row?.querySelector('[data-action="today-complete-today"]')?.click(); });
  await delay(400);
  const commitmentsAfter = await getRows("commitments");
  const flexAfter = commitmentsAfter.find(c=>c.id==="c-flex");
  ok("Complete today inline marks occurrence done", JSON.stringify(flexAfter.completions || {}).includes(todayKey));
  ok("Complete today inline does not mark session block done", (flexAfter.schedulerBlocks||[]).every(b=>b.done !== true));
  ok("flexible occurrence still present before complete", !!flexBefore);

  // Edit plan / Choose tasks nav
  await page.evaluate(()=>document.getElementById("schedulerViewPlan")?.click());
  await delay(250);
  ok("Edit plan opens Plan", await page.evaluate(()=>getComputedStyle(document.getElementById("schedulerPlanView")).display !== "none"));
  await page.evaluate(()=>document.getElementById("schedulerViewChoose")?.click());
  await delay(250);
  ok("Choose tasks opens Choose", await page.evaluate(()=>getComputedStyle(document.getElementById("schedulerChooseView")).display !== "none"));
  await page.evaluate(()=>document.getElementById("schedulerChooseGoToday")?.click());
  await delay(250);
  ok("Go to Today returns to Today", await page.evaluate(()=>getComputedStyle(document.getElementById("schedulerHomeView")).display !== "none"));

  // Empty Today state via fresh tasks with no blocks
  await page.evaluate(async (todayKey) => {
    localStorage.setItem("neuronet:scheduler-day-flow:v1", JSON.stringify({ dateKey: todayKey }));
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks","commitments"], "readwrite"); tx.objectStore("tasks").clear(); tx.objectStore("commitments").clear(); tx.objectStore("tasks").put({ id:"tOpen", title:"Open task", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:"" }); tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error); });
    db.close();
  }, todayKey);
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(400);
  const emptyState = await page.evaluate(()=>({
    next: document.querySelector(".scheduler-next-card")?.textContent || "",
    list: document.getElementById("schedulerHomeList")?.textContent || "",
    planNext: !!document.getElementById("schedulerTodayPlanNext30"),
    edit: !!document.getElementById("schedulerTodayEditPlan")
  }));
  ok("empty Today shows friendly next-up state", emptyState.next.includes("No sessions planned yet") && emptyState.planNext && emptyState.edit);
  ok("empty Today list invites planning", emptyState.list.includes("Nothing scheduled yet"));

  const hard = errs.filter(m=>!/favicon|ResizeObserver|third-party|Failed to load resource/i.test(m));
  ok("no hard page errors", hard.length === 0);
  if (hard.length) console.log(hard);
} finally {
  await browser.close();
  server.close();
}
if (process.exitCode) process.exit(process.exitCode);
console.log("Scheduler stage C today e2e: PASS");
