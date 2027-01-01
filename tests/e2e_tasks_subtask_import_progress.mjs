// tests/e2e_tasks_subtask_import_progress.mjs
// Focused e2e for Tasks: bulk subtask import + repeated progress target.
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
async function pasteIntoSubtaskInput(page, text) {
  return page.evaluate((value) => {
    const input = document.getElementById("tasksQuickSubtaskInput");
    if (!input) throw new Error("subtask input missing");
    const dt = new DataTransfer();
    dt.setData("text/plain", value);
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    input.dispatchEvent(ev);
    return { defaultPrevented: ev.defaultPrevented, inputValue: input.value };
  }, text);
}
async function click(page, selector) {
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error("missing: " + sel);
    el.click();
  }, selector);
}
async function typeInto(page, selector, value) {
  await page.evaluate((sel, val) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error("missing: " + sel);
    el.focus();
    el.value = val;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }, selector, value);
}
async function confirmDialog(page, okTextIncludes = "") {
  await page.waitForSelector("#nnDialogRoot", { visible: true, timeout: 5000 });
  await page.evaluate((needle) => {
    const root = document.getElementById("nnDialogRoot");
    const buttons = Array.from(root?.querySelectorAll("button") || []);
    const target = buttons.find((btn) => {
      const text = (btn.textContent || "").trim();
      if (needle && text.includes(needle)) return true;
      return false;
    }) || buttons[buttons.length - 1];
    if (!target) throw new Error("no dialog button");
    target.click();
  }, okTextIncludes);
  await delay(200);
}
async function cancelDialog(page) {
  await page.waitForSelector("#nnDialogRoot", { visible: true, timeout: 5000 });
  await page.evaluate(() => {
    const root = document.getElementById("nnDialogRoot");
    const buttons = Array.from(root?.querySelectorAll("button") || []);
    const target = buttons.find((btn) => (btn.textContent || "").trim().toLowerCase() === "cancel") || buttons[0];
    if (!target) throw new Error("no dialog cancel button");
    target.click();
  });
  await delay(200);
}

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/`;
  const executablePath = ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/usr/bin/chromium"].find((p) => existsSync(p));
  if (!executablePath) throw new Error("No Chrome/Chromium found for e2e");
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  page.on("console", (msg) => { if (msg.type() === "error") pageErrors.push(msg.text()); });

  try {
    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(500);
    await clearTasks(page);
    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(800);

    await openTool(page, "tasks");
    await page.waitForSelector("#tasksQuickAdd", { visible: true, timeout: 10000 });

    // Single-line paste/typing path unchanged
    await typeInto(page, "#tasksQuickTitle", "Single line task");
    await page.click("#tasksQuickMoreToggle");
    await delay(100);
    const singlePaste = await pasteIntoSubtaskInput(page, "just one line");
    check("single-line paste not intercepted", singlePaste.defaultPrevented === false);
    // synthetic ClipboardEvent doesn't insert text; simulate the normal typed value
    await typeInto(page, "#tasksQuickSubtaskInput", "just one line");
    await click(page, "#tasksQuickSubtaskAdd");
    await delay(100);
    const singleSubtaskCount = await page.$$eval("#tasksQuickSubtasksList .tasks-subtask-row", (rows) => rows.length);
    check("single-line add still works", singleSubtaskCount === 1);

    // Bulk checklist paste -> cancel adds nothing
    const beforeCancelCount = singleSubtaskCount;
    await typeInto(page, "#tasksQuickSubtaskInput", "keep me");
    await pasteIntoSubtaskInput(page, "[ ] A1\n[ ] A2");
    await delay(100);
    const panelVisible = await page.$eval("#tasksQuickSubtaskImportPanel", (el) => !el.hidden && el.textContent.includes("Checklist detected: 2 items, 0 done."));
    check("paste shows checklist panel summary", panelVisible);
    await click(page, '[data-import-action="cancel"]');
    await delay(100);
    const afterCancelCount = await page.$$eval("#tasksQuickSubtasksList .tasks-subtask-row", (rows) => rows.length);
    const inputAfterCancel = await page.$eval("#tasksQuickSubtaskInput", (el) => el.value);
    check("cancel adds nothing", afterCancelCount === beforeCancelCount);
    check("cancel keeps input untouched", inputAfterCancel === "keep me");

    // Replace input then paste 19-item checklist and split
    await page.evaluate(() => { const el = document.getElementById("tasksQuickSubtaskInput"); el.value = ""; el.focus(); });
    const ownerText = ["A1C9 Q14","A1C9 Q15","A1C9 Q16","A1C9 Q17","A1C9 Q18","A1C9 Q19","A1C9 Q20","A1C6 Q4","A1C6 Q5","A1C6 Q6","A1C6 Q7","A1C6 Q8","A1C6 Q9","A1C6 Q10","A1C6 Q11","A1C5 Q7","A1C5 Q8","A1C5 Q9","A1C5 Q10"].map((x) => `[ ] ${x}`).join("\n");
    const bulkPaste = await pasteIntoSubtaskInput(page, ownerText);
    check("bulk paste intercepted", bulkPaste.defaultPrevented === true);
    await delay(100);
    const splitLabel = await page.$eval('[data-import-action="split-all"]', (el) => el.textContent);
    check("split button label has 19", splitLabel === "Split into 19 subtasks");
    await click(page, '[data-import-action="split-all"]');
    await delay(100);
    const splitCount = await page.$$eval("#tasksQuickSubtasksList .tasks-subtask-row", (rows) => rows.length);
    check("split created 19+1 subtasks", splitCount === 20);

    // Save and verify persistence
    await click(page, "#tasksQuickSubmitBtn");
    await delay(400);
    const tasksAfterSplit = await getTasks(page);
    const splitTask = tasksAfterSplit.find((t) => t.title === "Single line task");
    check("split task saved", !!splitTask);
    check("split task has 20 subtasks", splitTask?.subtasks?.length === 20);
    check("split task preserves order/first", splitTask?.subtasks?.[1]?.title === "A1C9 Q14");
    check("split task preserves last", splitTask?.subtasks?.[19]?.title === "A1C5 Q10");
    check("split task subtasks all open", splitTask?.subtasks?.slice(1).every((s) => s.done === false));

    // Reload and verify persistence
    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(800);
    await openTool(page, "tasks");
    await page.waitForSelector("#tasksQuickAdd", { visible: true, timeout: 10000 });
    const tasksReloaded = await getTasks(page);
    const reloadedSplit = tasksReloaded.find((t) => t.title === "Single line task");
    check("split subtasks persisted after reload", reloadedSplit?.subtasks?.length === 20);
    // Block import multiline -> render/edit -> save/reload
    await typeInto(page, "#tasksQuickTitle", "Block task");
    await page.click("#tasksQuickMoreToggle");
    await delay(100);
    const blockText = "[ ] keep this\n- [x] keep prefix too\nplain line";
    await pasteIntoSubtaskInput(page, blockText);
    await delay(100);
    const keepLabel = await page.$eval('[data-import-action="keep-block"]', (el) => el.textContent);
    check("plain multiline recommends keep block", keepLabel === "Keep as one block");
    await click(page, '[data-import-action="keep-block"]');
    await delay(100);
    const blockCount = await page.$$eval("#tasksQuickSubtasksList .tasks-subtask-row", (rows) => rows.length);
    check("keep block added one subtask", blockCount === 1);
    const blockTextarea = await page.$("textarea[data-quick-subtask-title]");
    check("multiline subtask renders as textarea", !!blockTextarea);
    const blockValue = await page.$eval("textarea[data-quick-subtask-title]", (el) => el.value);
    check("block keeps original text/prefixes/newlines", blockValue === blockText);

    // edit multiline
    await page.evaluate(() => {
      const ta = document.querySelector("textarea[data-quick-subtask-title]");
      ta.focus();
      ta.value = "[ ] keep this\n- [x] keep prefix too\nplain line\nedited line";
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await delay(100);
    await click(page, "#tasksQuickSubmitBtn");
    await delay(400);
    const tasksAfterBlock = await getTasks(page);
    const blockTask = tasksAfterBlock.find((t) => t.title === "Block task");
    check("block task saved", !!blockTask);
    check("block task keeps edited multiline", blockTask?.subtasks?.[0]?.title === "[ ] keep this\n- [x] keep prefix too\nplain line\nedited line");

    // General list paste: delimiters + marker stripping + preview
    await typeInto(page, "#tasksQuickTitle", "List task");
    await page.click("#tasksQuickMoreToggle");
    await delay(100);
    const listPaste = await pasteIntoSubtaskInput(page, "1. milk, 2. eggs; 3. bread");
    check("list paste intercepted", listPaste.defaultPrevented === true);
    await delay(100);
    const listSummary = await page.$eval("#tasksQuickSubtaskImportPanel", (el) => !el.hidden && el.textContent.includes("List detected: 3 items."));
    check("list panel summary", listSummary);
    const listPreview = await page.$eval("#tasksQuickSubtaskImportPreview", (el) => !el.hidden && el.textContent === "milk · eggs · bread");
    check("list panel preview", listPreview);
    await click(page, '[data-import-action="split-all"]');
    await delay(100);
    const listTitles = await page.$$eval("#tasksQuickSubtasksList [data-quick-subtask-title]", (els) => els.map((el) => el.value));
    check("list split strips delimiters and markers", JSON.stringify(listTitles) === JSON.stringify(["milk", "eggs", "bread"]));
    await click(page, "#tasksQuickSubmitBtn");
    await delay(400);
    const tasksAfterList = await getTasks(page);
    const listTask = tasksAfterList.find((t) => t.title === "List task");
    check("list task saved with three subtasks", listTask?.subtasks?.length === 3 && listTask.subtasks[2]?.title === "bread");

    // Mode switch confirmation/clearing and progress hidden for recurring
    await typeInto(page, "#tasksQuickTitle", "Progress task");
    await page.click("#tasksQuickMoreToggle");
    await delay(100);
    // add a checklist item so switching asks confirm
    await typeInto(page, "#tasksQuickSubtaskInput", "temp subtask");
    await click(page, "#tasksQuickSubtaskAdd");
    await delay(100);
    const hasChecklistItem = await page.$$eval("#tasksQuickSubtasksList .tasks-subtask-row", (r) => r.length === 1);
    check("checklist item added before mode switch", hasChecklistItem);

    // switch to progress -> confirm dialog
    await click(page, '[data-subtask-mode="progress"]');
    await delay(200);
    await confirmDialog(page, "Switch");
    await delay(200);
    const checklistHidden = await page.$eval("#tasksQuickChecklistMode", (el) => el.hidden === true);
    const progressVisible = await page.$eval("#tasksQuickProgressMode", (el) => el.hidden === false);
    check("progress mode shown after confirm", checklistHidden && progressVisible);
    const clearedSubtasks = await page.$$eval("#tasksQuickSubtasksList .tasks-subtask-row", (r) => r.length);
    check("checklist cleared after switch to progress", clearedSubtasks === 0);

    // progress hidden for recurring
    await click(page, '[data-repeat="daily"]');
    await delay(100);
    const subtasksHiddenForRecurring = await page.$eval("#tasksQuickSubtasksBlock", (el) => el.hidden === true);
    check("progress/subtasks block hidden for recurring", subtasksHiddenForRecurring);
    await click(page, '[data-repeat="none"]');
    await delay(100);
    const subtasksBack = await page.$eval("#tasksQuickSubtasksBlock", (el) => el.hidden === false);
    check("progress block returns for one-off", subtasksBack);

    // Create repeated progress task
    await typeInto(page, "#tasksQuickTitle", "Read book");
    // ensure progress mode active
    const progressModeActive = await page.$eval('[data-subtask-mode="progress"]', (el) => el.classList.contains("active"));
    if (!progressModeActive) {
      await click(page, '[data-subtask-mode="progress"]');
      await delay(200);
      // may need confirm if checklist has data now
      const dialogVisible = await page.$eval("#nnDialogRoot", (el) => getComputedStyle(el).display !== "none").catch(() => false);
      if (dialogVisible) await confirmDialog(page, "Switch");
    }
    await typeInto(page, "#tasksQuickProgressUnit", "pages");
    await typeInto(page, "#tasksQuickProgressTotal", "300");
    await click(page, "#tasksQuickSubmitBtn");
    await delay(400);

    const tasksAfterProgress = await getTasks(page);
    const progressTask = tasksAfterProgress.find((t) => t.title === "Read book");
    check("progress task saved", !!progressTask);
    check("progress task has progress", JSON.stringify(progressTask?.progress) === JSON.stringify({ unit: "pages", total: 300, done: 0 }));
    check("progress task has no subtasks", Array.isArray(progressTask?.subtasks) && progressTask.subtasks.length === 0);
    // Reload to see rendered task row arc
    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(800);
    await openTool(page, "tasks");
    await page.waitForSelector("#tasksQuickAdd", { visible: true, timeout: 10000 });

    const arcInfo = await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".task-row")).find((r) => r.textContent.includes("Read book"));
      if (!row) return null;
      const btn = row.querySelector('[data-action="log-progress"]');
      const ring = row.querySelector('[role="progressbar"]');
      const text = row.querySelector('.task-progress-text')?.textContent?.trim();
      const label = btn?.getAttribute('aria-label') || '';
      return {
        hasButton: !!btn,
        label,
        hasRing: !!ring,
        ariaMin: ring?.getAttribute('aria-valuemin'),
        ariaMax: ring?.getAttribute('aria-valuemax'),
        ariaNow: ring?.getAttribute('aria-valuenow'),
        ariaText: ring?.getAttribute('aria-valuetext') || '',
        text,
      };
    });
    check("arc/control exists", !!arcInfo?.hasButton && !!arcInfo?.hasRing);
    check("arc aria min/max/now", arcInfo?.ariaMin === "0" && arcInfo?.ariaMax === "300" && arcInfo?.ariaNow === "0");
    check("arc text shows 0 / 300 pages", arcInfo?.text === "0 / 300 pages");
    check("arc aria label includes task and percent", /Read book/.test(arcInfo?.label || "") && /0%/.test(arcInfo?.label || ""));

    // Add 120 pages
    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".task-row")).find((r) => r.textContent.includes("Read book"));
      row.querySelector('[data-action="log-progress"]').click();
    });
    await delay(200);
    const dialogOpen = await page.$eval("#tasksProgressDialog", (el) => getComputedStyle(el).display !== "none");
    check("check-in dialog opens", dialogOpen);
    await typeInto(page, "#tasksProgressDialogInput", "120");
    await click(page, "#tasksProgressDialogConfirm");
    await delay(400);

    let tasksAfterAdd = await getTasks(page);
    let readBook = tasksAfterAdd.find((t) => t.title === "Read book");
    check("add check-in updated done", readBook?.progress?.done === 120);
    check("add check-in kept total", readBook?.progress?.total === 300);
    check("add check-in not completed", readBook?.done === false);

    // Set to 300 (complete)
    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".task-row")).find((r) => r.textContent.includes("Read book"));
      row.querySelector('[data-action="log-progress"]').click();
    });
    await delay(200);
    await click(page, '[data-progress-mode="set"]');
    await delay(100);
    await typeInto(page, "#tasksProgressDialogInput", "300");
    await click(page, "#tasksProgressDialogConfirm");
    await delay(400);

    tasksAfterAdd = await getTasks(page);
    readBook = tasksAfterAdd.find((t) => t.title === "Read book");
    check("set to 300 completes task", readBook?.done === true && readBook?.progress?.done === 300);
    check("completedAt set", !!readBook?.completedAt);

    // Reopen (manual toggle) keeps progress at 100%
    await click(page, '[data-filter="all"]');
    await delay(200);
    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".task-row")).find((r) => r.textContent.includes("Read book"));
      if (!row) throw new Error("Read book row not found");
      row.querySelector('[data-action="toggle"]').click();
    });
    await delay(400);
    tasksAfterAdd = await getTasks(page);
    readBook = tasksAfterAdd.find((t) => t.title === "Read book");
    check("reopen keeps progress at 100%", readBook?.done === false && readBook?.progress?.done === 300);

    // Editing an unrelated field on a reopened 100% task must not re-complete it
    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".task-row")).find((r) => r.textContent.includes("Read book"));
      if (!row) throw new Error("Read book row not found");
      row.querySelector('.task-row-actions [data-action="edit"]').click();
    });
    await delay(200);
    await click(page, "#tasksQuickSubmitBtn");
    await delay(400);
    tasksAfterAdd = await getTasks(page);
    readBook = tasksAfterAdd.find((t) => t.title === "Read book");
    check("editing reopened 100% task keeps it open", readBook?.done === false && readBook?.progress?.done === 300);

    // Set lower via dialog
    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".task-row")).find((r) => r.textContent.includes("Read book"));
      row.querySelector('[data-action="log-progress"]').click();
    });
    await delay(200);
    await click(page, '[data-progress-mode="set"]');
    await delay(100);
    await typeInto(page, "#tasksProgressDialogInput", "45");
    await click(page, "#tasksProgressDialogConfirm");
    await delay(400);
    tasksAfterAdd = await getTasks(page);
    readBook = tasksAfterAdd.find((t) => t.title === "Read book");
    check("set lower updates progress", readBook?.progress?.done === 45 && readBook?.done === false);

    // Quick +1 / -1 steppers update without opening the dialog
    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".task-row")).find((r) => r.textContent.includes("Read book"));
      if (!row) throw new Error("Read book row not found");
      row.querySelector('[data-progress-delta="1"]').click();
    });
    await delay(400);
    tasksAfterAdd = await getTasks(page);
    readBook = tasksAfterAdd.find((t) => t.title === "Read book");
    check("quick +1 updates progress", readBook?.progress?.done === 46);

    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll(".task-row")).find((r) => r.textContent.includes("Read book"));
      if (!row) throw new Error("Read book row not found");
      row.querySelector('[data-progress-delta="-1"]').click();
    });
    await delay(400);
    tasksAfterAdd = await getTasks(page);
    readBook = tasksAfterAdd.find((t) => t.title === "Read book");
    check("quick -1 updates progress", readBook?.progress?.done === 45);

    const unexpected = pageErrors.filter((msg) =>
      !msg.includes("favicon") && !msg.includes("Failed to load resource") && !msg.toLowerCase().includes("third-party")
    );
    check("no unexpected page errors", unexpected.length === 0, unexpected.slice(0, 3).join(" | "));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\n=== e2e_tasks_subtask_import_progress: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => { console.error(err); process.exit(1); });
