// tests/e2e_tracker.mjs — real-browser end-to-end test of the Tracker
// boundary column with the *actual* app (index.html + db.js + trackerTool).
//
// Requires a Chrome/Chromium binary + puppeteer-core (both present on this
// machine). Serves the repo over HTTP, seeds the real IndexedDB with a Maths
// subject + sittings and the real localStorage boundary cache, opens the
// Tracker exactly like src/main.js does, and asserts the RENDERED badges.
//
//   node tests/e2e_tracker.mjs            # offline path (cached boundaries)
//   LIVE=1 node tests/e2e_tracker.mjs     # + live refetch of Pearson Jun 2024
//                                          #   original source → assert the real
//                                          #   parser reproduces the OFFICIAL
//                                          #   full table (197/167/137/105/73/42/26)

import puppeteer from "puppeteer-core";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, normalize } from "node:path";

const ROOT = normalize(join(new URL(import.meta.url).pathname, "..", ".."));
const LIVE = process.env.LIVE === "1";

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript",
  ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml",
  ".png": "image/png", ".ico": "image/x-icon", ".js.gz": "text/javascript",
  ".mjs.gz": "text/javascript", ".woff2": "font/woff2",
  ".xlsx": "application/octet-stream", ".pdf": "application/pdf"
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

const SUBJECT_TABLES = {
  2024: [{
    code: "1MA1", title: "Mathematics (Higher)", tier: "H", maxMark: 240,
    grades: { 9: 197, 8: 167, 7: 137, 6: 105, 5: 73, 4: 42, 3: 26, U: 0 },
    gradesInOrder: ["9", "8", "7", "6", "5", "4", "3", "U"],
    papers: [
      { label: "Paper 1", maxMark: 80 }, { label: "Paper 2", maxMark: 80 }, { label: "Paper 3", maxMark: 80 }
    ]
  }],
  2025: [{
    code: "1MA1", title: "Mathematics (Higher)", tier: "H", maxMark: 240,
    grades: { 9: 217, 8: 186, 7: 156, 6: 121, 5: 87, 4: 53, 3: 36, U: 0 },
    gradesInOrder: ["9", "8", "7", "6", "5", "4", "3", "U"],
    papers: [
      { label: "Paper 1", maxMark: 80 }, { label: "Paper 2", maxMark: 80 }, { label: "Paper 3", maxMark: 80 }
    ]
  }]
};

// Deliberate cross-board tie: English Literature exists as AQA 8702 AND OCR
// J352, so "English Literature" with no board must resolve as AMBIGUOUS — the
// honesty rule forbids picking one by cache richness.
const ENGLISH_AQA = [{
  code: "8702", title: "English Literature", tier: "", maxMark: 160,
  grades: { 9: 135, 8: 125, 7: 113, 6: 101, 5: 89, 4: 78, 3: 63, 2: 48, 1: 33, U: 0 },
  gradesInOrder: ["9", "8", "7", "6", "5", "4", "3", "2", "1", "U"]
}];
const ENGLISH_OCR = [{
  code: "J352", title: "English Literature", tier: "", maxMark: 160,
  grades: { 9: 128, 8: 118, 7: 108, 6: 98, 5: 88, 4: 76, 3: 60, 2: 45, 1: 30, U: 0 },
  gradesInOrder: ["9", "8", "7", "6", "5", "4", "3", "2", "1", "U"]
}];

