// tests/e2e_topics_evidence.mjs — real-browser e2e for Topic Maintenance Slice 3.
// Read-only factual evidence/gap summary in Topics history panel.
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
    if (typeof window.__neuronetOpenTool !== 'function') throw new Error('openTool unavailable');
    await window.__neuronetOpenTool(toolName, ctx);
  }, name, context);
  await delay(300);
}

async function getTopics(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open("neuronet");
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

async function seed(page) {
  await page.evaluate(async () => {
    localStorage.removeItem("neuronet:topicMaintenancePrefs.v1");
    const DB_NAME = "neuronet";
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const clear = async (store) => new Promise((resolve) => {
      if (!db.objectStoreNames.contains(store)) return resolve();
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    const putAll = async (store, rows) => new Promise((resolve) => {
      if (!db.objectStoreNames.contains(store)) return resolve();
      const tx = db.transaction(store, "readwrite");
      const s = tx.objectStore(store);
      rows.forEach((r) => s.put(r));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    for (const store of ["subjects","topics","tasks","commitments","examQuestions","examAttempts","examPapers","errorLogEntries","decks","cards","heaps"]) await clear(store);
    const now = Date.now();
    await putAll("subjects", [{ id: "subj_bio", key: "Biology (A-Level)", name: "Biology", level: "A-Level", createdAt: now, updatedAt: now }]);
    await putAll("topics", [
      {
        id: "topic_a", type: "topic", title: "Topic A", subject: "Biology (A-Level)", subjectId: "subj_bio",
        revisions: [], createdAt: now, updatedAt: now
      },
      {
        id: "topic_b", type: "topic", title: "Topic B", subject: "Biology (A-Level)", subjectId: "subj_bio",
        revisions: [
          { id: "m1", dateKey: "2026-11-01", recordedAt: now - 5000 },
          { id: "t1", dateKey: "2026-11-02", recordedAt: now - 4000, origin: { kind: "task", activityId: "task:1:100", occurredAt: now - 4000, label: "Read chapter", evidence: { taskId: "1" } } },
          { id: "e1", dateKey: "2026-11-03", recordedAt: now - 3000, origin: { kind: "exam", activityId: "examAttempt:a1", occurredAt: now - 3000, label: "Q1", evidence: { attemptId: "a1", questionId: "q1", marked: true, awardedMarks: 4, availableMarks: 6 } } },
          { id: "mem1", dateKey: "2026-11-04", recordedAt: now - 2000, origin: { kind: "memory", activityId: "memorySession:s1", occurredAt: now - 2000, label: "Memory session", evidence: { sessionId: "s1", cards: 4, grades: { easy: 2, kinda: 1, didnt_know: 1 } } } },
          { id: "mem2", dateKey: "2026-11-05", recordedAt: now - 1000, origin: { kind: "memory", activityId: "memorySession:s2", occurredAt: now - 1000, label: "Memory session", evidence: { sessionId: "s2", cards: 3, grades: { easy: 3, kinda: 0, didnt_know: 0 } } } }
        ],
        createdAt: now, updatedAt: now
      },
      {
        id: "topic_c", type: "topic", title: "Topic C", subject: "Biology (A-Level)", subjectId: "subj_bio",
        revisions: [
          { id: "m1", dateKey: "2026-11-01", recordedAt: now - 5000 }
        ],
        createdAt: now, updatedAt: now
      }
    ]);
    db.close();
  });
}

async function openTopicEdit(page, topicId) {
  await page.evaluate((id) => {
    const row = document.querySelector(`[data-topic-id="${id}"]`);
    const btn = row?.querySelector('[data-action="edit-topic"]');
    if (!btn) throw new Error('edit-topic not found for ' + id);
    btn.click();
  }, topicId);
  await delay(300);
}

async function closeTopicEdit(page) {
  await page.evaluate(() => {
    const btn = document.querySelector('[data-action="cancel-edit"]');
    if (btn) btn.click();
  });
  await delay(200);
}

async function readSummary(page, topicId) {
  return page.evaluate((id) => {
    const row = document.querySelector(`[data-topic-id="${id}"]`);
    const summary = row?.querySelector('.topic-evidence-summary');
    const lines = Array.from(summary?.querySelectorAll('.topic-evidence-line') || []).map((n) => (n.textContent || '').trim());
    const interactive = summary ? summary.querySelectorAll('button, input, select, textarea, a[href], [contenteditable="true"]').length : -1;
    return {
      exists: !!summary,
      lines,
      interactiveCount: interactive,
      text: (summary?.textContent || '').trim()
    };
  }, topicId);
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
    await seed(page);
    await page.goto(base + "index.html", { waitUntil: "networkidle2" });
    await page.waitForSelector("#loadingOverlay", { hidden: true, timeout: 20000 }).catch(() => {});
    await delay(800);

    const before = await getTopics(page);

    await openTool(page, "topics");
    await page.waitForSelector("#topicsList", { visible: true, timeout: 10000 });
    await delay(300);

    // Topic A: no entries
    await openTopicEdit(page, "topic_a");
    const a = await readSummary(page, "topic_a");
    check("topic A summary exists", a.exists);
    check("topic A no-entries line", a.lines[0] === "No activity logged here yet.");
    check("topic A no missing line when no entries logged", a.lines.length === 1);
    check("topic A no interactive controls", a.interactiveCount === 0);
    await closeTopicEdit(page);

    // Topic B: mixed
    await openTopicEdit(page, "topic_b");
    const b = await readSummary(page, "topic_b");
    check("topic B summary exists", b.exists);
    check("topic B logged line exact", b.lines[0] === "Logged here: 1 manual entry · 1 task · 1 exam entry · 2 Memory sessions (7 cards).");
    check("topic B no missing line when all present", b.lines.length === 1);
    check("topic B no interactive controls", b.interactiveCount === 0);
    await closeTopicEdit(page);

    // Topic C: manual only
    await openTopicEdit(page, "topic_c");
    const c = await readSummary(page, "topic_c");
    check("topic C summary exists", c.exists);
    check("topic C logged line exact", c.lines[0] === "Logged here: 1 manual entry.");
    check("topic C missing kinds line", c.lines[1] === "Not logged here yet: Task, Exam, Memory.");
    check("topic C no interactive controls", c.interactiveCount === 0);
    await closeTopicEdit(page);

    // No writes/revisions changed by opening/closing
    const after = await getTopics(page);
    check("no topic records changed by opening/closing summary", JSON.stringify(after) === JSON.stringify(before));

    // No forbidden wording
    for (const [name, snap] of [["A", a], ["B", b], ["C", c]]) {
      const t = snap.text.toLowerCase();
      check(`topic ${name} has no forbidden wording`, !/(%|\bmastery\b|\bstrength\b|\bweak\b|\bscore\b|\bready\b|\bprediction\b)/.test(t), t);
    }

    // Mobile width no horizontal overflow
    await page.setViewport({ width: 390, height: 800 });
    await delay(200);
    await openTopicEdit(page, "topic_b");
    const overflow = await page.evaluate(() => {
      const el = document.querySelector('#topicsList');
      const row = document.querySelector('[data-topic-id="topic_b"]');
      const summary = row?.querySelector('.topic-evidence-summary');
      return {
        listOk: !!el && el.scrollWidth <= el.clientWidth + 2,
        rowOk: !!row && row.scrollWidth <= row.clientWidth + 2,
        summaryOk: !!summary && summary.scrollWidth <= summary.clientWidth + 2,
        list: el ? { sw: el.scrollWidth, cw: el.clientWidth } : null,
        row: row ? { sw: row.scrollWidth, cw: row.clientWidth } : null,
        summary: summary ? { sw: summary.scrollWidth, cw: summary.clientWidth } : null,
      };
    });
    check("mobile no horizontal overflow list", overflow.listOk, JSON.stringify(overflow.list));
    check("mobile no horizontal overflow row", overflow.rowOk, JSON.stringify(overflow.row));
    check("mobile no horizontal overflow summary", overflow.summaryOk, JSON.stringify(overflow.summary));

    const unexpected = pageErrors.filter((msg) =>
      !msg.includes("favicon") && !msg.includes("Failed to load resource")
    );
    check("no unexpected page errors", unexpected.length === 0, unexpected.slice(0, 3).join(" | "));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\n=== e2e_topics_evidence: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => { console.error(err); process.exit(1); });
