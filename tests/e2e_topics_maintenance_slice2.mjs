// tests/e2e_topics_maintenance_slice2.mjs — real-browser e2e for Topic Maintenance Slice 2.
// Memory session aggregation + custom-test session aggregation.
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
async function clearToasts(page) {
  await page.evaluate(() => {
    const root = document.querySelector('#nnToastRoot');
    if (root) root.querySelectorAll('.nn-toast').forEach((n) => n.remove());
  });
}
async function typeAttemptAnswer(page, text) {
  const target = await page.evaluate(() => {
    const host = document.querySelector('#ctAnswerEditor');
    if (!host) return '';
    const editable = host.querySelector('.md[contenteditable="true"]') || host.querySelector('[contenteditable="true"]');
    if (editable) { editable.focus(); return 'editable'; }
    const ta = host.querySelector('textarea.mdedit-editor');
    if (ta) { ta.focus(); return 'textarea'; }
    return '';
  });
  if (!target) throw new Error('custom-test answer editor not found');
  await page.keyboard.type(String(text), { delay: 8 });
  await delay(250);
}
async function ensureCustomTestSetupOpen(page) {
  await page.evaluate(() => {
    const section = document.querySelector('#questionsCustomTestSection');
    if (section && !section.hidden) return;
    const btn = document.querySelector('#questionsCustomTestBtn')
      || Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || '').includes('Custom test'));
    if (btn) btn.click();
  });
  await delay(350);
}
async function selectAllCustomTestQuestions(page) {
  await page.evaluate(() => {
    const mode = document.querySelector('#ctMode');
    if (mode && mode.value !== 'selected') {
      mode.value = 'selected';
      mode.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await delay(250);
  await page.evaluate(() => {
    document.querySelectorAll('[data-ct-select]').forEach((cb) => { if (!cb.checked) cb.click(); });
  });
  await delay(250);
}
async function setCustomTestSessionType(page, value) {
  await page.evaluate((v) => {
    const sel = document.querySelector('#ctSessionType');
    if (sel) { sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true })); }
  }, value);
  await delay(150);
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
function autoRevisions(topic) { return (topic.revisions || []).filter((r) => r && r.origin && r.origin.activityId); }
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
      { id: "topic_cells", type: "topic", title: "Cells", subject: "Biology (A-Level)", subjectId: "subj_bio", revisions: [], createdAt: now, updatedAt: now },
      { id: "topic_enz", type: "topic", title: "Enzymes", subject: "Biology (A-Level)", subjectId: "subj_bio", revisions: [], createdAt: now, updatedAt: now }
    ]);
    await putAll("decks", [
      { id: "deck_cells", type: "deck", name: "Cells Deck", subject: "Biology (A-Level)", topicId: "topic_cells", parentId: null, createdAt: now, updatedAt: now },
      { id: "deck_enz", type: "deck", name: "Enzymes Deck", subject: "Biology (A-Level)", topicId: "topic_enz", parentId: null, createdAt: now, updatedAt: now },
      { id: "deck_none", type: "deck", name: "Unlinked Deck", subject: "Biology (A-Level)", topicId: "", parentId: null, createdAt: now, updatedAt: now }
    ]);
    const cards = [];
    for (let i = 1; i <= 4; i++) {
      cards.push({ id: `card_c${i}`, type: "card", deckId: "deck_cells", deck: "Biology (A-Level)", front: `Cell Q${i}`, back: `Cell A${i}`, tags: [], priority: 1, stability: 0, difficulty: 0, reps: 0, lapses: 0, due: now - 1000, lastReview: null, state: "new", createdAt: now, updatedAt: now });
    }
    for (let i = 1; i <= 2; i++) {
      cards.push({ id: `card_e${i}`, type: "card", deckId: "deck_enz", deck: "Biology (A-Level)", front: `Enz Q${i}`, back: `Enz A${i}`, tags: [], priority: 1, stability: 0, difficulty: 0, reps: 0, lapses: 0, due: now - 1000, lastReview: null, state: "new", createdAt: now, updatedAt: now });
    }
    // unlinked deck card (should produce nothing)
    cards.push({ id: "card_u1", type: "card", deckId: "deck_none", deck: "Biology (A-Level)", front: "Unlinked Q", back: "Unlinked A", tags: [], priority: 1, stability: 0, difficulty: 0, reps: 0, lapses: 0, due: now - 1000, lastReview: null, state: "new", createdAt: now, updatedAt: now });
    await putAll("cards", cards);

    await putAll("examQuestions", [
      { id: "q1", type: "examQuestion", text: "Describe osmosis", marks: 6, markScheme: "Water moves...", parts: [], topicIds: ["topic_cells"], priorExposure: "unseen", paperId: "", source: "", createdAt: now, updatedAt: now, archivedAt: null },
      { id: "q2", type: "examQuestion", text: "Explain enzymes", marks: 4, markScheme: "Active site...", parts: [], topicIds: ["topic_enz"], priorExposure: "unseen", paperId: "", source: "", createdAt: now, updatedAt: now, archivedAt: null }
    ]);
    db.close();
  });
}