const SEEDS = {
  nodes: [
    {
      id: "subject-maths", type: "subject", subject: "Maths", name: "Maths",
      examBoard: "Pearson (Edexcel)", qualification: "GCSE",
      officialCourse: { board: "Pearson (Edexcel)", qual: "GCSE", code: "1MA1", name: "Mathematics (Higher)", tier: "H" },
      createdAt: Date.now(), updatedAt: Date.now()
    },
    {
      id: "subject-english", type: "subject", subject: "English Literature", name: "English Literature",
      examBoard: "", qualification: "GCSE",
      createdAt: Date.now(), updatedAt: Date.now()
    },
    {
      id: "sit-2024", type: "pastpaper", subject: "Maths", year: 2024, series: "June",
      results: [{ paper: "Paper 1", score: 72, maxMarks: 80 }],
      createdAt: Date.now(), updatedAt: Date.now()
    },
    {
      id: "sit-2025", type: "pastpaper", subject: "Maths", year: 2025, series: "June",
      results: [{ paper: "Paper 1", score: 75, maxMarks: 80 }],
      createdAt: Date.now(), updatedAt: Date.now()
    },
    {
      id: "sit-undated", type: "pastpaper", subject: "Maths", year: null, series: "",
      results: [{ paper: "Paper 1", score: 60, maxMarks: 80 }],
      createdAt: Date.now(), updatedAt: Date.now()
    },
    {
      id: "sit-english", type: "pastpaper", subject: "English Literature", year: 2024, series: "June",
      results: [{ paper: "Paper 1", score: 42, maxMarks: 80 }],
      createdAt: Date.now(), updatedAt: Date.now()
    }
  ],
  tables: SUBJECT_TABLES,
  english: { aqa: ENGLISH_AQA, ocr: ENGLISH_OCR }
};

const escapeHtml = (s) =>
  String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const OPEN_TRACKER = `
  (async () => {
    const db = await import("/src/db.js");
    await db.initDB();
    const { initTrackerTool } = await import("/src/tools/trackerTool.js");
    const esc = (s) => String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const tc = document.getElementById("toolContainer");
    tc.innerHTML = await fetch("./tools/tracker.html").then((r) => r.text());
    initTrackerTool({
      getAllNodes: db.getAllNodes,
      addNode: db.addNode,
      addNodes: db.addNodes,
      deleteNode: db.deleteNode,
      getSubjects: db.getSubjects,
      getAllExamQuestions: db.getAllExamQuestions,
      getAllExamAttempts: db.getAllExamAttempts,
      getAllExamPapers: db.getAllExamPapers,
      getAllErrorLogEntries: db.getAllErrorLogEntries,
      getAllTopics: db.getAllTopics,
      escapeHtml: esc
    }, { subject: "Maths" });
  })();
`;

await new Promise((r) => server.listen(8765, r));

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"]
});

