// Stage C: Choose stage — two-lane task staging, pin, onboarding, day marker.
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
try {
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  const todayKey = await page.evaluate(()=>{ const d=new Date(); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; });
  await page.evaluate(async () => {
    localStorage.clear();
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    const stores = ["tasks","commitments"].filter(s=>db.objectStoreNames.contains(s));
    if (stores.length) await new Promise((resolve, reject) => { const tx = db.transaction(stores, "readwrite"); for(const s of stores) tx.objectStore(s).clear(); tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks","commitments"], "readwrite");
      tx.objectStore("tasks").put({ id:"t1", title:"Primary candidate", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:60, primary:false, timeEntries:[], schedulerBlocks:[], plannedDate:"" });
      tx.objectStore("tasks").put({ id:"t2", title:"Secondary candidate", done:false, dueDate:"", createdAt:2, updatedAt:2, estimateMinutes:30, primary:false, timeEntries:[], schedulerBlocks:[], plannedDate:"" });
      tx.objectStore("commitments").put({ id:"c-flex", title:"Daily reading", commitmentType:"obligation", recurrence:{ frequency:"daily" }, completions:{}, primary:false, createdAt:1, updatedAt:1, timeEntries:[], schedulerBlocks:[] });
      tx.objectStore("commitments").put({ id:"c-fixed", title:"Fixed class", commitmentType:"obligation", recurrence:{ frequency:"daily", startTime:"09:00", endTime:"10:00" }, completions:{}, primary:false, createdAt:2, updatedAt:2, timeEntries:[], schedulerBlocks:[] });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    });
    db.close();
  });
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(400);

  const initial = await page.evaluate(()=>({
    choose: getComputedStyle(document.getElementById("schedulerChooseView")).display !== "none",
    plan: getComputedStyle(document.getElementById("schedulerPlanView")).display !== "none",
    today: getComputedStyle(document.getElementById("schedulerHomeView")).display !== "none",
    title: document.getElementById("schedulerTitle")?.textContent,
    open: document.getElementById("schedulerChooseOpenList")?.textContent || "",
    todayLane: document.getElementById("schedulerChooseTodayList")?.textContent || "",
    anchors: document.getElementById("schedulerChooseAnchors")?.textContent || "",
    continueDisabled: document.getElementById("schedulerChooseContinue")?.disabled,
    inspector: !!document.getElementById("schedulerInspectorWrap")
  }));
  ok("fresh day opens Choose", initial.choose && !initial.plan && !initial.today);
  ok("Choose title", initial.title === "Choose today");
  ok("open lane has open tasks", initial.open.includes("Primary candidate") && initial.open.includes("Secondary candidate"));
  ok("flexible occurrence starts in Today lane", initial.todayLane.includes("Daily reading"));
  ok("fixed commitment is a read-only anchor", initial.anchors.includes("Fixed class"));
  ok("Continue enabled because flexible occurrence is in Today", initial.continueDisabled === false);
  ok("no inspector in DOM", initial.inspector === false);
  ok("onboarding flag set once when pin UI visible", await page.evaluate(()=>localStorage.getItem("neuronet:scheduler-pin-onboarding:v1") === "1"));
  ok("pin onboarding message pushed", await page.evaluate(()=> (document.body.innerText || "").includes("Pin the work that matters most as Primary")));
  ok("first Choose visit shows stage guide", await page.evaluate(()=>localStorage.getItem("neuronet:scheduler-guide:choose:v1") === "1" && (document.body.innerText || "").includes("Choose today: add the tasks you intend to work on")));

  // Pin t1 primary
  await page.evaluate(()=>{ const b=Array.from(document.querySelectorAll('[data-action="toggle-primary"]')).find(x=>x.dataset.ownerId==='t1'); if(b) b.click(); });
  await delay(400);
  let tasks = await getRows("tasks");
  ok("pin persists primary true", tasks.find(t=>t.id==="t1")?.primary === true);
  const afterPin = await page.evaluate(()=>({
    pressed: document.querySelector('[data-action="toggle-primary"][data-owner-id="t1"]')?.getAttribute("aria-pressed"),
    firstTitle: document.querySelector("#schedulerChooseOpenList .scheduler-task-card .scheduler-task-title")?.textContent
  }));
  ok("pin aria-pressed updated", afterPin.pressed === "true");
  ok("primary sorts first in Choose", afterPin.firstTitle === "Primary candidate");

  // Move task to Today lane
  await page.evaluate(()=>{ const b=Array.from(document.querySelectorAll('[data-action="choose-add"]')).find(x=>x.dataset.taskId==='t1'); if(b) b.click(); });
  await delay(300);
  tasks = await getRows("tasks");
  ok("Add to today sets plannedDate", tasks.find(t=>t.id==="t1")?.plannedDate === todayKey);
  let lanes = await page.evaluate(()=>({
    open: document.getElementById("schedulerChooseOpenList")?.textContent || "",
    todayLane: document.getElementById("schedulerChooseTodayList")?.textContent || "",
    continueDisabled: document.getElementById("schedulerChooseContinue")?.disabled,
    removeCount: Array.from(document.querySelectorAll('[data-home-kind="commitment-occurrence"]')).filter(c=>c.closest("#schedulerChooseTodayList")).length
  }));
  ok("task moved out of Open lane", !lanes.open.includes("Primary candidate"));
  ok("task moved into Today lane", lanes.todayLane.includes("Primary candidate"));
  ok("flexible occurrence has no remove button", await page.evaluate(()=>{ const c=document.querySelector('#schedulerChooseTodayList [data-home-kind="commitment-occurrence"]'); return !!c && !c.querySelector('[data-action="choose-remove"]'); }));
  ok("Continue enabled with Today items", lanes.continueDisabled === false);

  // Move out of Today clears staging and returns to Open
  await page.evaluate(()=>{ const b=Array.from(document.querySelectorAll('[data-action="choose-remove"]')).find(x=>x.dataset.taskId==='t1'); if(b) b.click(); });
  await delay(300);
  tasks = await getRows("tasks");
  ok("Remove clears plannedDate", !tasks.find(t=>t.id==="t1")?.plannedDate);
  lanes = await page.evaluate(()=>({ open: document.getElementById("schedulerChooseOpenList")?.textContent || "", todayLane: document.getElementById("schedulerChooseTodayList")?.textContent || "" }));
  ok("removed task returns to Open lane", lanes.open.includes("Primary candidate") && !lanes.todayLane.includes("Primary candidate"));

  // Add back and Continue to plan
  await page.evaluate(()=>{ const b=Array.from(document.querySelectorAll('[data-action="choose-add"]')).find(x=>x.dataset.taskId==='t1'); if(b) b.click(); });
  await delay(300);
  await page.evaluate(()=>document.getElementById("schedulerChooseContinue")?.click());
  await delay(300);
  const afterContinue = await page.evaluate(()=>({
    plan: getComputedStyle(document.getElementById("schedulerPlanView")).display !== "none",
    marker: JSON.parse(localStorage.getItem("neuronet:scheduler-day-flow:v1") || "null")?.dateKey || "",
    rail: document.getElementById("schedulerTodayList")?.textContent || ""
  }));
  ok("Continue to plan shows Plan stage", afterContinue.plan);
  ok("Continue marks today initialized", afterContinue.marker === todayKey);
  ok("Plan rail has today item only", afterContinue.rail.includes("Primary candidate") && !afterContinue.rail.includes("Secondary candidate"));
  ok("Plan rail includes flexible occurrence", afterContinue.rail.includes("Daily reading"));

  // Reopen Scheduler: initialized day lands on Today
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(400);
  const reopened = await page.evaluate(()=>({
    today: getComputedStyle(document.getElementById("schedulerHomeView")).display !== "none",
    choose: getComputedStyle(document.getElementById("schedulerChooseView")).display !== "none",
    title: document.getElementById("schedulerTitle")?.textContent
  }));
  ok("initialized day reopens on Today", reopened.today && !reopened.choose && reopened.title === "Today");

  // Choose tasks nav returns to Choose and preserves marker
  await page.evaluate(()=>document.getElementById("schedulerViewChoose")?.click());
  await delay(250);
  ok("Choose tasks nav opens Choose", await page.evaluate(()=>getComputedStyle(document.getElementById("schedulerChooseView")).display !== "none"));
  ok("marker preserved through nav", await page.evaluate((k)=>JSON.parse(localStorage.getItem("neuronet:scheduler-day-flow:v1") || "null")?.dateKey === k, todayKey));

  const hard = errs.filter(m=>!/favicon|ResizeObserver|third-party|Failed to load resource/i.test(m));
  ok("no hard page errors", hard.length === 0);
  if (hard.length) console.log(hard);
} finally {
  await browser.close();
  server.close();
}
if (process.exitCode) process.exit(process.exitCode);
console.log("Scheduler stage C choose e2e: PASS");
