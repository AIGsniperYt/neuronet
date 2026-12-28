// tests/e2e_topics_maintenance.mjs — real-browser e2e for Topic Maintenance Slice 1.
// Real app shell, real IndexedDB, real clicks after loading overlay is gone.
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

async function clickVisible(page, selector) {
  await page.waitForSelector(selector, { visible: true, timeout: 10000 });
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error(`missing ${sel}`);
    el.click();
  }, selector);
}

async function openTool(page, name) {
  await page.evaluate(async (toolName) => {
    if (typeof window.__neuronetOpenTool !== 'function') throw new Error('openTool unavailable');
    await window.__neuronetOpenTool(toolName);
  }, name);
  await delay(300);
}

async function waitForText(page, selector, text, timeout = 10000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const ok = await page.evaluate((sel, wanted) => {
      const el = document.querySelector(sel);
      return !!el && (el.textContent || "").includes(wanted);
    }, selector, text).catch(() => false);
    if (ok) return true;
    await delay(100);
  }
  return false;
}

async function seed(page) {
  await page.evaluate(async () => {
    localStorage.removeItem("neuronet:topicMaintenancePrefs.v1");
    const DB_NAME = "neuronet";
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const clear = async (store) => new Promise((resolve, reject) => {
      if (!db.objectStoreNames.contains(store)) return resolve();
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    const putAll = async (store, rows) => new Promise((resolve, reject) => {
      if (!db.objectStoreNames.contains(store)) return resolve();
      const tx = db.transaction(store, "readwrite");
      const s = tx.objectStore(store);
      rows.forEach((r) => s.put(r));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    for (const store of ["subjects","topics","tasks","commitments","examQuestions","examAttempts","examPapers","errorLogEntries"]) await clear(store);
    const now = Date.now();
    await putAll("subjects", [{ id: "subj_bio", key: "Biology (A-Level)", name: "Biology", level: "A-Level", createdAt: now, updatedAt: now }]);
    await putAll("topics", [
      { id: "topic_cells", type: "topic", title: "Cells", subject: "Biology (A-Level)", subjectId: "subj_bio", revisions: [], createdAt: now, updatedAt: now },
      { id: "topic_enz", type: "topic", title: "Enzymes", subject: "Biology (A-Level)", subjectId: "subj_bio", revisions: [], createdAt: now, updatedAt: now }
    ]);
    await putAll("tasks", [
      { id: "task_1", type: "task", title: "Read cells", done: false, completedAt: null, dueDate: "", subject: "Biology (A-Level)", subjectId: "subj_bio", topicIds: ["topic_cells", "topic_enz"], subtasks: [], links: [], notes: "", importance: null, effort: null, estimateMinutes: null, trackedMinutes: 0, createdAt: now, updatedAt: now },
      { id: "task_2", type: "task", title: "Make notes", done: false, completedAt: null, dueDate: "", subject: "Biology (A-Level)", subjectId: "subj_bio", topicIds: ["topic_cells"], subtasks: [], links: [], notes: "", importance: null, effort: null, estimateMinutes: null, trackedMinutes: 0, createdAt: now, updatedAt: now },
      { id: "task_3", type: "task", title: "Quiz self", done: false, completedAt: null, dueDate: "", subject: "Biology (A-Level)", subjectId: "subj_bio", topicIds: ["topic_cells"], subtasks: [], links: [], notes: "", importance: null, effort: null, estimateMinutes: null, trackedMinutes: 0, createdAt: now, updatedAt: now },
      { id: "task_4", type: "task", title: "Past paper", done: false, completedAt: null, dueDate: "", subject: "Biology (A-Level)", subjectId: "subj_bio", topicIds: ["topic_cells"], subtasks: [], links: [], notes: "", importance: null, effort: null, estimateMinutes: null, trackedMinutes: 0, createdAt: now, updatedAt: now }
    ]);
    await putAll("examQuestions", [
      { id: "q1", type: "examQuestion", text: "Describe osmosis", marks: 6, markScheme: "Water moves...", parts: [], topicIds: ["topic_cells"], priorExposure: "unseen", paperId: "", source: "", createdAt: now, updatedAt: now, archivedAt: null }
    ]);
    db.close();
  });
}

async function getTopics(page) {
  return page.evaluate(async () => {
    const DB_NAME = "neuronet";
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const rows = await new Promise((resolve, reject) => {
      const tx = db.transaction("topics", "readonly");
      const req = tx.objectStore("topics").getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rows;
  });
}

function autoRevisions(topic) {
  return (topic.revisions || []).filter((r) => r && r.origin && r.origin.activityId);
}

async function main() {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}/`;

  const executablePath = ["/usr/bin/google-chrome", "/usr/bin/chromium-browser", "/usr/bin/chromium"].find((p) => existsSync(p));
  if (!executablePath) throw new Error("No Chrome/Chromium found for e2e");

  const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", (err) => pageErrors.push(String(err)));
  page.on("console", (msg) => { if (msg.type() === "error") pageErrors.push(msg.text()); });

  try {
    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(500);
    await seed(page);
    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(800);

    // ---- Tasks ask mode: complete task 1
    await openTool(page, 'tasks');
    await page.waitForSelector("#tasksList", { visible: true, timeout: 10000 });
    await delay(300);
    // mark task_1 done
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('[data-action="toggle"]')).find((b) => b.closest('[data-task-id="task_1"]'));
      if (!btn) throw new Error("toggle for task_1 not found");
      btn.click();
    });
    await waitForText(page, "#nnToastRoot", "Add topic maintenance", 10000);
    check("ask toast appears for task completion", await page.evaluate(() => (document.querySelector("#nnToastRoot")?.textContent || "").includes("Add topic maintenance")));
    let topics = await getTopics(page);
    check("no revision written before ask action", topics.every((t) => (t.revisions || []).length === 0));

    // Click Add
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("#nnToastRoot button")).find((b) => b.textContent.trim() === "Add");
      if (!btn) throw new Error("Add button not found");
      btn.click();
    });
    await delay(400);
    topics = await getTopics(page);
    const cells = topics.find((t) => t.id === "topic_cells");
    const enz = topics.find((t) => t.id === "topic_enz");
    check("cells got auto entry", autoRevisions(cells).length === 1);
    check("enzymes got auto entry", autoRevisions(enz).length === 1);
    check("same activityId across topics", autoRevisions(cells)[0].origin.activityId === autoRevisions(enz)[0].origin.activityId);
    check("task origin kind", autoRevisions(cells)[0].origin.kind === "task");

    // ---- Ask mode: complete task 2 and Always add
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('[data-action="toggle"]')).find((b) => b.closest('[data-task-id="task_2"]'));
      if (!btn) throw new Error("toggle for task_2 not found");
      btn.click();
    });
    await waitForText(page, "#nnToastRoot", "Add topic maintenance", 10000);
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("#nnToastRoot button")).find((b) => b.textContent.trim() === "Always add");
      if (!btn) throw new Error("Always add not found");
      btn.click();
    });
    await delay(400);
    topics = await getTopics(page);
    const cells2 = topics.find((t) => t.id === "topic_cells");
    check("always add wrote entry", autoRevisions(cells2).length === 2);
    const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem("neuronet:topicMaintenancePrefs.v1") || "null"));
    check("task pref set to auto", prefs?.task === "auto");

    // ---- Auto mode: task 3 completes, auto toast shown, Undo
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('[data-action="toggle"]')).find((b) => b.closest('[data-task-id="task_3"]'));
      if (!btn) throw new Error("toggle for task_3 not found");
      btn.click();
    });
    await waitForText(page, "#nnToastRoot", "Auto-added topic maintenance", 10000);
    await delay(300);
    topics = await getTopics(page);
    const cells3 = topics.find((t) => t.id === "topic_cells");
    check("auto mode wrote entry immediately", autoRevisions(cells3).length === 3);
    const task3Activity = autoRevisions(cells3).map((r) => r.origin.activityId).find((id) => id.includes("task_3"));
    check("task3 activity id present", !!task3Activity);
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("#nnToastRoot button")).find((b) => b.textContent.trim() === "Undo");
      if (!btn) throw new Error("Undo not found");
      btn.click();
    });
    await delay(400);
    topics = await getTopics(page);
    const cellsAfterUndo = topics.find((t) => t.id === "topic_cells");
    check("undo removed only task3 entry", autoRevisions(cellsAfterUndo).length === 2);
    check("earlier entries remain after undo", autoRevisions(cellsAfterUndo).every((r) => !r.origin.activityId.includes("task_3")));

    // ---- Auto mode: task 4, click Ask first instead
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('[data-action="toggle"]')).find((b) => b.closest('[data-task-id="task_4"]'));
      if (!btn) throw new Error("toggle for task_4 not found");
      btn.click();
    });
    await waitForText(page, "#nnToastRoot", "Auto-added topic maintenance", 10000);
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("#nnToastRoot button")).find((b) => b.textContent.trim() === "Ask first instead");
      if (!btn) throw new Error("Ask first instead not found");
      btn.click();
    });
    await delay(300);
    topics = await getTopics(page);
    const cells4 = topics.find((t) => t.id === "topic_cells");
    check("ask-first-instead leaves entry intact", autoRevisions(cells4).some((r) => r.origin.activityId.includes("task_4")));
    const prefs2 = await page.evaluate(() => JSON.parse(localStorage.getItem("neuronet:topicMaintenancePrefs.v1") || "null"));
    check("task pref back to ask", prefs2?.task === "ask");
    // ---- Exam attempt (log past session, marked)
    await openTool(page, 'questions');
    await page.waitForSelector("#questionsList", { visible: true, timeout: 10000 });
    await delay(300);
    // open log past session
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('[data-action="log-past-question"]')).find((b) => b.closest('[data-question-id="q1"]'));
      if (!btn) throw new Error("log-past-question button not found");
      btn.click();
    });
    await delay(300);
    // fill marks and save
    await page.evaluate(() => {
      const awarded = document.querySelector('#attemptAwardedMarks');
      if (awarded) awarded.value = '4';
    });
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('[data-action="save-log-past"]')).find((b) => b.closest('[data-question-id="q1"]'));
      if (!btn) throw new Error("save-log-past not found");
      btn.click();
    });
    await delay(500);
    // exam pref defaults to ask, so ask toast should appear
    check("exam ask toast appears", await page.evaluate(() => (document.querySelector("#nnToastRoot")?.textContent || "").includes("from this exam attempt")));
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll("#nnToastRoot button")).find((b) => b.textContent.trim() === "Add");
      if (!btn) throw new Error("Add button not found");
      btn.click();
    });
    await delay(500);
    topics = await getTopics(page);
    const cellsAfterExam = topics.find((t) => t.id === "topic_cells");
    const examAuto = autoRevisions(cellsAfterExam).filter((r) => r.origin.kind === "exam");
    check("exam auto entry created", examAuto.length === 1);
    check("exam marked raw marks stored", examAuto[0].origin.evidence.marked === true && examAuto[0].origin.evidence.awardedMarks === 4 && examAuto[0].origin.evidence.availableMarks === 6);
    check("exam evidence has ids", examAuto[0].origin.evidence.attemptId && examAuto[0].origin.evidence.questionId === "q1");

    // ---- Topics UI
    await openTool(page, 'topics');
    await page.waitForSelector("#topicsList", { visible: true, timeout: 10000 });
    await delay(300);
    // open edit on Cells
    await page.evaluate(() => {
      const row = Array.from(document.querySelectorAll('[data-topic-id="topic_cells"]'))[0];
      const btn = row?.querySelector('[data-action="edit-topic"]');
      if (!btn) throw new Error("edit-topic not found");
      btn.click();
    });
    await delay(300);
    const ui = await page.evaluate(() => {
      const row = document.querySelector('[data-topic-id="topic_cells"]');
      const text = row?.textContent || "";
      const kinds = Array.from(row?.querySelectorAll('.topic-history-kind') || []).map((n) => (n.textContent || '').trim());
      return {
        hasManualBadge: kinds.includes("Manual"),
        hasAutoTask: kinds.includes("Auto · Task"),
        hasAutoExam: kinds.includes("Auto · Exam"),
        hasUndo: !!row?.querySelector('[data-action="undo-auto-revision"]'),
        hasMarks: text.includes("4/6 marks"),
        noSelfReported: !text.includes("Reported by you"),
        noAskAutoControl: !document.querySelector('#topicsAskAuto, [data-topics-pref], .topics-ask-auto'),
      };
    });
    check("manual badge absent when no manual revision exists", ui.hasManualBadge === false);
    check("topics shows Auto Task badge", ui.hasAutoTask);
    check("topics shows Auto Exam badge", ui.hasAutoExam);
    check("topics shows Undo on auto row", ui.hasUndo);
    check("topics shows raw marks", ui.hasMarks);
    check("no self-reported copy in row/history", ui.noSelfReported);
    check("no Ask/Auto control in Topics header", ui.noAskAutoControl);

    const noteText = await page.evaluate(() => document.querySelector('.topics-note')?.textContent || "");
    check("bottom note no self-reported claim", !noteText.includes("reported by you"));
    check("bottom note mentions manual and auto-logged activity", noteText.toLowerCase().includes("manual and auto-logged activity"));

    // History undo removes only this topic's entry
    const beforeUndo = await getTopics(page);
    const cellsBefore = beforeUndo.find((t) => t.id === "topic_cells");
    const examAct = autoRevisions(cellsBefore).find((r) => r.origin.kind === "exam")?.origin.activityId;
    await page.evaluate((activityId) => {
      const row = document.querySelector('[data-topic-id="topic_cells"]');
      const btn = Array.from(row?.querySelectorAll('[data-action="undo-auto-revision"]') || []).find((b) => b.getAttribute("data-activity-id") === activityId);
      if (!btn) throw new Error("undo button for exam activity not found");
      btn.click();
    }, examAct);
    await delay(400);
    const afterUndo = await getTopics(page);
    const cellsAfter = afterUndo.find((t) => t.id === "topic_cells");
    check("history undo removed exam entry from cells", !autoRevisions(cellsAfter).some((r) => r.origin.activityId === examAct));

    // No score/strength/mastery settings text
    const pageText = await page.evaluate(() => document.body.innerText.toLowerCase());
    check("no strength score wording", !pageText.includes("strength score"));
    check("no mastery score wording", !pageText.includes("mastery score"));

    const unexpected = pageErrors.filter((msg) =>
      !msg.includes("favicon") &&
      !msg.includes("third-party") &&
      !msg.includes("Failed to load resource") // dev server 404s for optional assets
    );
    check("no unexpected page errors", unexpected.length === 0, unexpected.slice(0, 3).join(" | "));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\n=== e2e_topics_maintenance: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