async function clickIfVisible(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    el.click();
    return true;
  }, selector);
}

async function clickText(page, selector, text) {
  return page.evaluate((sel, wanted) => {
    const els = Array.from(document.querySelectorAll(sel));
    const el = els.find((n) => (n.textContent || '').trim().toLowerCase().includes(String(wanted).toLowerCase()));
    if (!el) return false;
    el.click();
    return true;
  }, selector, text);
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

    async function resetCardsDue() {
      await page.evaluate(async () => {
        const db = await new Promise((resolve, reject) => { const req = indexedDB.open('neuronet'); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
        const cards = await new Promise((resolve, reject) => { const tx = db.transaction('cards', 'readonly'); const req = tx.objectStore('cards').getAll(); req.onsuccess = () => resolve(req.result || []); req.onerror = () => reject(req.error); });
        await new Promise((resolve, reject) => { const tx = db.transaction('cards', 'readwrite'); const store = tx.objectStore('cards'); for (const c of cards) store.put({ ...c, due: Date.now() - 1000, state: 'review', stability: 0, difficulty: 0, reps: 0, lapses: 0, lastReview: null }); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
        db.close();
      });
    }
    async function runMemorySessionToThreshold() {
      await openTool(page, "memory", { subject: "Biology (A-Level)", subjectId: "subj_bio" });
      await delay(700);
      let studyStarted = await clickIfVisible(page, '#middleStudyBtn');
      if (!studyStarted) studyStarted = await clickIfVisible(page, '#studyAllBtn');
      if (!studyStarted) studyStarted = await clickText(page, 'button', 'Study');
      await delay(700);
      for (let i = 0; i < 8; i++) {
        const already = await page.evaluate(() => /Memory session|Auto-added topic maintenance/.test(document.querySelector('#nnToastRoot')?.textContent || ''));
        if (already) break;
        await clickIfVisible(page, '#flashcardInner') || await clickIfVisible(page, '#flashcard') || await clickIfVisible(page, '.flashcard') || await page.keyboard.press('Space');
        await delay(250);
        let graded = await clickIfVisible(page, '#gradeEasyBtn');
        if (!graded) graded = await clickIfVisible(page, '.grade-btn.grade-easy');
        if (!graded) graded = await clickText(page, 'button', 'Easy');
        if (!graded) { await page.keyboard.press('3'); }
        await delay(400);
      }
    }

    // ---- MEMORY SESSION 1 (Ask mode) - Always add
    await runMemorySessionToThreshold();
    const memoryToastAppeared = await waitForText(page, "#nnToastRoot", "Memory session", 8000);
    check("memory ask toast appears once threshold crossed", memoryToastAppeared);
    const toastText = await page.evaluate(() => document.querySelector('#nnToastRoot')?.textContent || '');
    check("memory toast mentions Memory session", toastText.includes("Memory session"));
    check("memory toast is grouped (not per-card)", (await page.evaluate(() => document.querySelectorAll('#nnToastRoot .nn-toast').length)) <= 2);

    let topics = await getTopics(page);
    check("no memory entries before Add", topics.every((t) => autoRevisions(t).length === 0));

    // Click Always add (writes + sets memory pref to auto)
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('#nnToastRoot button')).find((b) => b.textContent.trim() === 'Always add');
      if (btn) btn.click();
    });
    await delay(500);
    topics = await getTopics(page);
    const cells = topics.find((t) => t.id === 'topic_cells');
    const enz = topics.find((t) => t.id === 'topic_enz');
    let memCells = autoRevisions(cells).filter((r) => r.origin.kind === 'memory');
    let memEnz = autoRevisions(enz).filter((r) => r.origin.kind === 'memory');
    check("memory wrote one entry for cells", memCells.length === 1);
    check("memory wrote one entry for enzymes", memEnz.length === 1);
    check("memory same activityId across topics", memCells[0]?.origin?.activityId && memCells[0].origin.activityId === memEnz[0]?.origin?.activityId);
    const cellsEv = memCells[0]?.origin?.evidence || {};
    const enzEv = memEnz[0]?.origin?.evidence || {};
    check("memory cells evidence has cards count", (cellsEv.cards || 0) >= 1);
    check("memory enzymes evidence has cards count", (enzEv.cards || 0) >= 1);
    check("memory total graded cards attributed is 5 (threshold snapshot)", (cellsEv.cards || 0) + (enzEv.cards || 0) === 5);
    check("memory cells grade counts sum to cards", (cellsEv.grades?.easy||0) + (cellsEv.grades?.kinda||0) + (cellsEv.grades?.didnt_know||0) === cellsEv.cards);
    check("memory enzymes grade counts sum to cards", (enzEv.grades?.easy||0) + (enzEv.grades?.kinda||0) + (enzEv.grades?.didnt_know||0) === enzEv.cards);
    check("memory grades are easy only (we graded easy)", (cellsEv.grades?.kinda||0) === 0 && (cellsEv.grades?.didnt_know||0) === 0 && (enzEv.grades?.kinda||0) === 0 && (enzEv.grades?.didnt_know||0) === 0);
    check("no extra topics created", topics.length === 2);
    const prefAfterAlways = await page.evaluate(() => JSON.parse(localStorage.getItem('neuronet:topicMaintenancePrefs.v1') || 'null'));
    check("memory pref set to auto by Always add", prefAfterAlways?.memory === 'auto');

    // ---- MEMORY SESSION 2 (Auto mode) - auto-writes, Undo removes whole session across topics
    await resetCardsDue();
    await runMemorySessionToThreshold();
    const autoToast = await waitForText(page, '#nnToastRoot', 'Auto-added topic maintenance', 8000);
    check('memory auto toast appears', autoToast && (await page.evaluate(() => (document.querySelector('#nnToastRoot')?.textContent || '').includes('Memory session'))));
    await delay(400);
    topics = await getTopics(page);
    memCells = autoRevisions(topics.find(t=>t.id==='topic_cells')).filter((r) => r.origin.kind === 'memory');
    memEnz = autoRevisions(topics.find(t=>t.id==='topic_enz')).filter((r) => r.origin.kind === 'memory');
    check('second memory session auto-wrote cells entry', memCells.length === 2);
    check('second memory session auto-wrote enzymes entry', memEnz.length === 2);
    // Undo toast action
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('#nnToastRoot button')).find((b) => b.textContent.trim() === 'Undo');
      if (btn) btn.click();
    });
    await delay(500);
    topics = await getTopics(page);
    memCells = autoRevisions(topics.find(t=>t.id==='topic_cells')).filter((r) => r.origin.kind === 'memory');
    memEnz = autoRevisions(topics.find(t=>t.id==='topic_enz')).filter((r) => r.origin.kind === 'memory');
    check('undo removed whole second memory session across topics (cells)', memCells.length === 1);
    check('undo removed whole second memory session across topics (enzymes)', memEnz.length === 1);

    // ---- MEMORY SESSION 3 (still auto) - Ask first instead restores pref, keeps entries
    await resetCardsDue();
    await runMemorySessionToThreshold();
    const autoToast2 = await waitForText(page, '#nnToastRoot', 'Auto-added topic maintenance', 8000);
    check('third memory session auto toast appears', autoToast2);
    await delay(400);
    topics = await getTopics(page);
    const memCellsBeforeAskFirst = autoRevisions(topics.find(t=>t.id==='topic_cells')).filter((r) => r.origin.kind === 'memory').length;
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('#nnToastRoot button')).find((b) => b.textContent.trim() === 'Ask first instead');
      if (btn) btn.click();
    });
    await delay(400);
    topics = await getTopics(page);
    const memCellsAfterAskFirst = autoRevisions(topics.find(t=>t.id==='topic_cells')).filter((r) => r.origin.kind === 'memory').length;
    check('Ask first instead kept auto-written entries', memCellsAfterAskFirst === memCellsBeforeAskFirst && memCellsAfterAskFirst === 2);
    const prefAfterAskFirst = await page.evaluate(() => JSON.parse(localStorage.getItem('neuronet:topicMaintenancePrefs.v1') || 'null'));
    check('Ask first instead restored memory pref to ask', prefAfterAskFirst?.memory === 'ask');

    // ---- CUSTOM TEST (Practice) - Ask mode
    // Set memory pref to auto for next memory test? We'll do it after.
    await openTool(page, "questions");
    await page.waitForSelector("#questionsList", { visible: true, timeout: 10000 });
    await delay(300);

    // Open custom test panel
    await ensureCustomTestSetupOpen(page);
    await setCustomTestSessionType(page, 'practice');

    // Select all questions and start custom test (practice mode)
    await selectAllCustomTestQuestions(page);
    await page.evaluate(() => {
      const btn = document.querySelector('#ctStartBtn');
      if (btn) btn.click();
    });
    await delay(400);

    // Answer question 1 and save+next (practice mode)
    await typeAttemptAnswer(page, 'Water moves by osmosis.');
    // Finish + reveal (saves unmarked attempt) then mark and save next
    await page.evaluate(() => { const b = document.querySelector('#ctFinishRevealBtn'); if (b) b.click(); });
    await delay(500);
    // mark
    await page.evaluate(() => {
      const awarded = document.querySelector('#attemptAwardedMarks'); if (awarded) { awarded.value = '4'; awarded.dispatchEvent(new Event('input',{bubbles:true})); }
    });
    await delay(100);
    await page.evaluate(() => { const b = document.querySelector('#ctSaveNextBtn'); if (b) b.click(); });
    await delay(500);

    // No toast yet (session not finished)
    const midToast = await page.evaluate(() => (document.querySelector('#nnToastRoot')?.textContent || ''));
    check("no custom-test toast before session completion", !midToast.includes('custom test session'));

    // Question 2
    await typeAttemptAnswer(page, 'Enzymes lower activation energy.');
    await page.evaluate(() => { const b = document.querySelector('#ctFinishRevealBtn'); if (b) b.click(); });
    await delay(500);
    await page.evaluate(() => {
      const awarded = document.querySelector('#attemptAwardedMarks'); if (awarded) { awarded.value = '3'; awarded.dispatchEvent(new Event('input',{bubbles:true})); }
    });
    await delay(100);
    // last question save+finish
    await page.evaluate(() => { const b = document.querySelector('#ctSaveNextBtn'); if (b) b.click(); });
    await delay(800);

    const ctToastAppeared = await waitForText(page, '#nnToastRoot', 'custom test session', 8000);
    check('custom-test ask toast appears on completion', ctToastAppeared);
    topics = await getTopics(page);
    const cellsAfterCt = topics.find(t => t.id === 'topic_cells');
    const enzAfterCt = topics.find(t => t.id === 'topic_enz');
    const ctCellsBeforeAdd = autoRevisions(cellsAfterCt).filter(r => String(r.origin.activityId||'').startsWith('examSession:'));
    check('no custom-test entry before Add', ctCellsBeforeAdd.length === 0);

    // Click Add
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('#nnToastRoot button')).find((b) => b.textContent.trim() === 'Add');
      if (btn) btn.click();
    });
    await delay(500);
    topics = await getTopics(page);
    const cellsCt = autoRevisions(topics.find(t=>t.id==='topic_cells')).filter(r => String(r.origin.activityId||'').startsWith('examSession:'));
    const enzCt = autoRevisions(topics.find(t=>t.id==='topic_enz')).filter(r => String(r.origin.activityId||'').startsWith('examSession:'));
    check('custom-test wrote one entry for cells', cellsCt.length === 1);
    check('custom-test wrote one entry for enzymes', enzCt.length === 1);
    check('custom-test same activityId across topics', cellsCt[0]?.origin?.activityId === enzCt[0]?.origin?.activityId);
    check('custom-test evidence has attempts', cellsCt[0]?.origin?.evidence?.attempts === 1);
    check('custom-test evidence has marked count', cellsCt[0]?.origin?.evidence?.marked === 1);
    check('custom-test uses exam kind', cellsCt[0]?.origin?.kind === 'exam');

    // ---- CUSTOM TEST: early End session after saved attempts emits once
    // Start a new practice custom test, save one question, then end on question 2.
    await ensureCustomTestSetupOpen(page);
    await setCustomTestSessionType(page, 'practice');
    await selectAllCustomTestQuestions(page);
    await page.evaluate(() => { const b = document.querySelector('#ctStartBtn'); if (b) b.click(); });
    await delay(500);
    // q1: answer, finish+reveal, mark, save+next
    await typeAttemptAnswer(page, 'Early exit answer.');
    await page.evaluate(() => { const b = document.querySelector('#ctFinishRevealBtn'); if (b) b.click(); });
    await delay(600);
    await page.evaluate(() => { const awarded = document.querySelector('#attemptAwardedMarks'); if (awarded) { awarded.value='3'; awarded.dispatchEvent(new Event('input',{bubbles:true})); } });
    await delay(100);
    await page.evaluate(() => { const b = document.querySelector('#ctSaveNextBtn'); if (b) b.click(); });
    await delay(600);
    // q2: end session early (no saved answer)
    await clearToasts(page);
    await page.evaluate(() => { const b = document.querySelector('#ctExitBtn'); if (b) b.click(); });
    const earlyToast = await waitForText(page, '#nnToastRoot', 'custom test session', 8000);
    check('early-ended custom-test session shows ask toast', earlyToast);
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('#nnToastRoot button')).find((b) => b.textContent.trim() === 'Add');
      if (btn) btn.click();
    });
    await delay(500);
    topics = await getTopics(page);
    const cellsEarly = autoRevisions(topics.find(t=>t.id==='topic_cells')).filter(r => String(r.origin.activityId||'').startsWith('examSession:'));
    const enzEarly = autoRevisions(topics.find(t=>t.id==='topic_enz')).filter(r => String(r.origin.activityId||'').startsWith('examSession:'));
    const earlyEntry = cellsEarly.at(-1)?.origin || {};
    check('early-ended session wrote one new cells entry', cellsEarly.length === 2);
    check('early-ended session left enzymes entries unchanged', enzEarly.length === 1);
    check('early-ended session grouped with one marked attempt', earlyEntry.evidence?.attempts === 1 && earlyEntry.evidence?.marked === 1 && earlyEntry.evidence?.unmarked === 0 && earlyEntry.evidence?.awardedMarks === 3 && earlyEntry.evidence?.availableMarks === 6);
    check('early-ended session uses practice label', earlyEntry.label === 'Custom test · Practice');

    // ---- CUSTOM TEST: Test conditions marking UI emits once after final mark save
    await ensureCustomTestSetupOpen(page);
    await setCustomTestSessionType(page, 'test');
    await selectAllCustomTestQuestions(page);
    await page.evaluate(() => { const b = document.querySelector('#ctStartBtn'); if (b) b.click(); });
    await delay(500);
    const testStartedText = await page.evaluate(() => document.querySelector('#questionsCustomTestBody')?.textContent || '');
    check('test-conditions session starts with hidden-scheme runner', testStartedText.includes('Test conditions'));
    await typeAttemptAnswer(page, 'Test conditions osmosis answer.');
    await page.evaluate(() => { const b = document.querySelector('#ctNextBtn'); if (b) b.click(); });
    await delay(400);
    await typeAttemptAnswer(page, 'Test conditions enzymes answer.');
    await clearToasts(page);
    await page.evaluate(() => { const b = document.querySelector('#ctConcludeBtn'); if (b) b.click(); });
    await delay(500);
    const marking1 = await waitForText(page, '#questionsCustomTestBody', 'Marking 1 / 2', 5000);
    check('test-conditions conclude opens marking UI for answered questions', marking1);
    const toastAfterConclude = await page.evaluate(() => document.querySelector('#nnToastRoot')?.textContent || '');
    check('no test-conditions toast before any marks saved', !toastAfterConclude.includes('custom test session'));
    await page.evaluate(() => {
      const awarded = document.querySelector('#attemptAwardedMarks');
      if (awarded) { awarded.value = '5'; awarded.dispatchEvent(new Event('input', { bubbles: true })); }
    });
    await delay(100);
    await page.evaluate(() => { const b = document.querySelector('#ctSaveMarkBtn'); if (b) b.click(); });
    await delay(600);
    const marking2 = await waitForText(page, '#questionsCustomTestBody', 'Marking 2 / 2', 5000);
    check('saving first mark advances to next marking question', marking2);
    const toastAfterFirstMark = await page.evaluate(() => document.querySelector('#nnToastRoot')?.textContent || '');
    check('no test-conditions toast after partial marking', !toastAfterFirstMark.includes('custom test session'));
    await page.evaluate(() => { const b = document.querySelector('#ctUnmarkedBtn'); if (b) b.click(); });
    const testComplete = await waitForText(page, '#questionsCustomTestBody', 'Test complete', 5000);
    check('final marking save reaches test summary', testComplete);
    const testToast = await waitForText(page, '#nnToastRoot', 'custom test session', 8000);
    check('test-conditions session emits ask toast after final mark save', testToast);
    await page.evaluate(() => {
      const btn = Array.from(document.querySelectorAll('#nnToastRoot button')).find((b) => b.textContent.trim() === 'Add');
      if (btn) btn.click();
    });
    await delay(500);
    topics = await getTopics(page);
    const cellsTest = autoRevisions(topics.find(t=>t.id==='topic_cells')).filter(r => String(r.origin.activityId||'').startsWith('examSession:'));
    const enzTest = autoRevisions(topics.find(t=>t.id==='topic_enz')).filter(r => String(r.origin.activityId||'').startsWith('examSession:'));
    const testCellsOrigin = cellsTest.at(-1)?.origin || {};
    const testEnzOrigin = enzTest.at(-1)?.origin || {};
    check('test-conditions session wrote one new cells entry', cellsTest.length === 3);
    check('test-conditions session wrote one new enzymes entry', enzTest.length === 2);
    check('test-conditions session shares activityId across topics', testCellsOrigin.activityId && testCellsOrigin.activityId === testEnzOrigin.activityId);
    check('test-conditions label recorded', testCellsOrigin.label === 'Custom test · Test conditions');
    check('test-conditions cells evidence records marked attempt with marks', testCellsOrigin.evidence?.sessionType === 'test' && testCellsOrigin.evidence?.attempts === 1 && testCellsOrigin.evidence?.marked === 1 && testCellsOrigin.evidence?.unmarked === 0 && testCellsOrigin.evidence?.awardedMarks === 5 && testCellsOrigin.evidence?.availableMarks === 6);
    check('test-conditions enzymes evidence records unmarked attempt without marks', testEnzOrigin.evidence?.sessionType === 'test' && testEnzOrigin.evidence?.attempts === 1 && testEnzOrigin.evidence?.marked === 0 && testEnzOrigin.evidence?.unmarked === 1 && testEnzOrigin.evidence?.awardedMarks === null && testEnzOrigin.evidence?.availableMarks === null);
    // Finishing the summary screen must not emit or duplicate entries.
    const snapshotBeforeDone = JSON.stringify(topics.map((t) => t.revisions || []));
    await clearToasts(page);
    await page.evaluate(() => { const b = document.querySelector('#ctDoneBtn'); if (b) b.click(); });
    await delay(700);
    const topicsAfterDone = await getTopics(page);
    const toastAfterDone = await page.evaluate(() => document.querySelector('#nnToastRoot')?.textContent || '');
    check('test-conditions summary Done does not duplicate entries', JSON.stringify(topicsAfterDone.map((t) => t.revisions || [])) === snapshotBeforeDone);
    check('test-conditions summary Done shows no duplicate toast', !toastAfterDone.includes('custom test session'));

    // ---- Topics UI shows new badges/outcomes
    await openTool(page, 'topics');
    await page.waitForSelector('#topicsList', { visible: true, timeout: 10000 });
    await delay(300);
    // open edit/history for cells
    await page.evaluate(() => {
      const row = document.querySelector('[data-topic-id="topic_cells"]');
      const btn = row?.querySelector('[data-action="edit-topic"]');
      if (btn) btn.click();
    });
    await delay(300);
    const ui = await page.evaluate(() => {
      const row = document.querySelector('[data-topic-id="topic_cells"]');
      const kinds = Array.from(row?.querySelectorAll('.topic-history-kind') || []).map((n) => (n.textContent || '').trim());
      const text = row?.textContent || '';
      return {
        hasAutoMemory: kinds.includes('Auto · Memory'),
        hasAutoExam: kinds.includes('Auto · Exam'),
        hasUndo: !!row?.querySelector('[data-action="undo-auto-revision"]'),
        hasMemoryOutcome: /cards?/.test(text) && /(easy|kinda|didn't know)/.test(text),
        hasCtOutcome: /attempt/.test(text),
        noPercent: !text.includes('%'),
        noStrength: !/strength score/i.test(text),
      };
    });
    check('topics shows Auto · Memory badge', ui.hasAutoMemory);
    check('topics shows Auto · Exam badge for custom test', ui.hasAutoExam);
    check('topics shows Undo on auto row', ui.hasUndo);
    check('topics shows memory outcome with cards/grades', ui.hasMemoryOutcome);
    check('topics shows custom-test attempt outcome', ui.hasCtOutcome);
    check('topics no percent', ui.noPercent);
    check('topics no strength score', ui.noStrength);

    // Mobile width: no horizontal overflow in topics history
    await page.setViewport({ width: 390, height: 800 });
    await delay(200);
    const overflow = await page.evaluate(() => {
      const el = document.querySelector('#topicsList');
      if (!el) return { ok: false, reason: 'no list' };
      const sw = el.scrollWidth;
      const cw = el.clientWidth;
      return { ok: sw <= cw + 2, sw, cw };
    });
    check('topics history no horizontal overflow on mobile width', overflow.ok, JSON.stringify(overflow));

    const unexpected = pageErrors.filter((msg) =>
      !msg.includes('favicon') && !msg.includes('Failed to load resource')
    );
    check('no unexpected page errors', unexpected.length === 0, unexpected.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(`\n=== e2e_topics_maintenance_slice2: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => { console.error(err); process.exit(1); });
