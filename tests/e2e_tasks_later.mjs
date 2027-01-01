// Tasks Later triage + Scheduler Choose folded Later + return notifications.
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const puppeteer = require("puppeteer-core");
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const ROOT = process.cwd();
const MIME = { ".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".ico":"image/x-icon",".woff2":"font/woff2" };
const server = createServer(async (req,res)=>{ try { let p=decodeURIComponent((req.url||"/").split("?")[0]); if(p.endsWith("/")) p+="index.html"; const file=normalize(join(ROOT,p)); if(!file.startsWith(ROOT)){res.writeHead(403);res.end();return;} if(!existsSync(file)){res.writeHead(404);res.end();return;} const data=await readFile(file); res.writeHead(200,{"content-type":MIME[extname(file)]||"application/octet-stream"}); res.end(data);} catch { res.writeHead(500); res.end(); }});
await new Promise((r)=>server.listen(0,"127.0.0.1",r));
const port=server.address().port;
const base=`http://127.0.0.1:${port}/`;
const executablePath=["/usr/bin/google-chrome","/usr/bin/chromium-browser","/usr/bin/chromium","/usr/bin/google-chrome-stable"].find(p=>existsSync(p));
if(!executablePath) { console.error("No Chrome found"); process.exit(1); }
const browser = await puppeteer.launch({ executablePath, headless:true, args:["--no-sandbox","--disable-gpu"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const errs=[]; page.on("pageerror", e=>errs.push(String(e.message||e))); page.on("console", msg=>{ if(msg.type()==='error') errs.push(msg.text()); });
let passed = 0, failed = 0;
function ok(name, cond, extra = "") { if(cond) { passed += 1; console.log("ok  ", name); } else { failed += 1; console.error("FAIL", name, extra); } }
const delay=(ms)=>new Promise(r=>setTimeout(r,ms));
function addDaysKey(key, days) {
  const [y,m,d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const p = (n) => String(n).padStart(2, "0");
  return `${dt.getUTCFullYear()}-${p(dt.getUTCMonth() + 1)}-${p(dt.getUTCDate())}`;
}
async function loadApp() {
  await page.goto(base + "index.html", { waitUntil: "networkidle2" });
  await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
  await delay(800);
}
async function openTool(name) {
  await page.evaluate(async (tool) => { await window.__neuronetOpenTool(tool, {}); }, name);
  await page.waitForSelector(`#${name === "scheduler" ? "schedulerTool" : "tasksTool"}`, { visible: true, timeout: 10000 });
  await delay(300);
}
async function getTask(id) {
  return page.evaluate(async (taskId) => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open("neuronet"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const rows = await new Promise((res, rej) => { const tx = db.transaction("tasks", "readonly"); const r = tx.objectStore("tasks").getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => rej(r.error); });
    db.close();
    return rows.find((t) => t.id === taskId) || null;
  }, id);
}
try {
  await loadApp();
  const todayKey = await page.evaluate(() => { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; });
  const returnDate = addDaysKey(todayKey, -1);
  const laterFar = addDaysKey(todayKey, 20);
  const dueSoon = addDaysKey(todayKey, 3);

  await page.evaluate(async ({ returnDate, laterFar, dueSoon }) => {
    localStorage.clear();
    const db = await new Promise((res, rej) => { const r = indexedDB.open("neuronet"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res, rej) => { const tx = db.transaction(["tasks", "commitments"], "readwrite"); tx.objectStore("tasks").clear(); tx.objectStore("commitments").clear(); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    await new Promise((res, rej) => {
      const tx = db.transaction("tasks", "readwrite");
      const s = tx.objectStore("tasks");
      s.put({ id: "t1", title: "Long project", done: false, dueDate: "", createdAt: 1, updatedAt: 1, estimateMinutes: 30, timeEntries: [], schedulerBlocks: [], plannedDate: "" });
      s.put({ id: "t2", title: "Due soon task", done: false, dueDate: dueSoon, laterUntil: laterFar, laterCount: 2, createdAt: 2, updatedAt: 2, estimateMinutes: 30, timeEntries: [], schedulerBlocks: [], plannedDate: "" });
      s.put({ id: "tReturn", title: "Returned task", done: false, dueDate: "", laterUntil: returnDate, laterCount: 2, createdAt: 3, updatedAt: 3, estimateMinutes: 30, timeEntries: [], schedulerBlocks: [], plannedDate: "" });
      s.put({ id: "tChoose", title: "Choose later task", done: false, dueDate: "", createdAt: 4, updatedAt: 4, estimateMinutes: 30, timeEntries: [], schedulerBlocks: [], plannedDate: "" });
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
    db.close();
  }, { returnDate, laterFar, dueSoon });

  await loadApp();
  await openTool("tasks");

  const initial = await page.evaluate(() => ({
    normal: document.getElementById("tasksList")?.textContent || "",
    later: document.getElementById("tasksLater")?.textContent || "",
    laterHidden: document.getElementById("tasksLater")?.hidden,
    returnMessage: document.getElementById("nnSystemMessages")?.textContent || "",
    notified: localStorage.getItem("neuronet:later-return-notified:v1") || "",
    meta: document.getElementById("tasksMeta")?.textContent || ""
  }));
  ok("returned task is back in normal list", initial.normal.includes("Returned task"));
  ok("return notification names task and deferrals", initial.returnMessage.includes('"Returned task" is back from Later after 2 deferrals.'), initial.returnMessage);
  ok("return notification memory saved", initial.notified.includes("tReturn"), initial.notified);
  ok("folded Later section visible with deferred count", initial.laterHidden === false && initial.later.includes("Due soon task") && initial.meta.includes("in Later"));
  ok("returned task is not in Later section", !initial.later.includes("Returned task"));
  ok("open task stays in normal list before defer", initial.normal.includes("Long project"));

  // Defer through Tasks: 1 week -> 2 weeks -> 1 month
  await page.evaluate(() => { document.querySelector('#tasksList [data-task-id="t1"] [data-action="later-task"]')?.click(); });
  await delay(350);
  let t1 = await getTask("t1");
  ok("first defer is 1 week", t1?.laterUntil === addDaysKey(todayKey, 7) && t1?.laterCount === 1, JSON.stringify(t1));
  let ui = await page.evaluate(() => ({
    normal: document.getElementById("tasksList")?.textContent || "",
    later: document.getElementById("tasksLater")?.textContent || "",
    status: document.getElementById("tasksStatus")?.textContent || ""
  }));
  ok("deferred task leaves normal list and folds into Later", !ui.normal.includes("Long project") && ui.later.includes("Long project"));
  ok("Later row shows back date and deferral count", ui.later.includes("Back") && ui.later.includes("Deferred 1×"));
  ok("defer status confirms 1 week", ui.status.includes("back in 1 week"), ui.status);

  await page.evaluate(() => { document.querySelector('#tasksLaterList [data-task-id="t1"] [data-action="later-again"]')?.click(); });
  await delay(350);
  t1 = await getTask("t1");
  ok("second defer is 2 weeks", t1?.laterUntil === addDaysKey(todayKey, 14) && t1?.laterCount === 2, JSON.stringify(t1));
  ui = await page.evaluate(() => ({ status: document.getElementById("tasksStatus")?.textContent || "", later: document.getElementById("tasksLaterList")?.textContent || "" }));
  ok("defer status confirms 2 weeks", ui.status.includes("back in 2 weeks"), ui.status);
  ok("Later row updates deferral count", ui.later.includes("Deferred 2×"));

  await page.evaluate(() => { document.querySelector('#tasksLaterList [data-task-id="t1"] [data-action="later-again"]')?.click(); });
  await delay(350);
  t1 = await getTask("t1");
  ok("third defer is 1 month", t1?.laterUntil === addDaysKey(todayKey, 30) && t1?.laterCount === 3, JSON.stringify(t1));
  ui = await page.evaluate(() => ({ status: document.getElementById("tasksStatus")?.textContent || "", later: document.getElementById("tasksLaterList")?.textContent || "" }));
  ok("defer status confirms 1 month", ui.status.includes("back in 1 month"), ui.status);
  ok("Later row updates to third deferral", ui.later.includes("Deferred 3×"));

  // Restore
  await page.evaluate(() => { document.querySelector('#tasksLaterList [data-task-id="t1"] [data-action="restore-later"]')?.click(); });
  await delay(350);
  t1 = await getTask("t1");
  ui = await page.evaluate(() => ({
    normal: document.getElementById("tasksList")?.textContent || "",
    later: document.getElementById("tasksLater")?.textContent || "",
    status: document.getElementById("tasksStatus")?.textContent || ""
  }));
  ok("restore clears laterUntil", t1?.laterUntil === "");
  ok("restored task returns to normal list", ui.normal.includes("Long project") && !ui.later.includes("Long project"));
  ok("restore status shown", ui.status.includes("Restored from Later"));
  ok("due-date-capped deferred task remains folded", ui.later.includes("Due soon task"));

  // Reload: no duplicate return notification
  await loadApp();
  await delay(1500);
  await openTool("tasks");
  const afterReload = await page.evaluate(() => ({
    text: document.getElementById("nnSystemMessages")?.textContent || "",
    later: document.getElementById("tasksLater")?.textContent || ""
  }));
  ok("return notification is not repeated after reload", !afterReload.text.includes('"Returned task" is back from Later'), afterReload.text);
  ok("Later survives reload folded", afterReload.later.includes("Long project") === false && afterReload.later.includes("Due soon task"));

  // Scheduler Choose stage folds Later and offers restore / later again
  await openTool("scheduler");
  await page.evaluate(() => document.getElementById("schedulerViewChoose")?.click());
  await delay(300);
  const chooseBefore = await page.evaluate(() => ({
    open: document.getElementById("schedulerChooseOpenList")?.textContent || "",
    laterHidden: document.getElementById("schedulerChooseLater")?.hidden,
    later: document.getElementById("schedulerChooseLaterList")?.textContent || ""
  }));
  ok("Scheduler Choose hides Later tasks from Open", chooseBefore.open.includes("Choose later task") && !chooseBefore.open.includes("Due soon task"));
  ok("Scheduler Choose folds Later section", chooseBefore.laterHidden === false && chooseBefore.later.includes("Due soon task"));

  await page.evaluate(() => { document.querySelector('#schedulerChooseOpenList [data-action="choose-later"][data-task-id="tChoose"]')?.click(); });
  await delay(350);
  const chooseTask = await getTask("tChoose");
  const chooseAfter = await page.evaluate(() => ({
    open: document.getElementById("schedulerChooseOpenList")?.textContent || "",
    later: document.getElementById("schedulerChooseLaterList")?.textContent || "",
    status: document.getElementById("schedulerStatus")?.textContent || ""
  }));
  ok("Scheduler Later defers with 1 week backoff", chooseTask?.laterUntil === addDaysKey(todayKey, 7) && chooseTask?.laterCount === 1, JSON.stringify(chooseTask));
  ok("Scheduler deferred task folds out of Open", !chooseAfter.open.includes("Choose later task") && chooseAfter.later.includes("Choose later task"));
  ok("Scheduler Later row has restore and later again", chooseAfter.later.includes("Restore") && chooseAfter.later.includes("Later again"));
  ok("Scheduler defer announces result", chooseAfter.status.includes("Moved to Later") && chooseAfter.status.includes("1 week"), chooseAfter.status);

  await page.evaluate(() => { document.querySelector('#schedulerChooseLaterList [data-task-id="tChoose"] [data-action="restore-later"]')?.click(); });
  await delay(350);
  const restoredTask = await getTask("tChoose");
  const chooseRestored = await page.evaluate(() => ({
    open: document.getElementById("schedulerChooseOpenList")?.textContent || "",
    later: document.getElementById("schedulerChooseLaterList")?.textContent || "",
    status: document.getElementById("schedulerStatus")?.textContent || ""
  }));
  ok("Scheduler restore clears Later and returns to Open", restoredTask?.laterUntil === "" && chooseRestored.open.includes("Choose later task") && !chooseRestored.later.includes("Choose later task"));
  ok("Scheduler restore announces result", chooseRestored.status.includes("Restored from Later"));

  const hard = errs.filter((m) => !/favicon|ResizeObserver|third-party|Failed to load resource/i.test(m));
  ok("no hard page errors", hard.length === 0, hard.join("\n"));
} finally {
  await browser.close();
  server.close();
}
console.log(`Tasks/Scheduler Later e2e: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
