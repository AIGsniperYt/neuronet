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
      ts.put({ id:"t1", title:"Multi task", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:"", schedulerIntent:{ targetSessions:2, defaultSessionMinutes:30 } });
      cs.put({ id:"c1", title:"Read daily", commitmentType:"obligation", recurrence:{ frequency:"daily" }, completions:{}, createdAt:1, updatedAt:1, timeEntries:[], schedulerBlocks:[], schedulerIntent:{ targetSessions:1, defaultSessionMinutes:30 } });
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

  // select task and add future session
  await page.evaluate(()=>{ const btn=[...document.querySelectorAll('[data-action="select-home"]')].find(b=>b.dataset.homeKind==="task"); btn?.click(); });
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
  await page.evaluate(()=>{ const btn=[...document.querySelectorAll('[data-action="select-home"]')].find(b=>b.dataset.homeKind==="commitment-occurrence"); if (btn) btn.click(); });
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

  const hard = errs.filter(m=>!/favicon|ResizeObserver|third-party|Failed to load resource/i.test(m));
  ok("no hard page errors", hard.length === 0);
  if (hard.length) console.log(hard);
} finally {
  await browser.close();
  server.close();
}
if (process.exitCode) process.exit(process.exitCode);
console.log("Scheduler slice 4 e2e: PASS");
