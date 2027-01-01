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

  await page.evaluate(async (todayKey) => {
    localStorage.clear();
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    const stores = ["tasks","commitments"].filter(s=>db.objectStoreNames.contains(s));
    if (stores.length) await new Promise((resolve, reject) => { const tx = db.transaction(stores, "readwrite"); for(const s of stores) tx.objectStore(s).clear(); tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks","commitments"], "readwrite");
      tx.objectStore("tasks").put({ id:"p1", title:"Primary task", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, primary:true, timeEntries:[], schedulerBlocks:[], plannedDate:todayKey, schedulerIntent:{} });
      tx.objectStore("tasks").put({ id:"s1", title:"Secondary task", done:false, dueDate:"", createdAt:2, updatedAt:2, estimateMinutes:30, primary:false, timeEntries:[], schedulerBlocks:[{id:"b1",dateKey:todayKey,startTime:"09:00",durationMinutes:30,kind:"focus",done:true,completedAt:Date.now()},{id:"b2",dateKey:todayKey,startTime:"10:00",durationMinutes:30,kind:"focus",done:false}], plannedDate:todayKey, schedulerIntent:{} });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    });
    db.close();
  }, todayKey);

  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseGoToday'); if(b && getComputedStyle(b).display!=='none') b.click(); const h=document.getElementById('schedulerViewHome'); if(h) h.click(); });
  await new Promise(r=>setTimeout(r,150));
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(500);

  const msg1 = await page.evaluate(()=>{ const t = document.body.innerText || ""; return t.includes("Primary work has no focus sessions planned today") || t.includes("primary sessions done"); });
  ok("insight toast shown", msg1);

  // dismiss
  await page.evaluate(()=>{ const msg=[...document.querySelectorAll('.nn-system-message')].find(m=>(m.textContent||'').includes('Primary work has no focus sessions planned today')); const btn=msg ? [...msg.querySelectorAll('.nn-system-message-btn')].find(b=>b.textContent.trim()==='Dismiss') : null; if(btn) btn.click(); });
  await delay(300);
  const msgGone = await page.evaluate(()=>{ const t = document.body.innerText || ""; return t.includes("Primary work has no focus sessions planned today") || t.includes("primary sessions done"); });
  ok("insight dismissed", !msgGone);

  // trigger refresh/re-render by switching views
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("tasks",{}); });
  await delay(200);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseGoToday'); if(b && getComputedStyle(b).display!=='none') b.click(); const h=document.getElementById('schedulerViewHome'); if(h) h.click(); });
  await new Promise(r=>setTimeout(r,150));
  await delay(500);
  const msgBack = await page.evaluate(()=>{ const t = document.body.innerText || ""; return t.includes("Primary work has no focus sessions planned today") || t.includes("primary sessions done"); });
  ok("dismissed insight does not immediately return", !msgBack);

  // bimodal habit options
  await page.evaluate(async (todayKey) => {
    const y1 = (()=>{ const d=new Date(); d.setDate(d.getDate()-1); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; })();
    const y2 = (()=>{ const d=new Date(); d.setDate(d.getDate()-2); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; })();
    const y3 = (()=>{ const d=new Date(); d.setDate(d.getDate()-3); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; })();
    const y4 = (()=>{ const d=new Date(); d.setDate(d.getDate()-4); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; })();
    const db = await new Promise((resolve, reject) => { const req = indexedDB.open("neuronet"); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks"], "readwrite"); const ts=tx.objectStore("tasks");
      const y5 = (()=>{ const d=new Date(); d.setDate(d.getDate()-5); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; })();
      const y6 = (()=>{ const d=new Date(); d.setDate(d.getDate()-6); const p=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; })();
      ts.put({ id:"hb", title:"Bimodal task", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, timeEntries:[], schedulerBlocks:[
        {id:"h1", dateKey:y1, startTime:"09:00", durationMinutes:30, done:true, kind:"focus"},
        {id:"h2", dateKey:y2, startTime:"09:30", durationMinutes:30, done:true, kind:"focus"},
        {id:"h3", dateKey:y3, startTime:"10:00", durationMinutes:30, done:true, kind:"focus"},
        {id:"h4", dateKey:y4, startTime:"18:00", durationMinutes:30, done:true, kind:"focus"},
        {id:"h5", dateKey:y5, startTime:"18:30", durationMinutes:30, done:true, kind:"focus"},
        {id:"h6", dateKey:y6, startTime:"19:00", durationMinutes:30, done:true, kind:"focus"},
      ], plannedDate:"", schedulerIntent:{ defaultSessionMinutes:30, breakMinutes:0, learnedRatio:{focusMinutes:30,breakMinutes:0,samples:2,updatedAt:Date.now(),autoApply:true} } });
      tx.oncomplete=()=>resolve(); tx.onerror=()=>reject(tx.error);
    }); db.close();
  }, todayKey);
  await page.goto(base+"index.html",{waitUntil:"networkidle2"});
  await page.waitForSelector("#loadingOverlay",{hidden:true,timeout:20000}).catch(()=>{});
  await delay(800);
  await page.evaluate(async ()=>{ await window.__neuronetOpenTool("scheduler",{}); });
  await page.waitForSelector("#schedulerTool",{visible:true,timeout:10000});
  await delay(300);
  await page.evaluate(()=>{ const chooseBtn=document.getElementById('schedulerViewChoose'); if(chooseBtn) chooseBtn.click(); });
  await delay(200);
  await page.evaluate(()=>{ const btn=Array.from(document.querySelectorAll('[data-action="choose-add"]')).find(b=>b.dataset.taskId==='hb'); if(btn) btn.click(); });
  await delay(300);
  await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseContinue'); if(b && !b.disabled) b.click(); });
  await delay(300);
  await page.evaluate(()=>{ const btn=document.getElementById('schedulerViewPlan'); if(btn) btn.click(); });
  await delay(200);
  await page.evaluate(()=>{ const btn=document.querySelector('.scheduler-task-card[data-task-id="hb"] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(200);
  await page.evaluate(()=>document.getElementById("schedulerSuggestTimes")?.click());
  await delay(500);
  const habitNote2 = await page.evaluate(()=>document.getElementById("schedulerSuggestionNote")?.textContent || "");
  ok("bimodal habit note shown", habitNote2.toLowerCase().includes("usual times"));
  const bandButtons = await page.evaluate(()=>Array.from(document.querySelectorAll('[data-suggest-band]')).map(b=>b.dataset.suggestBand));
  ok("bimodal offers two band options", bandButtons.length === 2);

  const hard = errs.filter(m=>!/favicon|ResizeObserver|third-party|Failed to load resource/i.test(m));
  ok("no hard page errors", hard.length === 0);
  if (hard.length) console.log(hard);
} finally {
  await browser.close();
  server.close();
}
if (process.exitCode) process.exit(process.exitCode);
console.log("Scheduler slice 6 e2e: PASS");
