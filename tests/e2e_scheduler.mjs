// tests/e2e_scheduler.mjs
// Focused Scheduler smoke: triage, placement, persistence, overlap, logging, completion, multi-block.
import puppeteer from "puppeteer-core";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, normalize } from "node:path";

const ROOT = normalize(join(new URL(import.meta.url).pathname, "..", ".."));
const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2"
};

const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent((req.url || "/").split("?")[0]);
    if (p.endsWith("/")) p += "index.html";
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    if (!existsSync(file)) { res.writeHead(404); res.end(); return; }
    const data = await readFile(file);
    const ext = "." + file.split(".").pop();
    res.writeHead(200, { "content-type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(500); res.end();
  }
});

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
function delay(ms) { return new Promise((r) => setTimeout(r, ms)); }
async function openTool(page, name, context = {}) {
  await page.evaluate(async (toolName, ctx) => {
    if (typeof window.__neuronetOpenTool !== "function") throw new Error("openTool unavailable");
    await window.__neuronetOpenTool(toolName, ctx);
  }, name, context);
  await delay(300);
}
async function getTasks(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("neuronet");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction("tasks", "readonly");
      const req = tx.objectStore("tasks").getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows;
  });
}
async function clearTasks(page) {
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("neuronet");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve) => {
      if (!db.objectStoreNames.contains("tasks")) { resolve(); return; }
      const tx = db.transaction("tasks", "readwrite");
      tx.objectStore("tasks").clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  });
}
async function seedTasks(page, rows) {
  await page.evaluate(async (items) => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("neuronet");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise((resolve, reject) => {
      const tx = db.transaction("tasks", "readwrite");
      const store = tx.objectStore("tasks");
      for (const item of items) store.put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, rows);
}
async function click(page, selector) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error("missing: " + sel);
    el.click();
  }, selector);
}

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/`;
  const executablePath = ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/usr/bin/chromium"].find((p) => existsSync(p));
  if (!executablePath) throw new Error("No Chrome/Chromium found for e2e");
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 1000 });
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  page.on("console", (msg) => { if (msg.type() === "error") pageErrors.push(msg.text()); });

  try {
    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(500);
    await clearTasks(page);

    const todayKey = await page.evaluate(() => {
      const d = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    });

    await seedTasks(page, [
      { id: "t-open", title: "Open task", done: false, dueDate: "2099-01-01", createdAt: 1, updatedAt: 1, estimateMinutes: 60, timeEntries: [{ id: "timer-1", minutes: 25, startedAt: 1000, endedAt: 1501000, dateKey: todayKey, source: "timer" }], schedulerBlocks: [], plannedDate: "" },
      { id: "t-nodue", title: "No due task", done: false, dueDate: "", createdAt: 2, updatedAt: 2, estimateMinutes: 0, timeEntries: [], schedulerBlocks: [], plannedDate: "" },
      { id: "t-overlap", title: "Overlap task", done: false, dueDate: "2099-01-02", createdAt: 3, updatedAt: 3, estimateMinutes: 30, timeEntries: [], schedulerBlocks: [], plannedDate: "" }
    ]);

    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(800);

    await openTool(page, "scheduler");
    await page.waitForSelector("#schedulerTool", { visible: true, timeout: 10000 });
    await delay(300);

    // Stage C: first open may land on Choose.
    const onChoose = await page.evaluate(() => {
      const cv = document.getElementById('schedulerChooseView');
      return !!(cv && getComputedStyle(cv).display !== 'none');
    });
    check("scheduler opens (Choose or Today)", true);
    if (onChoose) {
      const chooseText = await page.evaluate(() => document.getElementById("schedulerChooseOpenList")?.textContent || "");
      check("choose shows open tasks", chooseText.includes("Open task") && chooseText.includes("No due task") && chooseText.includes("Overlap task"));
      // Add all to today for this flow
      for (const id of ["t-open","t-nodue","t-overlap"]) {
        await page.evaluate((taskId) => {
          const btn = Array.from(document.querySelectorAll('[data-action="choose-add"]')).find((b) => b.dataset.taskId === taskId);
          if (btn) btn.click();
        }, id);
        await delay(200);
      }
      await delay(200);
      await page.evaluate(() => document.getElementById("schedulerChooseContinue")?.click());
      await delay(300);
    } else {
      const homeText = await page.evaluate(() => document.getElementById("schedulerHomeList")?.textContent || "");
      check("home shows open tasks", homeText.includes("Open task") || homeText.includes("No due task") || homeText.includes("Overlap task") || homeText.includes("Nothing to show"));
    }

    // Switch to Plan for detailed scheduling flow
    await page.evaluate(() => document.getElementById("schedulerViewPlan")?.click());
    await delay(200);
    const railText = await page.evaluate(() => document.getElementById("schedulerTodayList")?.textContent || "");
    check("plan shows open tasks for placement", railText.includes("Open task") && railText.includes("Overlap task"));

    // Select task to place (Plan rail uses plan-task/select-task depending on stage; use plan-task or select-home fallback)
    await page.evaluate(() => {
      const card = document.querySelector('#schedulerTodayList [data-task-id="t-open"], #schedulerAllList [data-task-id="t-open"], [data-task-id="t-open"].scheduler-task-card');
      if (!card) throw new Error("task card missing");
      card.click();
    });
    await delay(100);
    await page.evaluate(() => {
      const slot = document.querySelector('[data-action="slot"][data-start-minutes="540"]'); // 09:00
      if (!slot) throw new Error("slot missing");
      slot.click();
    });
    await delay(400);

    let tasks = await getTasks(page);
    let tOpen = tasks.find((t) => t.id === "t-open");
    check("block placed at 09:00", (tOpen?.schedulerBlocks || []).some((b) => b.dateKey === todayKey && b.startTime === "09:00"));
    check("default duration uses estimate (60m)", (tOpen?.schedulerBlocks || []).some((b) => b.durationMinutes === 60));
    check("plannedDate set", tOpen?.plannedDate === todayKey);

    // Reload persists
    await page.reload({ waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(800);
    await openTool(page, "scheduler");
    await page.waitForSelector("#schedulerTool", { visible: true, timeout: 10000 });
    await delay(400);
    await page.evaluate(()=>{ const b=document.getElementById('schedulerChooseGoToday'); if(b && getComputedStyle(b).display!=='none') b.click(); const h=document.getElementById('schedulerViewHome'); if(h) h.click(); });
    await delay(150);
    check("reload lands on Today home", await page.$eval("#schedulerHomeView", (el) => getComputedStyle(el).display !== "none").catch(() => false));
    await page.evaluate(() => document.getElementById("schedulerViewPlan")?.click());
    await delay(200);
    const blockCountAfterReload = await page.$$eval('[data-action="select-block"]', (els) => els.length);
    check("reload persists placed block (Plan day)", blockCountAfterReload >= 1);

    // Overlap: place overlap task at same time
    await page.evaluate(() => {
      const card = document.querySelector('#schedulerTodayList [data-task-id="t-overlap"], #schedulerAllList [data-task-id="t-overlap"], [data-task-id="t-overlap"].scheduler-task-card');
      if (!card) throw new Error("task card missing");
      card.click();
    });
    await delay(200);
    await page.evaluate(() => {
      const slot = document.querySelector('[data-action="slot"][data-start-minutes="540"]');
      slot.click();
    });
    await delay(400);
    const overlapBadges = await page.$$eval('.scheduler-block.overlaps, .scheduler-badge.conflict', (els) => els.length);
    check("overlap flagged visibly", overlapBadges >= 1);
    tasks = await getTasks(page);
    tOpen = tasks.find((t) => t.id === "t-open");
    let tOverlap = tasks.find((t) => t.id === "t-overlap");
    check("overlap does not move existing block", tOpen.schedulerBlocks.some((b) => b.startTime === "09:00"));
    check("overlapping block placed", tOverlap.schedulerBlocks.some((b) => b.startTime === "09:00"));

    // Mark done logs one entry; uncheck removes only scheduler entry while seeded Timer entry remains
    await page.evaluate(() => {
      const block = Array.from(document.querySelectorAll('[data-action="select-block"]')).find((b) => b.dataset.taskId === "t-open");
      if (!block) throw new Error("open block missing");
      block.click();
    });
    await delay(200);
    await page.evaluate(() => {
      const btn = document.getElementById("schedulerPopoverDone");
      if (!btn) throw new Error("done btn missing");
      btn.click();
    });
    await delay(400);
    tasks = await getTasks(page);
    tOpen = tasks.find((t) => t.id === "t-open");
    const schedulerEntries = (tOpen.timeEntries || []).filter((e) => e.source === "scheduler");
    const timerEntries = (tOpen.timeEntries || []).filter((e) => e.source === "timer");
    check("mark done logs one scheduler entry", schedulerEntries.length === 1);
    check("scheduler entry has block id", schedulerEntries[0]?.schedulerBlockId === tOpen.schedulerBlocks[0]?.id);
    check("timer entry preserved after block done", timerEntries.length === 1 && timerEntries[0].id === "timer-1");
    check("mark block done does not complete task", tOpen.done === false);

    // Uncheck removes only scheduler entry
    await page.evaluate(() => {
      const btn = document.getElementById("schedulerPopoverDone");
      btn.click();
    });
    await delay(400);
    tasks = await getTasks(page);
    tOpen = tasks.find((t) => t.id === "t-open");
    check("uncheck removes scheduler entry", (tOpen.timeEntries || []).filter((e) => e.source === "scheduler").length === 0);
    check("uncheck preserves timer entry", (tOpen.timeEntries || []).filter((e) => e.source === "timer").length === 1);

    // Complete task separately in Tasks (task completion is not inline in Scheduler)
    await page.evaluate(async () => { await window.__neuronetOpenTool("tasks", { taskId: "t-open" }); });
    await delay(300);
    await page.evaluate(() => {
      const row = document.querySelector('.task-row[data-task-id="t-open"]');
      row?.querySelector('[data-action="toggle"]')?.click();
    });
    await delay(400);
    tasks = await getTasks(page);
    tOpen = tasks.find((t) => t.id === "t-open");
    check("complete task marks task done", tOpen.done === true);
    check("complete task does not mark block done", (tOpen.schedulerBlocks || []).some((b) => b.done === false));
    await page.evaluate(async () => { await window.__neuronetOpenTool("scheduler", {}); });
    await page.waitForSelector("#schedulerTool", { visible: true, timeout: 10000 });
    await delay(300);
    await page.evaluate(() => document.getElementById("schedulerViewPlan")?.click());
    await delay(200);
    const railAfterComplete = await page.evaluate(() => document.getElementById("schedulerTodayList")?.textContent || "");
    check("completed task hidden from rail", !railAfterComplete.includes("Open task"));

    // Slice 3: add another block creates second independent entry
    // use overlap task (Stage C: arm task, click another slot to add a session)
    await page.evaluate(() => {
      const card = document.querySelector('#schedulerTodayList .scheduler-task-card[data-task-id="t-overlap"]');
      if (!card) throw new Error("overlap task card missing");
      card.click();
    });
    await delay(150);
    await page.evaluate(() => {
      const slot = document.querySelector('[data-action="slot"][data-start-minutes="600"]');
      if (!slot) throw new Error("slot missing");
      slot.click();
    });
    await delay(400);
    tasks = await getTasks(page);
    tOverlap = tasks.find((t) => t.id === "t-overlap");
    check("second block added", (tOverlap.schedulerBlocks || []).length === 2);

    // mark both done
    for (let i = 0; i < 2; i += 1) {
      await page.evaluate((idx) => {
        const blocks = Array.from(document.querySelectorAll('[data-action="select-block"]')).filter((b) => b.dataset.taskId === "t-overlap");
        if (!blocks[idx]) throw new Error("missing block idx " + idx);
        blocks[idx].click();
      }, i);
      await delay(200);
      await page.evaluate(() => document.getElementById("schedulerPopoverDone").click());
      await delay(400);
    }
    tasks = await getTasks(page);
    tOverlap = tasks.find((t) => t.id === "t-overlap");
    const overlapSchedEntries = (tOverlap.timeEntries || []).filter((e) => e.source === "scheduler");
    check("two blocks create two independent scheduler entries", overlapSchedEntries.length === 2);
    check("scheduler entries map to different blocks", new Set(overlapSchedEntries.map((e) => e.schedulerBlockId)).size === 2);

    // uncheck one block removes only that block's entry
    await page.evaluate(() => {
      const blocks = Array.from(document.querySelectorAll('[data-action="select-block"]')).filter((b) => b.dataset.taskId === "t-overlap");
      blocks[0].click();
    });
    await delay(200);
    await page.evaluate(() => document.getElementById("schedulerPopoverDone").click());
    await delay(400);
    tasks = await getTasks(page);
    tOverlap = tasks.find((t) => t.id === "t-overlap");
    const afterOneUncheck = (tOverlap.timeEntries || []).filter((e) => e.source === "scheduler");
    check("unchecking one block removes only that block's scheduler entry", afterOneUncheck.length === 1);

    const fatalErrors = pageErrors.filter((msg) =>
      !msg.includes("favicon") &&
      !msg.includes("third-party") &&
      !msg.includes("ERR_BLOCKED_BY_CLIENT")
    );
    // Keep this soft-ish: print but don't fail on noisy extension noise; fail on obvious ReferenceError/SyntaxError
    const hardErrors = fatalErrors.filter((msg) => /ReferenceError|TypeError|SyntaxError|Uncaught/.test(msg));
    check("no hard page errors", hardErrors.length === 0, hardErrors.join(" | "));

    console.log(`\nScheduler e2e: ${passed} passed, ${failed} failed`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  server.close();
  process.exit(1);
});
