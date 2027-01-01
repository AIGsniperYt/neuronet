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
    await new Promise((resolve, reject) => { const tx = db.transaction(["tasks"], "readwrite"); const ts=tx.objectStore("tasks");
      ts.put({ id:"t1", title:"A very very very very very very very very very very long task title that should clamp", done:false, dueDate:"", createdAt:1, updatedAt:1, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:todayKey, primary:false, schedulerIntent:{ defaultSessionMinutes:30, breakMinutes:0 } });
      ts.put({ id:"t2", title:"Second task", done:false, dueDate:"", createdAt:2, updatedAt:2, estimateMinutes:30, timeEntries:[], schedulerBlocks:[], plannedDate:todayKey, primary:false, schedulerIntent:{} });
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

  // Stage C: land on Today (day initialized by plannedDate). Go to Plan for card assertions.
  await page.evaluate(()=>{ const btn=document.getElementById('schedulerViewPlan'); if(btn) btn.click(); });
  await delay(300);

  // 5. no legacy objective labels
  const bodyText = await page.evaluate(()=>document.body.innerText || "");
  ok("no FALLBACK pill visible", !bodyText.toUpperCase().includes("FALLBACK"));
  ok("no Uncategorised visible", !bodyText.toUpperCase().includes("UNCATEGORISED"));

  // 1. selected card state
  await page.evaluate(()=>{ const btn=document.querySelector('.scheduler-task-card[data-task-id="t1"] [data-action="plan-sessions"]'); if(btn) btn.click(); });
  await delay(200);
  const selectedState = await page.evaluate(()=>{
    const sel = document.querySelector('.scheduler-task-card.is-selected[data-task-id="t1"]');
    const unselected = document.querySelector('.scheduler-task-card[data-task-id="t2"]');
    return {
      hasSelected: !!sel,
      aria: sel?.getAttribute('aria-current') || null,
      unselectedAria: unselected?.getAttribute('aria-current') || null
    };
  });
  ok("selected card has is-selected", selectedState.hasSelected);
  ok("selected card has aria-current true", selectedState.aria === "true");
  ok("unselected card has no aria-current", !selectedState.unselectedAria);

  // 2. long title clamped and has title attribute
  const titleInfo = await page.evaluate(()=>{
    const el = document.querySelector('.scheduler-task-card[data-task-id="t1"] .scheduler-task-title');
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { title: el.getAttribute('title') || '', webkitLineClamp: cs.webkitLineClamp || cs.getPropertyValue('-webkit-line-clamp') || '', overflow: cs.overflow };
  });
  ok("long title has full title attribute", (titleInfo?.title || '').includes('should clamp'));
  ok("long title is clamped", titleInfo?.webkitLineClamp === '2');
  ok("long title overflow hidden", titleInfo?.overflow === 'hidden');

  // 3. Undo log hidden when no log, visible after Log session, undo still works
  const undoHiddenBefore = await page.evaluate(()=>{ const b=document.getElementById('schedulerUndoLogSession'); return !b || getComputedStyle(b).display === 'none'; });
  ok("Undo log hidden with no log entries", undoHiddenBefore);
  await page.evaluate(()=>document.getElementById('schedulerLogSession')?.click());
  await delay(400);
  const undoVisibleAfter = await page.evaluate(()=>{ const b=document.getElementById('schedulerUndoLogSession'); return !!b && getComputedStyle(b).display !== 'none'; });
  ok("Undo log visible after Log session", undoVisibleAfter);
  await page.evaluate(()=>document.getElementById('schedulerUndoLogSession')?.click());
  await delay(400);
  const undoHiddenAgain = await page.evaluate(()=>{ const b=document.getElementById('schedulerUndoLogSession'); return !b || getComputedStyle(b).display === 'none'; });
  ok("Undo log hides again after undo", undoHiddenAgain);

  // 8. Schedule indicator present; no "Placed today" label
  const scheduleLabel = await page.evaluate(()=>{
    const card = Array.from(document.querySelectorAll('.scheduler-task-card')).find(el => (el.textContent||'').includes('Second task'));
    return card ? card.textContent : '';
  });
  // Stage C: progress/placement is shown as session progress; "Placed today" must not appear.
  ok("card does not show Placed today", !scheduleLabel.includes('Placed today'));
  ok("no hard page errors", errs.filter(e=>!/favicon|ResizeObserver|third-party/i.test(e)).length === 0, errs);
} finally {
  await browser.close();
  server.close();
}