try {
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  // Network-gate injected on every document: block external fetches only while
  // the harness has set localStorage e2e:netblock=1 (real network otherwise).
  await page.evaluateOnNewDocument(() => {
    const orig = window.fetch;
    window.fetch = (url, opts) => {
      let blocked = false;
      try { blocked = localStorage.getItem("e2e:netblock") === "1"; } catch {}
      if (!blocked) return orig(url, opts);
      let u = null;
      try { u = new URL(url, location.href); } catch { u = null; }
      if (u && u.origin === location.origin) return orig(url, opts);
      return Promise.resolve(new Response("", { status: 404 }));
    };
  });
    await page.goto("http://localhost:8765/index.html", { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => document.querySelector("#toolContainer") !== null, { timeout: 15000 });

    // ---- seed the REAL app storage through its OWN write paths ----
    // (gradeBoundaries keeps an in-memory mirror and flushes over localStorage
    // on pagehide, so hand-writing the key gets clobbered — we must go through
    // createBoundaryCacheStore().setCachedSubjects + flushBoundaryCache.)
    await page.evaluate(async (seed) => {
      const db = await import("/src/db.js");
      await db.initDB();
      try { await db.clearNodes(); } catch {}
      try { await db.clearQuotes(); } catch {}
      for (const n of seed.nodes) {
        try { await db.addNode(n); } catch {}
      }
      const gb = await import("/src/tools/gradeBoundaries.js");
      const store = gb.createBoundaryCacheStore();
      store.setCachedSubjects("pearson", "gcse", { month: "JUN", year: 2024, label: "June 2024" }, seed.tables["2024"]);
      store.setCachedSubjects("pearson", "gcse", { month: "JUN", year: 2025, label: "June 2025" }, seed.tables["2025"]);
      store.setCachedSubjects("aqa", "gcse", { month: "JUN", year: 2024, label: "June 2024" }, seed.english.aqa);
      store.setCachedSubjects("ocr", "gcse", { month: "JUN", year: 2024, label: "June 2024" }, seed.english.ocr);
      gb.flushBoundaryCache();
      localStorage.setItem("nn-last-activity", "null");
    }, SEEDS);

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelector("#toolContainer") !== null, { timeout: 15000 });

  // ---- open the Tracker exactly like src/main.js openTool('tracker') ----
  await page.evaluate(OPEN_TRACKER);

  await page.waitForSelector(".row-main", { timeout: 15000 });
  await page.waitForSelector(".row-main .bnd", { timeout: 15000 });

  // ---- render-time assertions ----
  const rows = await page.$$eval(".row-main", (rows) =>
    rows.map((row) => {
      const subj = row.querySelector(".sit-subject");
      const badges = [...row.querySelectorAll(".col-boundary .bnd")];
      return {
        subject: subj ? subj.textContent.trim() : "",
        badges: badges.map((b) => ({ text: b.textContent.trim(), cls: b.className.trim() })),
        session: row.querySelector(".sit-session") ? row.querySelector(".sit-session").textContent.trim() : ""
      };
    })
  );
  const bySubject = Object.fromEntries(rows.map((r, i) => ["row" + i, r]));
  const allBnd = rows.flatMap((r) => r.badges.map((b) => b.text));

  check("table renders 3 focused sittings", rows.length === 3, JSON.stringify(rows));
  check("2024 row renders official 197", allBnd.some((b) => b.includes("9 ≥ 197")),
    "badges=" + JSON.stringify(allBnd));
  check("2025 row renders official 217", allBnd.some((b) => b.includes("9 ≥ 217")),
    "badges=" + JSON.stringify(allBnd));
  // Default display is the highest classified grade only. Customise is
  // opt-in, so no middle/lower grades should appear until the user picks them.
  check("default boundary shows only the highest grade",
    rows.some((r) =>
      r.badges.length === 1 &&
      r.badges[0].text.includes("9 ≥ 197")),
    JSON.stringify(rows.map((r) => r.badges.map((b) => b.text))));
  const achievedCells = await page.$$eval(".row-main", (rows) =>
    rows.map((row) => ({
      grade: row.querySelector(".col-achieved .head-grade")?.textContent.trim() || "",
      mixedIntoPapers: !!row.querySelector(".col-papers .head-grade")
    })));
  check("achieved grade has its own column",
    achievedCells.some((r) => r.grade.length > 0),
    JSON.stringify(achievedCells));
  check("paper marks column no longer mixes in the achieved grade",
    achievedCells.every((r) => !r.mixedIntoPapers),
    JSON.stringify(achievedCells));
  const projected = rows.find((r) => r.session === "") ||
    rows.find((r) => r.badges.some((b) => b.cls.includes("bnd-proj")));
  check("undated row labelled projected (bnd-proj)",
    !!projected && projected.badges.some((b) => b.cls.includes("bnd-proj")),
    JSON.stringify(rows));

  const ambigResult = await page.evaluate(async () => {
    const gb = await import("/src/tools/gradeBoundaries.js");
    const res = gb.resolveTrackedCourse(gb.loadBoundaryCache(), { title: "English Literature" });
    return {
      ambiguous: res && res.ambiguous ? true : false,
      boards: (res && res.candidates ? res.candidates : []).map((c) => c.board).sort(),
      length: res && res.candidates ? res.candidates.length : 0
    };
  });
  check("resolver reports true ambiguity (AQA + OCR, never cache-rich pick)",
    ambigResult.ambiguous && ambigResult.length === 2 && JSON.stringify(ambigResult.boards) === JSON.stringify(["aqa", "ocr"]),
    JSON.stringify(ambigResult));

  // open the customise popover, then check the per-year preview groups
  await page.evaluate(() => {
    const btn = document.getElementById("trackerCustomiseBtn");
    if (btn) btn.click();
  });
  await page.waitForFunction(() => {
    const pop = document.getElementById("trackerCustomisePop");
    return pop && !pop.hidden && document.querySelector("#trackerBoundaryPreview .tracker-cus-preview-key");
  }, { timeout: 10000 }).catch(() => {});
  const preview = await page.$$eval("#trackerBoundaryPreview .tracker-cus-preview-key", (els) => els.map((e) => e.textContent.trim()));
  if (!preview.length) {
    const dumpPop = await page.evaluate(() =>
      document.getElementById("trackerBoundaryPreview") ? document.getElementById("trackerBoundaryPreview").textContent.trim().slice(0, 200) : "(no preview el)");
    console.log("  (preview debug)", JSON.stringify(dumpPop));
  }
  check("preview lists June 2025 group", preview.some((t) => t.includes("2025")), JSON.stringify(preview));
  check("preview lists June 2024 group", preview.some((t) => t.includes("2024")), JSON.stringify(preview));
  const previewText = await page.$eval("#trackerBoundaryPreview", (el) =>
    el.textContent.replace(/\s+/g, " ").trim());
  check("customise preview defaults to the highest grade only",
    previewText.includes("9 ≥ 197") &&
      previewText.includes("9 ≥ 217") &&
      !previewText.includes("6 ≥ 105") &&
      !previewText.includes("3 ≥ 26"),
    previewText);

  // The picker must drive the rendered Boundary column, not just the preview.
  const boundaryBadges = () => page.$$eval(".row-main .col-boundary .bnd", (els) =>
    els.map((e) => e.textContent.trim()));
  await page.$eval('#trackerBoundaryChips .tracker-grade-chip[data-g="6"]', (el) => el.click());
  await page.waitForFunction(() => {
    const badges = [...document.querySelectorAll(".row-main .col-boundary .bnd")]
      .map((e) => e.textContent.trim());
    return badges.length > 0 && badges.every((t) => t.startsWith("6 ≥"));
  }, { timeout: 5000 });
  const picked = await boundaryBadges();
  check("customise picker shows exactly the selected grade",
    picked.length > 0 && picked.every((t) => t.startsWith("6 ≥")) &&
      picked.some((t) => t.includes("6 ≥ 105")),
    JSON.stringify(picked));

  await page.$eval('#trackerBoundaryChips .tracker-grade-chip[data-g="6"]', (el) => el.click());
  await page.waitForFunction(() => {
    const badges = [...document.querySelectorAll(".row-main .col-boundary .bnd")]
      .map((e) => e.textContent.trim());
    return badges.some((t) => t.includes("9 ≥ 197")) &&
      !badges.some((t) => t.includes("6 ≥ 105"));
  }, { timeout: 5000 });
  const unpicked = await boundaryBadges();
  check("clearing the picker restores the highest-grade default",
    unpicked.some((t) => t.includes("9 ≥ 197")) &&
      !unpicked.some((t) => t.includes("6 ≥ 105")),
    JSON.stringify(unpicked));

  // ---- Phase D-3: confirmed course auto-suggests its discovered papers ----
  // (Only meaningful while a confirmed subject is focused: the Add action
  // pre-fills the paper list printed by the fetched pack of that course.)
  await page.evaluate(() => {
    const btn = document.getElementById("trackerAddBtn");
    if (btn) btn.click();
  });
  await page.waitForSelector("#trackerModal.open", { timeout: 10000 });
  const suggested = await page.$$eval("#trackerSlotList .tracker-slot-editor", (els) =>
    els.map((e) => ({
      paper: e.querySelector(".tracker-slot-paper").value.trim(),
      max: e.querySelector(".tracker-att-max").value.trim()
    }))
  );
  check("confirmed course auto-suggests its 3 discovered papers (max 80)",
    suggested.length === 3 &&
      suggested.every((s) => s.max === "80") &&
      JSON.stringify(suggested.map((s) => s.paper)) === JSON.stringify(["Paper 1", "Paper 2", "Paper 3"]),
    JSON.stringify(suggested));

  // ---- Phase D: sittings reference courseId + seriesId; ambiguity stays
  // literal. Re-open WITHOUT a focused subject so every subject column and
  // row is visible (the Maths-focused view above hides the subject column).
  await page.evaluate(async () => {
    const db = await import("/src/db.js");
    await db.initDB();
    const { initTrackerTool } = await import("/src/tools/trackerTool.js");
    const esc = (s) => String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const tc = document.getElementById("toolContainer");
    tc.innerHTML = await fetch("./tools/tracker.html").then((r) => r.text());
    initTrackerTool({
      getAllNodes: db.getAllNodes, addNode: db.addNode, addNodes: db.addNodes,
      deleteNode: db.deleteNode, getSubjects: db.getSubjects,
      getAllExamQuestions: db.getAllExamQuestions, getAllExamAttempts: db.getAllExamAttempts,
      getAllExamPapers: db.getAllExamPapers, getAllErrorLogEntries: db.getAllErrorLogEntries,
      getAllTopics: db.getAllTopics, escapeHtml: esc
    }, {});
  });
  await page.waitForSelector(".row-main", { timeout: 15000 });
  const rowMeta = await page.$$eval(".row-main", (rows) =>
    rows.map((r) => ({
      subject: r.querySelector(".sit-subject") ? r.querySelector(".sit-subject").textContent.trim() : "",
      courseId: r.dataset.courseId,
      seriesId: r.dataset.seriesId,
      badges: [...r.querySelectorAll(".col-boundary .bnd")].map((b) => b.textContent.trim())
    }))
  );
  const m2024row = rowMeta.find((r) => r.subject === "Maths" && r.seriesId === "JUN-2024");
  const mUndatedRow = rowMeta.find((r) => r.subject === "Maths" && r.seriesId === "");
  const englishRow = rowMeta.find((r) => r.subject === "English Literature");
  check("table shows all 4 sittings (showAll)", rowMeta.length === 4, JSON.stringify(rowMeta));
  check("Maths 2024 sitting references canonical courseId",
    !!m2024row && m2024row.courseId === "pearson:gcse:1MA1:H", JSON.stringify(rowMeta));
  check("Maths 2024 sitting references canonical seriesId",
    !!m2024row && m2024row.seriesId === "JUN-2024", JSON.stringify(rowMeta));
  check("undated sitting has a courseId but no seriesId",
    !!mUndatedRow && mUndatedRow.courseId === "pearson:gcse:1MA1:H" && mUndatedRow.seriesId === "",
    JSON.stringify(rowMeta));
  check("ambiguous English Literature row has NO guessed courseId",
    !!englishRow && englishRow.courseId === "" && englishRow.seriesId === "JUN-2024", JSON.stringify(rowMeta));
  check("ambiguous English Literature row never fabricates a boundary number",
    !!englishRow && !englishRow.badges.some((b) => /≥\s*\d+/.test(b)), JSON.stringify(englishRow));

  // ---- Scraper tool: boots and qualifies from the adapter vocabulary ----
  await page.evaluate(async () => {
    const db = await import("/src/db.js");
    await db.initDB();
    const { initScraperTool } = await import("/src/tools/scraperTool.js");
    const esc = (s) => String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const tc = document.getElementById("toolContainer");
    tc.innerHTML = await fetch("./tools/scraper.html").then((r) => r.text());
    initScraperTool({ getAllNodes: db.getAllNodes, escapeHtml: esc }, {});
  });
  await page.waitForSelector("#scraperDiag", { timeout: 10000 });
  const scraper = await page.evaluate(() => {
    const quals = () =>
      [...document.getElementById("scraperQual").options].map((o) => o.value);
    const aqa = quals();
    document.getElementById("scraperBoard").value = "pearson";
    document.getElementById("scraperBoard").dispatchEvent(new Event("change"));
    const pearson = quals();
    const diag = document.getElementById("scraperDiag").textContent;
    return { aqa, pearson, diag, hasForce: !!document.getElementById("scraperForceBtn") };
  });
  check("scraper boots with force-refetch button", scraper.hasForce);
  const norm = (a) => a.map((v) => v.toLowerCase()).sort();
  check("AQA qual options from adapter (gcse+alevel+as)", JSON.stringify(norm(scraper.aqa)) === JSON.stringify(["alevel", "as", "gcse"]), JSON.stringify(scraper.aqa));
  check("Pearson qual options drop AS (adapter declares no AS)",
    norm(scraper.pearson).includes("gcse") && norm(scraper.pearson).includes("alevel") && !norm(scraper.pearson).includes("as"),
    JSON.stringify(scraper.pearson));
  check("scraper diagnostics name the adapter", /adapter: pearson/.test(scraper.diag), JSON.stringify(scraper.diag));

  // ---- baseline honesty re-check without a cache entry (2022 must be a dash)
  // While the gate is lowered, external fetches 404, so the warm flight can't
  // secretly fill 2022 from the live web; cached series must still render.
  await page.evaluate(() => { localStorage.setItem("e2e:netblock", "1"); });
  await page.evaluate(async () => {
    const db = await import("/src/db.js");
    await db.initDB();
    await db.addNode({
      id: "sit-2022", type: "pastpaper", subject: "Maths", year: 2022, series: "November",
      results: [{ paper: "Paper 1", score: 70, maxMarks: 80 }],
      createdAt: Date.now(), updatedAt: Date.now()
    });
  });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.evaluate(OPEN_TRACKER);
  await page.waitForSelector(".row-main .bnd", { timeout: 15000 });
  const rows2 = await page.$$eval(".row-main", (rows) =>
    rows.map((row) => ({
      session: row.querySelector(".sit-session") ? row.querySelector(".sit-session").textContent.trim() : "",
      badges: [...row.querySelectorAll(".col-boundary .bnd")].map((b) => b.textContent.trim())
    }))
  );
  const flat2 = rows2.flatMap((r) => r.badges);
  const r2022 = rows2.find((r) => r.session.includes("2022"));
  check("2022 sitting stays unavailable or pending without a guessed number",
    !!r2022 && !r2022.badges.some((b) => /[≥>]\s*\d+/.test(b))
      && r2022.badges.some((b) => /fetching|—|–|unavailable/i.test(b)),
    JSON.stringify(r2022));
  check("cached 2024 still official 197 under network block", flat2.some((b) => b.includes("9 ≥ 197")), JSON.stringify(flat2));
  await page.evaluate(() => { localStorage.removeItem("e2e:netblock"); });

  // ---- Tracker Progress view: read-only derived model from exam attempts + Error Log ----
  await page.evaluate(async () => {
    const db = await import("/src/db.js");
    await db.initDB();
    const paper = await db.addExamPaper({
      id: "progress-paper-1", examBoard: "AQA", qualification: "A-Level",
      subject: "Biology", year: 2024, series: "June", paper: "Paper 1"
    });
    const q1 = await db.addExamQuestion({
      id: "progress-q1", text: "Explain osmosis", marks: 4, markScheme: "ms",
      paperId: paper.id, topicIds: ["progress-t1"], priorExposure: "unseen"
    });
    const q2 = await db.addExamQuestion({
      id: "progress-q2", text: "Calculate rate", marks: 6, markScheme: "ms",
      paperId: paper.id, topicIds: ["progress-t1"], priorExposure: "unseen"
    });
    await db.addExamAttempt({
      id: "progress-a1", questionId: q1.id, availableMarks: 4, awardedMarks: 2,
      partResults: [], answer: "", attemptedAt: 1000, startedAt: 1000, answeredAt: 61000, markedAt: 61000
    });
    await db.addExamAttempt({
      id: "progress-a2", questionId: q1.id, availableMarks: 4, awardedMarks: null,
      partResults: [], answer: "", attemptedAt: 2000
    });
    await db.addErrorLogEntry({
      id: "progress-e1", category: "K", explanation: "Confused water potential",
      source: { type: "examAttempt", attemptId: "progress-a1", questionId: q1.id, label: "Exam Questions" }
    });
    await db.addErrorLogEntry({
      id: "progress-e2", category: "Q", explanation: "Misread manual note"
    });
    if (typeof window.__neuronetOpenTool !== "function") {
      throw new Error("App tool loader unavailable");
    }
    const stale = document.getElementById("trackerTool");
    if (stale) stale.dataset.e2eStale = "1";
    window.__neuronetOpenTool("tracker", {});
  });
  await page.waitForFunction(() => {
    const tool = document.getElementById("trackerTool");
    return !!tool && !tool.dataset.e2eStale && !!document.querySelector(".row-main");
  }, { timeout: 15000 });
  await page.$eval("#trackerProgressBtn", (el) => el.click());
  await page.waitForSelector(".tracker-progress-q", { timeout: 10000 });
  const progress = await page.evaluate(() => {
    const text = (id) => document.getElementById(id)?.textContent.replace(/\s+/g, " ").trim() || "";
    return {
      summary: text("trackerProgressSummary"),
      errorMeta: text("trackerProgressErrorMeta"),
      errorRows: [...document.querySelectorAll(".tracker-progress-error-row")].map((row) => ({
        name: row.querySelector(".name")?.textContent.trim() || "",
        count: row.querySelector(".count")?.textContent.trim() || ""
      })),
      tiles: [...document.querySelectorAll(".tracker-progress-q")].map((tile) => ({
        cls: tile.className,
        text: tile.textContent.replace(/\s+/g, " ").trim(),
        aria: tile.getAttribute("aria-label") || ""
      })),
      insights: [...document.querySelectorAll(".tracker-progress-insight")].map((el) => el.textContent.replace(/\s+/g, " ").trim()),
      overflow: (() => {
        const view = document.getElementById("trackerProgress");
        const heatmap = document.getElementById("trackerProgressHeatmap");
        return {
          view: view.scrollWidth - view.clientWidth,
          heatmap: heatmap.scrollWidth - heatmap.clientWidth
        };
      })()
    };
  });
  const q1Tile = progress.tiles.find((t) => t.text.includes("Explain osmosis"));
  const q2Tile = progress.tiles.find((t) => t.text.includes("Calculate rate"));
  check("Progress summary shows unique coverage", progress.summary.includes("1/2 (50%)"), progress.summary);
  check("Progress summary keeps unmarked distinct from 0",
    progress.summary.includes("2 total · 1 marked · 1 unmarked"), progress.summary);
  check("Progress error summary separates linked and unlinked",
    progress.errorMeta.includes("2 total · 1 linked to exam attempts · 1 not linked to exam attempts"), progress.errorMeta);
  check("Progress error breakdown shows taxonomy categories",
    progress.errorRows.some((r) => r.name.startsWith("K") && r.count === "1") &&
      progress.errorRows.some((r) => r.name.startsWith("Q") && r.count === "1"),
    JSON.stringify(progress.errorRows));
  check("Progress heatmap shows below-60 band with numeric score and error count",
    !!q1Tile && q1Tile.cls.includes("band-below_60") &&
      q1Tile.text.includes("50% (2/4)") && q1Tile.text.includes("1 error"),
    JSON.stringify(q1Tile));
  check("Progress heatmap shows unattempted band",
    !!q2Tile && q2Tile.cls.includes("band-unattempted") && q2Tile.text.includes("Not attempted"),
    JSON.stringify(q2Tile));
  check("Progress tiles expose accessible descriptions", !!q1Tile && /Latest marked 50%/.test(q1Tile.aria));
  check("Progress insights are factual next steps", progress.insights.length > 0 &&
    progress.insights.some((t) => /never attempted/i.test(t)));
  check("Progress desktop has no horizontal overflow",
    progress.overflow.view <= 1 && progress.overflow.heatmap <= 1, JSON.stringify(progress.overflow));

  const viewSwitch = await page.evaluate(async () => {
    document.getElementById("trackerPapersBtn").click();
    const papersVisible = document.getElementById("trackerPapers").style.display !== "none";
    const progressHidden = document.getElementById("trackerProgress").style.display === "none";
    document.getElementById("trackerProgressBtn").click();
    await new Promise((r) => setTimeout(r, 50));
    return {
      papersVisible, progressHidden,
      progressVisibleAgain: document.getElementById("trackerProgress").style.display !== "none"
    };
  });
  check("Progress tab switches with Papers without breaking existing views",
    viewSwitch.papersVisible && viewSwitch.progressHidden && viewSwitch.progressVisibleAgain,
    JSON.stringify(viewSwitch));

  await page.setViewport({ width: 390, height: 844 });
  const mobileOverflow = await page.evaluate(() => {
    const view = document.getElementById("trackerProgress");
    const heatmap = document.getElementById("trackerProgressHeatmap");
    return {
      view: view.scrollWidth - view.clientWidth,
      heatmap: heatmap.scrollWidth - heatmap.clientWidth
    };
  });
  check("Progress mobile has no horizontal overflow",
    mobileOverflow.view <= 1 && mobileOverflow.heatmap <= 1, JSON.stringify(mobileOverflow));
  await page.setViewport({ width: 1280, height: 800 });

  const unexpectedErrors = pageErrors.filter((error) => !/AbortError/.test(error));
  check("no uncaught page errors during tracker/scraper/Progress smoke",
    unexpectedErrors.length === 0, JSON.stringify(unexpectedErrors));

  // ---- optional LIVE network verification: refetch Pearson June 2024 from
  // the official source and check the real parser reproduces the full official
  // 1MA1 Higher table (not just the top mark).
  if (LIVE) {
    console.log("LIVE: refetching Pearson GCSE June 2024 from official source...");
    await page.evaluate(async () => {
      const gb = await import("/src/tools/gradeBoundaries.js");
      const cache = gb.loadBoundaryCache();
      const key = Object.keys(cache.entries).find((k) => k.includes("2024"));
      if (key) delete cache.entries[key];
      gb.saveBoundaryCache(cache);
      gb.reloadBoundaryCache();
      try {
        await gb.ensureBoundarySeries("pearson", { id: "gcse" }, { month: "JUN", year: 2024, label: "June 2024" }, () => {});
      } catch (e) { window.__liveError = String(e); }
    });
    let live = null;
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      live = await page.evaluate(async () => {
        try {
          const gb = await import("/src/tools/gradeBoundaries.js");
          const entries = gb.loadBoundaryCache().entries || {};
          const entry = Object.values(entries).find((e) => e.series && e.series.year === 2024 && String(e.series.month).toUpperCase() === "JUN");
          if (!entry || !entry.subjects || !entry.subjects.length) return { state: "waiting" };
          const h = entry.subjects.find((s) => (s.tier || "").toUpperCase() === "H" || /higher/i.test(s.title || ""));
          return { state: "done", grades: h ? h.grades : null, error: window.__liveError || null };
        } catch (e) { return { state: "error", error: String(e) }; }
      });
      if (live.state === "done" || live.state === "error") break;
      await new Promise((r) => setTimeout(r, 1500));
    }
    // Official Pearson June 2024 1MA1 Higher (verified from the published PDF):
    // 9=197 8=167 7=137 6=105 5=73 4=42 3=26 (U=0). No grades 2/1 for Higher.
    const OFFICIAL_2024_H = { 9: 197, 8: 167, 7: 137, 6: 105, 5: 73, 4: 42, 3: 26, U: 0 };
    const parsed = live && live.state === "done" ? live.grades : null;
    const ok = parsed != null && Object.keys(OFFICIAL_2024_H).every(
      (g) => Number(parsed[String(g)]) === OFFICIAL_2024_H[g]);
    check("LIVE Pearson Jun 2024 refetch → real parser reproduces official table",
      ok, "live=" + JSON.stringify(live));
  }
} finally {
  await browser.close();
  server.close();
}

console.log(`\nE2E: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);