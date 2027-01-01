// Timer dock cleanup + linked-task accountability in the Timer tool.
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
async function loadApp() {
  await page.goto(base + "index.html", { waitUntil: "networkidle2" });
  await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
  await delay(800);
}
async function openTool(name) {
  await page.evaluate(async (tool) => { await window.__neuronetOpenTool(tool, {}); }, name);
  const selector = name === "timer" ? "#timerTool" : (name === "tasks" ? "#tasksTool" : "#schedulerTool");
  await page.waitForSelector(selector, { visible: true, timeout: 10000 });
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
  await page.evaluate(async () => {
    localStorage.clear();
    const db = await new Promise((res, rej) => { const r = indexedDB.open("neuronet"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res, rej) => { const tx = db.transaction(["tasks", "commitments"], "readwrite"); tx.objectStore("tasks").clear(); tx.objectStore("commitments").clear(); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
    await new Promise((res, rej) => {
      const tx = db.transaction("tasks", "readwrite");
      tx.objectStore("tasks").put({
        id: "tFocus", title: "Read chapter 4", done: false, dueDate: "", createdAt: 1, updatedAt: 1,
        estimateMinutes: 30, timeEntries: [], schedulerBlocks: [], plannedDate: "",
        progress: { done: 3, total: 5, unit: "pages" }
      });
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
    db.close();
  });

  await loadApp();
  await openTool("tasks");
  await page.evaluate(() => { document.querySelector('#tasksList [data-task-id="tFocus"] [data-action="start-timer-task"]')?.click(); });
  await page.waitForSelector("#timerTool", { visible: true, timeout: 10000 });
  await delay(500);

  // Timer tool: linked task accountability panel
  let panel = await page.evaluate(() => ({
    linked: !document.getElementById("timerLinked")?.hidden,
    taskHidden: document.getElementById("timerLinkedTask")?.hidden,
    title: document.getElementById("timerLinkedTitle")?.textContent || "",
    progress: document.getElementById("timerLinkedTaskProgress")?.textContent || "",
    plusHidden: document.getElementById("timerLinkedPlus")?.hidden,
    minusHidden: document.getElementById("timerLinkedMinus")?.hidden,
    doneText: document.getElementById("timerLinkedDone")?.textContent || ""
  }));
  ok("Timer tool shows linked task and accountability panel", panel.linked && panel.title.includes("Read chapter 4"));
  ok("Timer panel shows progress summary", panel.taskHidden === false && panel.progress === "3 / 5 pages", JSON.stringify(panel));
  ok("Timer panel exposes -1/+1 and Mark done", !panel.plusHidden && !panel.minusHidden && panel.doneText === "Mark done");

  await page.evaluate(() => document.getElementById("timerLinkedPlus")?.click());
  await delay(350);
  let task = await getTask("tFocus");
  ok("Timer +1 updates task progress", task?.progress?.done === 4 && task?.done === false, JSON.stringify(task));

  await page.evaluate(() => document.getElementById("timerLinkedPlus")?.click());
  await delay(350);
  task = await getTask("tFocus");
  panel = await page.evaluate(() => ({
    progress: document.getElementById("timerLinkedTaskProgress")?.textContent || "",
    doneText: document.getElementById("timerLinkedDone")?.textContent || "",
    plusDisabled: document.getElementById("timerLinkedPlus")?.disabled,
    minusDisabled: document.getElementById("timerLinkedMinus")?.disabled
  }));
  ok("Timer +1 at target auto-completes task", task?.progress?.done === 5 && task?.done === true && Number.isFinite(task?.completedAt), JSON.stringify(task));
  ok("Timer panel reflects completion and bounds", panel.progress === "5 / 5 pages" && panel.doneText === "Reopen" && panel.plusDisabled === true && panel.minusDisabled === true, JSON.stringify(panel));

  await page.evaluate(() => document.getElementById("timerLinkedDone")?.click());
  await delay(350);
  task = await getTask("tFocus");
  panel = await page.evaluate(() => ({
    doneText: document.getElementById("timerLinkedDone")?.textContent || "",
    progress: document.getElementById("timerLinkedTaskProgress")?.textContent || ""
  }));
  ok("Timer Reopen reopens task without losing progress", task?.done === false && task?.completedAt === null && task?.progress?.done === 5);
  ok("Timer panel switches back to Mark done", panel.doneText === "Mark done" && panel.progress === "5 / 5 pages");

  // -1 clamps at zero and bounds disable
  await page.evaluate(() => document.getElementById("timerLinkedMinus")?.click());
  await delay(300);
  ok("Timer -1 reduces progress", (await getTask("tFocus"))?.progress?.done === 4);
  await page.evaluate(() => document.getElementById("timerLinkedDone")?.click());
  await delay(300);
  ok("Timer Mark done completes task", (await getTask("tFocus"))?.done === true);

  // Real ticking surface: start countdown and verify clock/status advance
  await page.evaluate(() => document.getElementById("timerPrimary")?.click());
  await delay(1250);
  const ticking = await page.evaluate(() => ({
    status: window.__neuronetTimerStore?.getState?.().status || "",
    clock: document.getElementById("timerClock")?.textContent || "",
    running: document.getElementById("timerTool")?.classList.contains("is-running")
  }));
  ok("Timer starts and surfaces running accountability state", ticking.running === true && ticking.status === "running", JSON.stringify(ticking));
  ok("Timer clock ticks down", /24:5[0-9]/.test(ticking.clock), ticking.clock);
  ok("Linked task panel remains visible while timer runs", await page.evaluate(() => document.getElementById("timerLinkedTask")?.hidden === false));

  // Switch away while timer runs: dock survives and linked context stays visible.
  await openTool("scheduler");
  await page.waitForSelector("#timerDock", { visible: true, timeout: 5000 });
  let dock = await page.evaluate(() => {
    const dockEl = document.getElementById("timerDock");
    const wrap = getComputedStyle(dockEl).flexWrap;
    const direct = Array.from(dockEl.children).filter((el) => !el.hidden && getComputedStyle(el).display !== "none" && getComputedStyle(el).position !== "absolute" && !el.id.includes("Menu"));
    const centers = direct.map((el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; });
    const spread = centers.length ? Math.max(...centers) - Math.min(...centers) : 0;
    const oldSize = dockEl.querySelector("#timerDockSize");
    const oldChips = dockEl.querySelector("#timerDockChips");
    const chipRow = dockEl.querySelector(".timer-dock-chips");
    return {
      hidden: dockEl.hidden,
      wrap,
      height: dockEl.getBoundingClientRect().height,
      width: dockEl.getBoundingClientRect().width,
      spread,
      oldSize: !!oldSize,
      oldChips: !!oldChips,
      chipRow: !!chipRow,
      linkedVisible: !document.getElementById("timerDockLinked")?.hidden
    };
  });
  ok("Timer dock stays visible after switching tools while linked/running", dock.hidden === false);
  ok("Timer dock has single-row bar without size button or chip row", dock.wrap === "nowrap" && !dock.oldSize && !dock.oldChips && !dock.chipRow && dock.spread <= 8 && dock.width >= dock.height, JSON.stringify(dock));

  // Stop timer then verify linked task keeps idle dock available.
  await page.evaluate(async () => {
    const store = window.__neuronetTimerStore;
    if (store) { store.reset(); store.linkTask({ kind: "task", id: "tFocus", title: "Read chapter 4" }); }
  });
  await delay(250);
  dock = await page.evaluate(() => ({
    hidden: document.getElementById("timerDock")?.hidden,
    status: window.__neuronetTimerStore?.getState?.().status,
    linked: !!window.__neuronetTimerStore?.getState?.().linkedTask
  }));
  ok("Linked task keeps idle timer dock available", dock.hidden === false && dock.status === "idle" && dock.linked === true, JSON.stringify(dock));

  // Options menu owns size controls and quick lengths; large stays one row.
  await page.evaluate(() => document.getElementById("timerDockMore")?.click());
  await delay(150);
  const menu = await page.evaluate(() => ({
    open: !document.getElementById("timerDockMenu")?.hidden,
    sizes: Array.from(document.querySelectorAll("#timerDockMenu [data-size]")).map((b) => b.dataset.size),
    quick: Array.from(document.querySelectorAll("#timerDockChipsInline [data-minutes]")).map((b) => b.dataset.minutes)
  }));
  ok("Options menu holds size and quick length controls", menu.open && menu.sizes.join(",") === "compact,standard,large" && menu.quick.join(",") === "5,10,15,25,50", JSON.stringify(menu));
  await page.evaluate(() => document.querySelector('#timerDockMenu [data-size="large"]')?.click());
  await delay(150);
  dock = await page.evaluate(() => {
    const dockEl = document.getElementById("timerDock");
    const direct = Array.from(dockEl.children).filter((el) => !el.hidden && getComputedStyle(el).display !== "none" && getComputedStyle(el).position !== "absolute" && !el.id.includes("Menu"));
    const centers = direct.map((el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; });
    const rect = dockEl.getBoundingClientRect();
    return {
      large: dockEl.classList.contains("size-large"),
      wrap: getComputedStyle(dockEl).flexWrap,
      height: rect.height,
      width: rect.width,
      spread: centers.length ? Math.max(...centers) - Math.min(...centers) : 0,
      chipRow: !!dockEl.querySelector(".timer-dock-chips")
    };
  });
  ok("Large size stays compact single-row without chips row", dock.large && dock.wrap === "nowrap" && !dock.chipRow && dock.width >= dock.height && dock.height <= 120 && dock.spread <= 8, JSON.stringify(dock));

  const hard = errs.filter((m) => !/favicon|ResizeObserver|third-party|Failed to load resource/i.test(m));
  ok("no hard page errors", hard.length === 0, hard.join("\n"));
} finally {
  await browser.close();
  server.close();
}
console.log(`Timer focus feedback e2e: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
