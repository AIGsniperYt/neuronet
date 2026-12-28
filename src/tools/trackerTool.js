import { transformRows } from "./trackerImport.js";
import { dialog } from "./dialog.js";
import { computeTrackerProgress, formatDurationMs, formatPct, formatAttemptShortDate } from "./trackerProgressModel.js";
// Frontier #18: the tracker speaks to ONE surface for everything examination
// related — the exam-data facade. It no longer imports gradeBoundaries.js and
// therefore knows nothing about Pearson URLs/PDFs/filenames/archives, AQA
// workbooks, OCR links, sweeps or any scraper. All of that lives behind
// ExamData (src/tools/examData/).
import { Exam } from "./examData/app.js";
import { planRequirements, REQUIREMENT_TYPES } from "./examData/scheduler.js";
import { parseCourseKey, courseKey, seriesId, monthFromWord, normalizeTitle, boardId, qualId } from "./examData/schema.js";
import { findSubjects, matchSubjects } from "./subjects.js";
import { diag } from "./diag.js";
import {
  qualificationForLevel,
  qualificationLabel,
  normalizeQualificationId,
  levelsConflict,
  subjectKeyMatches,
  subjectOptionLabel
} from "../subjectModel.js";

export function initTrackerTool(deps, context = {}) {
  const {
    getAllNodes, addNode, addNodes, deleteNode, getSubjects, setSubjectLevel, escapeHtml, activityToast,
    getAllExamQuestions, getAllExamAttempts, getAllExamPapers, getAllErrorLogEntries, getAllTopics
  } = deps;
  // ---- DOM refs ----
  const $ = (id) => document.getElementById(id);
  const el = {
    papersBtn: $("trackerPapersBtn"),
    statsBtn: $("trackerStatsBtn"),
    progressBtn: $("trackerProgressBtn"),
    exportBtn: $("trackerExportBtn"),
    importBtn: $("trackerImportBtn"),
    importFile: $("trackerImportFile"),

    papers: $("trackerPapers"),
    stats: $("trackerStats"),
    progress: $("trackerProgress"),
    progressSummary: $("trackerProgressSummary"),
    progressErrorMeta: $("trackerProgressErrorMeta"),
    progressErrorSummary: $("trackerProgressErrorSummary"),
    progressInsights: $("trackerProgressInsights"),
    progressHeatmap: $("trackerProgressHeatmap"),

    
    subjectList: $("trackerSubjectList"),
    addBtn: $("trackerAddBtn"),
    dropBtn: $("trackerDropBtn"),
    collapseBtn: $("trackerCollapseBtn"),
    paperGroups: $("trackerPaperGroups"),

    statsGrid: $("trackerStatsGrid"),

    modal: $("trackerModal"),
    modalOverlay: $("trackerModalOverlay"),
    modalClose: $("trackerModalClose"),
    modalTitle: $("trackerModalTitle"),
    formSubject: $("trackerFormSubject"),
    formYear: $("trackerFormYear"),
    formSeries: $("trackerFormSeries"),
    formNotes: $("trackerFormNotes"),
    saveBtn: $("trackerSaveBtn"),
    cancelBtn: $("trackerCancelBtn"),
    formMsg: $("trackerFormMsg"),

    colsBtn: $("trackerCustomiseBtn"),
    colsPop: $("trackerCustomisePop"),
    tableInfo: $("trackerTableInfo"),
    warmStatus: $("trackerWarmStatus"),
    boundaryChips: $("trackerBoundaryChips"),
    boundaryPreview: $("trackerBoundaryPreview"),
    boundaryNote: $("trackerBoundaryNote"),
    colList: $("trackerColList"),
    cusReset: $("trackerCusReset"),
    linkArea: $("trackerLinkArea"),
    linkPill: $("trackerLinkPill"),
    linkPop: $("trackerLinkPop"),
    linkFilter: $("trackerLinkFilter"),
    linkFilters: $("trackerLinkFilters"),
    linkList: $("trackerLinkList"),
    linkStatus: $("trackerLinkStatus"),
    unlinkBtn: $("trackerUnlinkBtn"),

    slotList: $("trackerSlotList"),
    addSlotBtn: $("trackerAddSlotBtn")
  };

  // ---- state ----
  let papers = [];
  let subjectRecords = [];
  const subjectIdFor = (key) => subjectRecords.find((record) => subjectKeyMatches(record.key, key))?.id || "";
  const recordFor = (subject) => subjectRecords.find((record) => subjectKeyMatches(record.key, subject)) || null;
  let subjectNodes = [];
  let boardsBySubject = {}; // subject -> examBoard (from subject nodes)
  let coursesBySubject = {}; // subject -> officially linked course { board, code, title, qual }
  let subjectMeta = {}; // subject -> { examBoard, qualification, code, level } for auto resolution
  const COL_DEFS = [
    { id: "boundary", label: "Boundary" },
    { id: "achieved", label: "Achieved grade" },
    { id: "sitting", label: "Sitting" },
    { id: "avg", label: "Average" }
  ];
  const COL_DEFAULTS = { boundary: true, achieved: true, sitting: true, avg: true };
  let cols = loadCols(); // visible table columns, persisted in localStorage
  let aimGrades = loadAim(); // subject -> boundary grade labels shown as thresholds in the Boundary column
  let chipTokens = new Set(); // toggled quick-filter chips in the link picker — level + board coexist
  let linkHint = null; // auto-suggested official course for the scoped subject (one-click link)
  let focusedSubject = context.subject || null;
  let editingId = null;
  let slotSeq = 0;
  const expandedNotes = new Set();

  function loadCols() {
    try {
      const raw = JSON.parse(localStorage.getItem("neuronet:trackerCols") || "{}");
      const out = { ...COL_DEFAULTS };
      for (const k of Object.keys(COL_DEFAULTS)) if (typeof raw[k] === "boolean") out[k] = raw[k];
      return out;
    } catch (e) { return { ...COL_DEFAULTS }; }
  }
  function saveCols() {
    try { localStorage.setItem("neuronet:trackerCols", JSON.stringify(cols)); } catch (e) {}
  }
  function loadAim() {
    try { return JSON.parse(localStorage.getItem("neuronet:trackerAim") || "{}"); }
    catch (e) { return {}; }
  }
  function saveAimGrades() {
    try { localStorage.setItem("neuronet:trackerAim", JSON.stringify(aimGrades)); } catch (e) {}
  }
  // The grade thresholds shown for a subject in the Boundary column. Labels are
  // picked from the fetched pack; empty = use the top grade only.
  function aimFor(subject) {
    const raw = (subject && Array.isArray(aimGrades[subject])) ? aimGrades[subject] : [];
    return Array.from(new Set(raw.map((label) => Exam.canonicalGradeKey(label)).filter(Boolean)));
  }

  function nowISO() { return new Date().toISOString(); }
  function pct(score, max) {
    if (!Number.isFinite(score) || !Number.isFinite(max) || max <= 0) return null;
    return Math.round((score / max) * 100);
  }
  function isLow(p) { return p !== null && p < 60; }

  // ---- persistence ----
  async function loadPapers() {
    const all = await getAllNodes();
    papers = (all || []).filter((n) => n && n.type === "pastpaper");
    return papers;
  }

  async function loadSubjects() {
    try {
      // Tracker keeps its exam metadata keyed by the qualified compatibility key.
      subjectRecords = (await getSubjects()) || [];
    } catch (e) {
      subjectRecords = [];
    }
    boardsBySubject = {};
    coursesBySubject = {};
    subjectMeta = {};
    subjectNodes = [];
    try {
      const all = (await getAllNodes()) || [];
      const recordByKey = new Map(subjectRecords.map((record) => [record.key.toLocaleLowerCase(), record]));
      for (const n of all) {
        if (!n || n.type !== "subject") continue;
        subjectNodes.push(n);
        const record = n.subjectId
          ? subjectRecords.find((r) => r.id === n.subjectId)
          : recordByKey.get(String(n.subject || n.name || "").trim().toLocaleLowerCase());
        // Older subject nodes may have a display `name` that differs from the
        // stable `subject` value stored on past-paper sittings. Index both
        // spellings so a valid official link is never lost at render, but only
        // claim a display name when it is not another subject's real key.
        const keyName = n.subject || record?.key || n.name;
        const level = record?.level || n.level || "";
        const levelQual = qualificationLabel(qualificationForLevel(level));
        const qualification = levelQual || n.qualification || "";
        const index = (name) => {
          if (!name) return;
          if (n.examBoard) boardsBySubject[name] = n.examBoard;
          if (n.officialCourse && n.officialCourse.code) coursesBySubject[name] = n.officialCourse;
          subjectMeta[name] = {
            examBoard: n.examBoard || "",
            qualification,
            code: (n.officialCourse && n.officialCourse.code) || "",
            level
          };
        };
        index(keyName);
        if (n.name && n.name !== keyName && !recordByKey.has(n.name.trim().toLocaleLowerCase()) && !subjectMeta[n.name]) index(n.name);
      }
    } catch (e) { /* ignore */ }
  }

  function findSubjectNode(subject) {
    if (!subject) return null;
    const record = recordFor(subject);
    if (record) {
      const byId = subjectNodes.find((n) => n.subjectId === record.id);
      if (byId) return byId;
    }
    return subjectNodes.find((n) => n.subject === subject)
      || subjectNodes.find((n) => n.name === subject)
      || null;
  }

  function levelFor(subject) {
    const record = recordFor(subject);
    if (record && record.level) return record.level;
    const node = findSubjectNode(subject);
    return (node && node.level) || (record && record.level) || "";
  }

  function qualificationIdFor(subject) {
    const fromLevel = qualificationForLevel(levelFor(subject));
    if (fromLevel) return fromLevel;
    const node = findSubjectNode(subject);
    return normalizeQualificationId(node && node.qualification);
  }

  function subjectLabelFor(subject) {
    const record = recordFor(subject);
    return record ? subjectOptionLabel(record) : (subject || "");
  }

  // Canonical identity keys for a sitting (Phase D): every stored sitting
  // references the course (board:qual:code:tier) and series (MONTH-YEAR) it
  // belongs to, when those are resolvable. Identity comes from the confirmed
  // course or a unique resolution — an ambiguous subject stays null rather than
  // guessing. These keys are written once at save time and read for import
  // dedupe, warm planning, and export.
  function annotateSitting(rec) {
    const out = { ...rec };
    if (out.subject) {
      const resolved = resolveCourse(out.subject);
      if (resolved && !out.courseId) out.courseId = courseKey(resolved) || null;
      if (out.courseId === undefined) out.courseId = null;
    }
    if (out.courseId === undefined) out.courseId = null;
    if (!out.seriesId) {
      const y = numberEq(out.year);
      out.seriesId = (y !== null && out.series) ? seriesId({ month: monthFromWord(out.series), year: y }) : null;
    }
    return out;
  }

  async function persist(paper) {
    const now = nowISO();
    const record = {
      ...annotateSitting(paper),
      type: "pastpaper",
      results: Array.isArray(paper.results) ? paper.results : [],
      createdAt: paper.createdAt || now,
      updatedAt: now
    };
    await addNode(record);
    await loadPapers();
    await loadSubjects();
    scheduleWarm();
  }

  async function persistMany(list) {
    const now = nowISO();
    const records = list.map((p) => ({
      ...annotateSitting(p),
      type: "pastpaper",
      results: Array.isArray(p.results) ? p.results : [],
      createdAt: p.createdAt || now,
      updatedAt: now
    }));
    await addNodes(records);
    await loadPapers();
    await loadSubjects();
    scheduleWarm();
  }

  async function removePaper(paper) {
    const label = `${paper.subject} ${paper.year ?? ""}${paper.series ? " (" + paper.series + ")" : ""}`.trim();
    const confirmed = await dialog.confirm(`Delete this sitting?\n\n${label}`, "Delete", "danger");
    if (!confirmed) return;
    if (!paper.id) paper.id = `paper-${crypto.randomUUID()}`;
    await deleteNode(paper.id);
    await loadPapers();
    scheduleWarm();
    renderPapers();
  }

  // ---- board editing (per subject) ----
  function boardFor(subject) {
    if (subject && boardsBySubject[subject]) return boardsBySubject[subject];
    const p = papers.find((x) => x.subject === subject && x.examBoard);
    return p ? p.examBoard : "";
  }

  // Level is the authority for qualification. A stored qualification only
  // supplies an answer when the subject has no level (legacy/pastoral data).
  function qualFor(subject) {
    const fromLevel = qualificationLabel(qualificationForLevel(levelFor(subject)));
    if (fromLevel) return fromLevel;
    const node = findSubjectNode(subject);
    return node ? (node.qualification || "") : "";
  }

  function subjectProjection(subject, fallbackQualification) {
    const record = recordFor(subject);
    const qualification = qualificationLabel(qualificationForLevel(record?.level || "")) || (fallbackQualification || "");
    return {
      subjectId: record?.id || subjectIdFor(subject),
      subject: record?.key || subject,
      name: record?.name || subject,
      level: record?.level || "",
      ...(qualification ? { qualification } : {})
    };
  }

  async function ensureSubjectMeta(subject, { examBoard, qualification }) {
    const name = (subject || "").trim();
    if (!name) return;
    const nodes = (await getAllNodes()) || [];
    const record = recordFor(name);
    const existing = findSubjectNode(name);
    const projection = subjectProjection(name, qualification);
    const patch = {};
    if (examBoard != null) patch.examBoard = examBoard.trim();
    if (qualification != null) patch.qualification = qualification.trim();
    if (existing) {
      await addNode({ ...existing, ...patch, ...projection, updatedAt: Date.now() });
    } else {
      await addNode({
        type: "subject", ...projection,
        examBoard: (examBoard || (record && record.examBoard) || "").trim(),
        customized: false, officialCourse: null,
        createdAt: Date.now(), updatedAt: Date.now()
      });
    }
    await loadSubjects();
    scheduleWarm();
  }

  async function setSubjectBoard(subject, board) {
    const name = (subject || "").trim();
    const b = (board || "").trim();
    if (!name) return;
    const nodes = (await getAllNodes()) || [];
    const existing = findSubjectNode(name);
    const projection = subjectProjection(name);
    if (existing) {
      await addNode({ ...existing, ...projection, examBoard: b, updatedAt: Date.now() });
    } else {
      await addNode({
        type: "subject", ...projection, examBoard: b,
        createdAt: Date.now(), updatedAt: Date.now()
      });
    }
    await loadSubjects();
    scheduleWarm();
    renderPapers();
  }

  // ---- auto grade boundaries ----
  // The official cached subject for a tracker subject. Never requires manual
  // linking: an explicit stored link wins (reconciled against the live cache
  // so stale/pre-fix Foundation links heal to the tier the course really is),
  // else we resolve it automatically from the subject's meta
  // (board/qualification/code) or by exact title match.
  // Resolution outcome for a subject: the resolved course plus an explosion
  // flag. Identity never resolves on cache richness: when the resolver reports
  // ambiguity (equal-score candidates, e.g. "Geography" across boards) we do
  // NOT pick one — the caller surfaces the candidate list and asks.
  function resolveSubjectMeta(subject) {
    const meta = subjectMeta[subject || ""] || {};
    const res = Exam.resolveCourse({
      board: meta.examBoard,
      qual: meta.qualification,
      title: subject,
      code: meta.code,
      tier: Exam.tierFromName(subject)
    });
    if (res && res.ambiguous) return { course: null, ambiguous: true, candidates: res.candidates || [] };
    return { course: res || null, ambiguous: false, candidates: [] };
  }

  // Informal subjects ("Maths", "Biology", "English Lang") often carry no stored
  // officialCourse, and the facade's own catalogue only knows what it has
  // already seen. So the live board catalogues are loaded once, up front, into
  // a synchronous lookup. resolveCourse() is called from the render path and
  // cannot become async without turning every row render into a promise.
  //
  // A tie is never resolved here: when two courses score equally the subject is
  // treated as unresolved and the existing ambiguity UI asks the user.
// Courses offered by the link picker and used to resolve informal subjects.
// Loaded once at startup, one board at a time, so a failure or slow response
// from one board never costs you the other's courses.
let subjectCatalogue = [];
async function loadSubjectCatalogues() {
  const boards = ["pearson", "aqa", "ocr"];
  const results = await Promise.allSettled(boards.map((b) => findSubjects({ board: b })));
  const merged = [];
  const failed = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled" && Array.isArray(r.value) && r.value.length) merged.push(...r.value);
    else failed.push(boards[i]);
  });
  // De-duplicate by canonical id; different boards can expose the same code.
  const seen = new Set();
  subjectCatalogue = merged.filter((s) => {
    if (!s || !s.code) return false;
    const id = `${s.board}|${s.qual}|${s.code}|${s.tier || "_"}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  }).map((s) => ({
    ...s,
    boardName: s.boardName || Exam.boardLabel(s.board),
    qualName: s.qualName || Exam.qualLabel(s.qual)
  }));
  if (failed.length) console.warn("[neuronet] subject catalogue unavailable for:", failed.join(", "));
  console.info(`[neuronet] subject catalogue: ${subjectCatalogue.length} courses from ${boards.length - failed.length}/${boards.length} boards`);
  return subjectCatalogue.length;
}

  function matchSubjectInCatalogue(name) {
    const courses = availableCourses();
    if (!name || !courses.length) return null;
    // A level is a hard qualification filter. Without it an A-Level "Biology"
    // can score against a GCSE Biology course and silently fetch GCSE numbers.
    const qual = qualificationIdFor(name);
    const ranked = matchSubjects(courses, name, qual ? { qual } : {});
    if (!ranked.length) return null;
    const top = ranked.filter((c) => c.score === ranked[0].score);
    if (top.length !== 1) return null; // ambiguous — surfaced by the caller, never guessed
    const hit = top[0];
    return { board: hit.board, qual: hit.qual, code: hit.code, tier: hit.tier || null, title: hit.title };
  }

  function resolveCourse(name) {
    if (!name) return null;
    const linked = coursesBySubject[name];
    if (linked && linked.code) {
      const healed = Exam.reconcile(linked, Exam.tierFromName(name));
      if (healed) return healed;
      return linked;
    }
    // Tolerant resolver: matches by code when known, else by normalized word
    // tokens with subject aliases ("Maths" → "Mathematics (Higher)", "Geography"
    // → "Geography B", "English Lit" → "English Literature"). Without this, an
    // unlinked "Maths"/"Geography" row resolves to null and the whole pipeline
    // (auto-warm fetch, grade chips, boundary badge) silently dead-ends even
    // after a successful pack acquisition. Ambiguity returns null here — an
    // unstable guess is worse than none, and the row UI points the user at the
    // picker.
    const res = resolveSubjectMeta(name);
    if (res.course) return res.course;
    // Last resort: the live board catalogues. This is what lets a bare
    // "Maths" or "Biology" subject reach the boundary engine without anyone
    // having to hand-link it first.
    return matchSubjectInCatalogue(name);
  }

  // Stored sittings carry the authoritative course identity. Prefer it over
  // re-resolving the display subject, because subject labels can be renamed,
  // localized, or absent from the current subject-node catalogue.
  function resolveSittingCourse(sitting) {
    const key = sitting && sitting.courseId;
    const parsed = key ? parseCourseKey(key) : null;
    if (parsed) return parsed;
    return sitting && sitting.subject ? resolveCourse(sitting.subject) : null;
  }

  // Most stored GCSE sittings predate series metadata. The official/default
  // GCSE session is June; use that same default for lookup and rendering when
  // the row is genuinely missing a series. An explicit November/etc. value is
  // always preserved.
  function boundarySeriesFor(sitting, course) {
    if (sitting && sitting.series) return sitting.series;
    const qual = course && (course.qual || course.qualification);
    return /gcse/i.test(String(qual || "")) ? "June" : null;
  }

  function resolveBoundaryTable(subject, year, series, cacheSrc) {
    if (/^(mock|specimen)$/i.test(String(series || "").trim())) {
      diag("R? ", "resolveBoundaryTable: skipped (mock/specimen)", { subject: subject, series: series });
      return null;
    }
    const course = subject ? resolveCourse(subject) : null;
    if (!course) {
      diag("R? ", "resolveBoundaryTable: NULL (no course resolved)", { subject: subject, year: year, series: series });
      return null;
    }
    const effectiveSeries = boundarySeriesFor({ series }, course);
    const decision = Exam.decisionFor(course, numberEq(year), effectiveSeries, {});
    const result = decision.hasTable ? Exam.normalizeTable(decision.table) : null;
    diag("R? ", "resolveBoundaryTable", { subject: subject, year: year, series: effectiveSeries, course: course.code + (course.tier ? "/" + course.tier : ""), hasTable: decision.hasTable, result: result ? "table" : "null" });
    return result;
  }

  // The ONE table a row renders from: live per-year decision, else the
  // sitting's stored snapshot — both run through the canonical normalizer so
  // every consumer reads canonical grade keys.
  function effectiveTable(sitting) {
    const live = resolveBoundaryTable(sitting.subject, numberEq(sitting.year), sitting.series);
    if (live) {
      diag("R? ", "effectiveTable: LIVE", { subject: sitting.subject, year: sitting.year, series: sitting.series, grades: live.gradesInOrder });
      return live;
    }
    const snapshot = Exam.normalizeTable(sitting && sitting.gradeBoundaries);
    diag("R? ", "effectiveTable: " + (snapshot ? "SNAPSHOT" : "NULL"), { subject: sitting.subject, year: sitting.year, series: sitting.series, snapshot: snapshot ? "present" : "absent" });
    return snapshot;
  }

  // Best-effort paper list for a subject: scan the merged index for any
  // boundary of this course that carries a component/paper list.
  function coursePapers(subject) {
    const course = subject ? resolveCourse(subject) : null;
    if (!course) return null;
    return Exam.papersFor(course) || null;
  }

  function topGradeOf(table) {
    const normalized = Exam.normalizeTable(table);
    const top = normalized && Array.isArray(normalized.gradesInOrder) ? normalized.gradesInOrder[0] : null;
    return top == null ? null : Exam.findGradeMark(normalized, top);
  }

  function boundsTooltip(gb) {
    const normalized = Exam.normalizeTable(gb);
    const lines = normalized.gradesInOrder.filter((g) => Number.isFinite(normalized.grades[g])).map((g) => `${g}: ${normalized.grades[g]}`);
    return `${gb.seriesLabel || "Grade boundaries"}` + (lines.length ? " · " + lines.join(", ") : "");
  }

  // Default Boundary-column answer when the user has not picked grades: the
  // highest classified grade only. The full table stays in the badge tooltip;
  // customise lets the user add or remove any grades they actually want.
  function defaultDisplayGrades(table) {
    const normalized = Exam.normalizeTable(table);
    if (!normalized) return [];
    const labels = (Array.isArray(normalized.gradesInOrder) && normalized.gradesInOrder.length
      ? normalized.gradesInOrder
      : Object.keys(normalized.grades || {}))
      .filter((g) => g && String(g).toUpperCase() !== "U" && Number.isFinite(normalized.grades[g]));
    return labels.length ? [labels[0]] : [];
  }

  function markForGrade(gb, label) {
    return Exam.findGradeMark(gb, label);
  }

  // Subject-level grade, NOT per-paper. Sums each paper's best-attempt raw total
  // and compares that aggregate against the whole-subject boundary table:
  //   - totalMax (sum of paper maxes) is compared to the subject maxMark. If they
  //     match, the grade is REAL. If papers are missing (totalMax < maxMark) the
  //     result is normalised to a percentage and reported as PROJECTED, not real.
  // Returns { grade, real, projected, answered, total, max } or null.
  function subjectGrade(sitting, gb) {
    if (!gb || !Array.isArray(gb.gradesInOrder) || !gb.gradesInOrder.length || !(gb.grades && typeof gb.grades === "object")) return null;
    if (!Number.isFinite(gb.maxMark) || gb.maxMark <= 0) return null;
    const rows = (sitting.results || []).map((r) => bestAttemptScore(r)).filter(Boolean);
    if (rows.length === 0) return null;
    const total = rows.reduce((m, b) => m + b.score, 0);
    const max = rows.reduce((m, b) => m + b.max, 0);
    if (max <= 0) return null;
    const real = Math.abs(max - gb.maxMark) <= 1;
    if (real) {
      const grade = Exam.scoreToGrade(gb.grades, gb.gradesInOrder, total);
      if (grade == null) return null;
      return { grade, real: true, projected: false, answered: rows.length, total, max, maxMark: gb.maxMark };
    }
    // incomplete — normalise both totals and boundary to percentage and project
    const pctScale = 100;
    const totalPct = (total / max) * pctScale;
    const boundPct = {};
    const boundOrder = [];
    for (const g of gb.gradesInOrder) {
      const m = gb.grades[g];
      if (!Number.isFinite(m)) continue;
      const scaled = (m / gb.maxMark) * pctScale;
      if (!boundPct[g]) { boundPct[g] = scaled; boundOrder.push(g); }
    }
    if (boundOrder.length === 0) return null;
    const grade = Exam.scoreToGrade(boundPct, boundOrder, totalPct);
    if (grade == null) return null;
    return { grade, real: false, projected: true, answered: rows.length, total, max, maxMark: gb.maxMark };
  }

  // Renders the subject-level grade badge. Explicitly labels projection so the
  // app never hypes a real grade that isn't earned yet.
  function subjectGradeChip(sitting, gb) {
    const sg = subjectGrade(sitting, gb);
    if (!sg) return "";
    if (sg.real) {
      return `<span class="head-grade real" title="Real subject grade (${escapeHtml(String(sg.answered))} paper(s) complete, totals ${sg.total}/${sg.maxMark})">${escapeHtml(sg.grade)}</span>`;
    }
    const totalPapers = gb && Array.isArray(gb.papers) && gb.papers.length ? gb.papers.length : null;
    const projected = `projected from ${sg.answered}${totalPapers ? "/" + totalPapers : ""} paper(s) \u2014 real once all papers are done`;
    return `<span class="head-grade proj" title="${escapeHtml(projected)}">${escapeHtml(sg.grade)} <em class="proj-label">proj</em></span>`;
  }

  // ---- table customise (persistent popover above the table) ----
  // The Boundary column shows the grade thresholds YOU want to aim for — picked
  // per subject from the fetched pack (the source of truth — the pack itself is
  // never edited here). Any number of grades: 9, 9+7, 9+4, 9+8+7, whatever.
  // Nothing picked = highest grade, while Customise can add any grades the
  // user wants without editing the fetched pack itself.
  function aimTable(subject) {
    const sitting = papers.find((p) => p.subject === subject && p.year != null);
    if (!sitting) return null;
    const model = Exam.getBoundaryDisplayModel({ sitting });
    return model.table || null;
  }
  function pickableGrades(subject) {
    const course = subject ? resolveCourse(subject) : null;
    const union = course ? Exam.gradeLabels(course) : [];
    const tableLabels = (() => {
      const t = aimTable(subject);
      if (!t) return [];
      const raw = Array.isArray(t.gradesInOrder) && t.gradesInOrder.length
        ? t.gradesInOrder
        : t.grades && typeof t.grades === "object" ? Object.keys(t.grades) : [];
      return raw.map((g) => Exam.canonicalGradeKey(g)).filter((g) => g && g !== "U");
    })();
    const seen = new Set();
    const out = [];
    for (const label of [...union, ...tableLabels]) {
      if (!label || label === "U" || seen.has(label)) continue;
      seen.add(label);
      out.push(label);
    }
    return out;
  }

  function renderBoundaryChips() {
    if (el.boundaryChips) el.boundaryChips.innerHTML = "";
    if (el.boundaryPreview) el.boundaryPreview.innerHTML = "";
    if (el.boundaryNote) el.boundaryNote.textContent = "";
    const s = Exam.status();
    const busy = s && (s.phase === "discovering" || s.phase === "fetching");
    diag("R? ", "renderBoundaryChips", { focusedSubject: focusedSubject, busy: busy, phase: s ? s.phase : null });
    if (!focusedSubject) {
      diag("R? ", "renderBoundaryChips: no focused subject", {});
      if (el.boundaryChips) el.boundaryChips.innerHTML = `<div class="tracker-cus-empty">Scope to one subject (sidebar) to pick the grades it aims for.</div>`;
      return;
    }
    const options = pickableGrades(focusedSubject);
    diag("R? ", "renderBoundaryChips pickableGrades", { focusedSubject: focusedSubject, options: options });
    if (!options.length) {
      // No usable boundaries for this subject yet. If the shared sweep (this
      // page's picker, the auto-warm, or the scraper tab) is running, tell the
      // user to wait instead of dead-ending with "go use another tool".
      if (busy) {
        const msg = sweepMessage(s) || "Fetching grade boundaries...";
        diag("R? ", "renderBoundaryChips: BUSY (fetching)", { focusedSubject: focusedSubject, msg: msg });
        if (el.boundaryChips) el.boundaryChips.innerHTML = `<div class="tracker-cus-empty"><span class="tracker-cus-busy-text">${escapeHtml(msg)}</span></div>`;
      } else {
        diag("R? ", "renderBoundaryChips: EMPTY (no boundaries, not busy)", { focusedSubject: focusedSubject });
        if (el.boundaryChips) el.boundaryChips.innerHTML = `<div class="tracker-cus-empty">No grade boundaries fetched for ${escapeHtml(focusedSubject)} yet &mdash; they'll be fetched in the background (or open the <b>Scraper</b> tool / link the official subject).</div>`;
      }
      return;
    }
    diag("R? ", "renderBoundaryChips: rendering chips", { focusedSubject: focusedSubject, options: options });
    const selected = aimFor(focusedSubject);
    el.boundaryChips.innerHTML = options.map((g) =>
      `<button type="button" class="tracker-chip tracker-grade-chip ${selected.includes(g) ? "active" : ""}" data-g="${escapeHtml(g)}" title="Toggle grade ${escapeHtml(g)}${selected.includes(g) ? " (shown)" : ""}">` +
      `<span class="bmark">${escapeHtml(g)}</span>` +
      `</button>`
    ).join("");
    renderBoundaryPreview(options, selected);
    if (el.boundaryNote) el.boundaryNote.textContent = "";
  }

  // Live thresholds for the aimed grades — the direct, visible response to a
  // chip click even when the table has no rows yet. Rendered PER SERIES through
  // the exact same per-year decision the rows render from, so the customise
  // picker shows year-faithful thresholds instead of one arbitrary any-year
  // table repeated for every grade and every year. Grades a given year's pack
  // doesn't carry (e.g. 9 on a Foundation row) are simply not listed for that
  // year.
  function renderBoundaryPreview(options, selected) {
    if (!el.boundaryPreview) return;
    const course = focusedSubject ? resolveCourse(focusedSubject) : null;
    if (!course) return;
    const selectedGrades = selected.length ? selected : null;
    // toTable is fed from the merged index's per-series boundary records (the
    // exact same repository the rows render through), so preview thresholds are
    // faithful to the pack that year — never an arbitrary any-year table.
    const toTable = (boundary, series) => Exam.normalizeTable({
      grades: boundary.grades || {},
      gradesInOrder: Array.isArray(boundary.gradesInOrder) ? boundary.gradesInOrder : [],
      maxMark: boundary.maxMark || null,
      papers: Array.isArray(boundary.papers) && boundary.papers.length ? boundary.papers : [],
      board: course.board,
      qual: course.qual,
      seriesLabel: series ? series.label : "Cached boundaries",
      seriesKey: series ? `${series.month}-${series.year}` : null,
      seriesYear: series && series.year != null ? Number(series.year) : null,
      seriesMonth: series ? String(series.month || "") : ""
    });
    const groups = [];
    for (const s of Exam.boundarySeries(course)) {
      const table = toTable(s.boundary, s.series);
      const grades = selectedGrades || defaultDisplayGrades(table);
      if (!grades.length) continue;
      const marks = grades.map((label) => {
        const mark = markForGrade(table, label);
        return mark != null ? `${escapeHtml(label)} &ge; <b>${escapeHtml(String(mark))}</b>` : null;
      }).filter(Boolean);
      if (!marks.length) continue;
      groups.push({ table, marks });
    }
    if (!groups.length) {
      // No per-series pack resolved (e.g. only a stored snapshot) — fall back to
      // the subject's best single table so the picker still answers.
      const table = aimTable(focusedSubject);
      if (!table) return;
      const grades = selectedGrades || defaultDisplayGrades(table);
      if (!grades.length) return;
      const marks = grades.map((label) => {
        const mark = markForGrade(table, label);
        return mark != null ? `${escapeHtml(label)} &ge; <b>${escapeHtml(String(mark))}</b>` : null;
      }).filter(Boolean);
      if (!marks.length) return;
      groups.push({ table, marks });
    }
    // Groups are sorted newest-year-first (Exam.boundarySeries), so duplicate
    // years are adjacent. When a year has more than one series (e.g. June +
    // November) label the groups with the month too.
    const yearCounts = new Map();
    for (const g of groups) {
      if (g.table.seriesYear == null) continue;
      yearCounts.set(g.table.seriesYear, (yearCounts.get(g.table.seriesYear) || 0) + 1);
    }
    const keyLabel = (table) => {
      const year = table.seriesYear;
      const count = yearCounts.get(year) || 0;
      if (table.seriesMonth && count > 1) {
        return `${String(table.seriesMonth).toUpperCase() === "JUN" ? "Jun" : "Nov"} ${year}`;
      }
      return table.seriesLabel || String(year != null ? year : "Cached");
    };
    const title = selected.length
      ? `Threshold per year fetched for this subject (shown in the Boundary column)`
      : `Highest grade (default) per year fetched for this subject`;
    el.boundaryPreview.innerHTML =
      `<div class="tracker-cus-preview-title">${escapeHtml(title)}</div>` +
      `<div class="tracker-cus-preview-row">` +
      groups.map(({ table, marks }, i) =>
        `<span class="tracker-cus-preview-group">` +
        `<span class="tracker-cus-preview-key" title="${escapeHtml(boundsTooltip(table))}">${escapeHtml(keyLabel(table))}</span>` +
        `<span class="tracker-cus-preview-grades">${marks.join('<span class="tracker-cus-preview-sep">·</span>')}</span>` +
        `<span class="tracker-cus-preview-sep">${i < groups.length - 1 ? "|" : ""}</span>` +
        `</span>`
      ).join("") +
      (selected.length ? `<span class="tracker-cus-preview-clear"><button type="button" class="tracker-cus-reset-mini" data-clear-aim>clear</button></span>` : "") +
      `</div>`;
    const clear = el.boundaryPreview.querySelector("[data-clear-aim]");
    if (clear) clear.addEventListener("click", () => {
      aimGrades = {};
      saveAimGrades();
      renderBoundaryChips();
      renderPapers();
    });
  }

  function renderColList() {
    if (!el.colList) return;
    el.colList.innerHTML = COL_DEFS.map((c) =>
      `<button type="button" class="tracker-col-toggle ${cols[c.id] ? "" : "off"}" data-col="${c.id}">` +
      `<span class="check">&#10003;</span><span>${c.label}</span></button>`
    ).join("");
  }

  function toggleAim(subject, label) {
    if (!subject) return;
    aimGrades = loadAim();
    const canonical = Exam.canonicalGradeKey(label);
    let list = (aimGrades[subject] || []).slice().map((item) => Exam.canonicalGradeKey(item)).filter(Boolean);
    const idx = list.indexOf(canonical);
    if (idx >= 0) list.splice(idx, 1);
    else list.push(canonical);
    aimGrades[subject] = Array.from(new Set(list));
    saveAimGrades();
    renderPapers();
  }

  // ---- link subject to an official course ----
  // Bound to the table bar's "Link subject" pill. Boundaries then auto-load from
  // the fetched pack; the auto-resolver also links by name when not explicit.
  function courseSummary(course) {
    if (!course) return "";
    const parts = [Exam.boardLabel(course.board), Exam.qualLabel(course.qual), course.code];
    return `${parts.filter(Boolean).join(" · ")}${course.title ? " — " + course.title : ""}`.trim();
  }

  function renderLinkArea() {
    if (!el.linkPill) return;
    const subject = focusedSubject;
    const course = subject ? coursesBySubject[subject] : null;
    linkHint = null;
    if (course && levelsConflict(levelFor(subject), course.qual)) {
      el.linkPill.innerHTML = `<button type="button" class="tracker-link-pill suggest" data-act="open" title="This subject's level does not match the linked course. Open to choose a matching course."><i class="fa-solid fa-triangle-exclamation"></i> Level mismatch — ${escapeHtml(courseSummary(course))}</button>`;
    } else if (course) {
      el.linkPill.innerHTML = `<button type="button" class="tracker-link-pill linked" data-act="open" title="${escapeHtml(courseSummary(course))}"><i class="fa-solid fa-link"></i> ${escapeHtml(courseSummary(course))}</button>`;
    } else {
      const res = subject && !coursesBySubject[subject] ? resolveSubjectMeta(subject) : { course: null, ambiguous: false, candidates: [] };
      linkHint = res.ambiguous ? null : res.course;
      if (res.ambiguous) {
        const n = res.candidates.length;
        el.linkPill.innerHTML = `<button type="button" class="tracker-link-pill suggest" data-act="ambiguity" title="${n} matched courses — choose the one that is yours.">Ambiguous (${n} courses) — choose yours</button>`;
      } else if (linkHint) {
        el.linkPill.innerHTML = `<button type="button" class="tracker-link-pill suggest" data-act="suggest" title="Matched from your fetched pack. Click to confirm.">Is this your course? ${escapeHtml(courseSummary(linkHint))}</button>`;
      } else {
        el.linkPill.innerHTML = `<button type="button" class="tracker-link-pill" data-act="open"><i class="fa-solid fa-link"></i> Link subject</button>`;
      }
    }
    const pill = el.linkPill.querySelector(".tracker-link-pill");
    if (pill) {
      pill.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pill.dataset.act === "suggest") {
          if (linkHint) applyOfficialCourse(subject, linkHint);
        } else {
          openLinkPicker(subject);
        }
      });
    }
  }

  function openLinkPicker(subject) {
    if (el.colsPop) el.colsPop.hidden = true;
    if (el.linkFilter) el.linkFilter.value = "";
    chipTokens.clear();
    // Scoped subject: default to its level so an A-Level subject starts on
    // A-Level courses instead of the GCSE-heavy mixed list. "All" clears it.
    const qual = qualificationIdFor(subject);
    if (qual === "aLevel") chipTokens.add("alevel");
    else if (qual === "gcse") chipTokens.add("gcse");
    else if (qual === "as") chipTokens.add("as");
    renderLinkPickerList();
    loadLinkPickerCourses();
    if (el.unlinkBtn) el.unlinkBtn.hidden = !(subject && coursesBySubject[subject]);
    if (el.linkPop) el.linkPop.hidden = false;
  }

  function closeLinkPicker() {
    if (el.linkPop) el.linkPop.hidden = true;
    clearLinkStatus();
  }

  // Populate the link picker with official subjects for EVERY exam board.
  // This is just the TRACKER's view onto the shared exam-data repository the
  // scraper and the auto-warm use. Cached series never re-fetch, dead series
  // aren't retried within the retry window, and a recently-completed sweep is
  // served as-is, so opening the picker never triggers a fresh fetch set.
  // Concurrent opens/queues collapse into one run.
  function loadLinkPickerCourses() {
    renderLinkPickerList();
    const already = availableCourses().length;
    if (subjectCatalogue.length > 0) {
      const total = availableCourses().length;
      showLinkStatusDone(`${total || already} official subjects ready — search to link.`);
      return;
    }
    // The verified catalogues are still loading. Keep anything already cached
    // visible, then repaint as the full board catalogues land.
    showLinkStatus("Fetching official subjects from AQA and Pearson...");
    if (already === 0 && el.linkList) {
      el.linkList.innerHTML = `<div class="tracker-course-empty">Fetching official subjects from AQA and Pearson...</div>`;
    }
    loadSubjectCatalogues().then((n) => {
      if (el.linkList && !el.linkPop?.hidden) renderLinkPickerList();
      if (n > 0) showLinkStatusDone(`${availableCourses().length} official subjects ready — search to link.`);
      else showLinkStatusDone("Could not reach the exam boards — close and reopen to retry.");
    });
  }

  // A human-readable line from the shared sweep status ("Fetching OCR GCSE June
  // 2025…", "3/12 series done, 1 failed…"), shown in the picker + customise.
  function sweepMessage(s) {
    if (!s) return "Waiting on grade-boundaries fetch...";
    if (s.phase === "discovering") return s.current && s.current.message
      ? `Scanning exam boards: ${s.current.message}`
      : "Scanning AQA, OCR and Pearson for the latest grade boundaries...";
    if (s.phase === "fetching") {
      const cur = s.current || {};
      const label = [Exam.boardLabel(cur.board), Exam.qualLabel(cur.qual), cur.seriesLabel].filter(Boolean).join(" ");
      const base = label ? `Fetching ${label}...` : "Fetching grade boundaries...";
      if (cur.message && !/^\s*fetching\s*/i.test(cur.message)) return `${base} ${cur.message}`;
      if (s.jobsTotal > 0) return `${base} (${s.jobsDone + s.jobsFailed}/${s.jobsTotal} series done)`;
      return base;
    }
    if (s.phase === "ready") {
      const failed = s.jobsFailed || 0;
      const note = failed ? ` — ${failed} series unavailable (will retry later)` : "";
      return `Grade-boundary cache ready${note}.`;
    }
    return "Checking grade-boundary cache...";
  }

  // Search strengthening: every whitespace token must match (order-independent),
  // and qual/board levels are NOT mutually exclusive — "chemistry aqa gcse" and
  // "a level" both work. Matches against title, code, board id/name, qual id/name.
  function normalizeSearch(raw) {
    return String(raw || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\ba level\b/g, "alevel")
      .replace(/\bas level\b/g, "as");
  }

  function courseTerms(c) {
    const set = new Set();
    const put = (...xs) => {
      for (const x of xs) {
        const t = String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (!t) continue;
        set.add(t);
        for (const part of t.split(/\s+/)) if (part) set.add(part);
      }
    };
    put(c.code);
    put(c.title);
    put(c.board, c.boardName);
    put(Exam.qualLabel(c.qual), c.qualName);
    const qualProbe = normalizeSearch(`${Exam.qualLabel(c.qual)} ${c.qualName || ""} ${c.qual || ""}`);
    if (qualProbe.includes("alevel")) { set.add("alevel"); set.add("a level"); }
    return set;
  }

  function matchesTokens(c, tokens) {
    if (tokens.length === 0) return true;
    const hay = courseTerms(c);
    return tokens.every((tok) => [...hay].some((h) => h.includes(tok)));
  }

  function queryTokens() {
    const typed = normalizeSearch(el.linkFilter ? el.linkFilter.value : "");
    const t = typed ? typed.split(/\s+/).filter(Boolean) : [];
    return [...new Set([...chipTokens, ...t])];
  }

  function chipForToken(tok) {
    if (tok === "alevel") return "alevel";
    if (tok === "as") return "as";
    if (tok === "gcse") return "gcse";
    if (tok === "aqa") return "aqa";
    if (tok === "ocr") return "ocr";
    if (tok && (tok === "pearson" || tok.includes("edexcel"))) return "pearson";
    return null;
  }

  function updateChipLighting() {
    if (!el.linkFilters) return;
    const tokens = queryTokens();
    const lit = new Set(tokens.map(chipForToken).filter(Boolean));
    if (tokens.length === 0) lit.add("");
    el.linkFilters.querySelectorAll(".tracker-chip").forEach((ch) =>
      ch.classList.toggle("active", lit.has(ch.dataset.f || ""))
    );
  }

  // One overwriting status line for the link picker: a bright green peak sweeps
  // across the text while work is in progress, fills on completion, then breathes
  // softly. It never accumulates history — the most recent message replaces the
  // previous one.
  let linkStatusLine = null;
  let linkStatusTimer = null;

  function showLinkStatus(message, shimmer = true) {
    if (!el.linkStatus) return;
    el.linkStatus.hidden = false;
    if (!linkStatusLine) {
      linkStatusLine = document.createElement("div");
      linkStatusLine.className = "tracker-log-line";
      linkStatusLine.innerHTML = `<span class="tracker-log-text"></span>`;
      el.linkStatus.appendChild(linkStatusLine);
    }
    const text = linkStatusLine.querySelector(".tracker-log-text");
    if (text) text.textContent = message;
    if (linkStatusTimer) clearTimeout(linkStatusTimer);
    linkStatusTimer = null;
    linkStatusLine.classList.remove("idle", "tracker-log-done", "tracker-log-glow");
    linkStatusLine.classList.toggle("tracker-log-shimmer", !!shimmer);
  }

  function showLinkStatusDone(message) {
    showLinkStatus(message, false);
    if (!linkStatusLine) return;
    if (linkStatusTimer) clearTimeout(linkStatusTimer);
    linkStatusLine.classList.remove("tracker-log-shimmer", "tracker-log-done", "tracker-log-glow");
    linkStatusLine.classList.add("tracker-log-done");
    linkStatusTimer = setTimeout(() => {
      linkStatusLine.classList.remove("tracker-log-done");
      linkStatusLine.classList.add("tracker-log-glow");
      linkStatusTimer = null;
    }, 2000);
  }

  function clearLinkStatus() {
    if (linkStatusTimer) clearTimeout(linkStatusTimer);
    linkStatusTimer = null;
    linkStatusLine = null;
    if (el.linkStatus) {
      el.linkStatus.innerHTML = "";
      el.linkStatus.hidden = true;
    }
  }

  function sweepBusyNow() {
    const s = Exam.status();
    return !!(s && (s.phase === "discovering" || s.phase === "fetching"));
  }

  function renderLinkStatus() {
    if (!el.linkStatus) return;
    const busy = sweepBusyNow();
    if (!busy) {
      if (el.linkFilter) el.linkFilter.classList.remove("tracker-input-skeleton");
      return;
    }
    if (el.linkFilter) el.linkFilter.classList.add("tracker-input-skeleton");
    if (!linkStatusLine) showLinkStatus("Fetching official subjects from AQA, OCR and Pearson...");
  }

  const TRACKER_SKELETON_ROWS = 6;

  // Courses offered by the picker. Verified GCSE catalogues come first; cached
  // A-Level courses discovered by the scraper are merged in so level-aware
  // matching can reach them once that data exists. Dedupe by canonical
  // board+qualification+code+tier identity.
  function availableCourses() {
    const merged = [];
    const seen = new Set();
    const put = (course) => {
      if (!course || !course.code) return;
      const id = `${course.board}|${course.qual}|${course.code}|${course.tier || "_"}`;
      if (seen.has(id)) return;
      seen.add(id);
      merged.push(course);
    };
    for (const course of subjectCatalogue || []) put(course);
    for (const course of Exam.courseList() || []) put(course);
    return merged;
  }

  function renderLinkPickerList() {
    const courses = availableCourses();
    const tokens = queryTokens();
    const visible = courses.filter((c) => matchesTokens(c, tokens));
    updateChipLighting();
    renderLinkStatus();
    const subject = focusedSubject;
    const current = subject ? coursesBySubject[subject] : null;

    if (!el.linkList) return;
    if (visible.length === 0) {
      const busy = sweepBusyNow();
      if (busy && courses.length === 0) {
        // Loading placeholder: shimmer rows until the first subjects land so
        // the popover shows instant, tangible progress instead of a plain text
        // line while the fetch pass runs.
        el.linkList.innerHTML =
          `<div class="tracker-track-skel">` +
          Array.from({ length: TRACKER_SKELETON_ROWS }, () => `<div class="tracker-track-skel-row"></div>`).join("") +
          `</div>`;
        return;
      }
      el.linkList.innerHTML = courses.length === 0
        ? `<div class="tracker-course-empty">No subjects available yet &mdash; fetching from AQA, OCR and Pearson failed, or there's no cached data. Open the <b>Scraper</b> tool to fetch boundaries manually.</div>`
        : `<div class="tracker-course-empty">No subjects match those filters.</div>`;
      return;
    }

    let html = "";
    let lastBoard = "";
    for (const c of visible) {
      if (c.boardName !== lastBoard) {
        if (lastBoard !== "") html += "</div>";
        html += `<div class="tracker-course-board">${escapeHtml(c.boardName)}</div>`;
        lastBoard = c.boardName;
      }
      const isSel = !!current && c.board === current.board && c.code === current.code && c.qual === current.qual && normalizeTitle(c.title) === normalizeTitle(current.title);
      const codeTxt = c.code ? `<span class="course-code">${escapeHtml(c.code)}</span> ` : "";
      const tierName = c.tier === "H" ? "Higher" : c.tier === "F" ? "Foundation" : "";
      html +=
        `<button type="button" class="tracker-course-item${isSel ? " sel" : ""}" data-board="${escapeHtml(c.board)}" data-qual="${escapeHtml(c.qual)}" data-code="${escapeHtml(c.code)}" data-tier="${escapeHtml(c.tier || "")}" data-title="${escapeHtml(c.title || "")}">` +
        `${codeTxt}${escapeHtml(c.title)} <span class="course-qual">${escapeHtml(c.qualName)}${tierName ? ` &middot; ${tierName}` : ""}${c.maxMark ? ` &middot; max ${escapeHtml(String(c.maxMark))}` : ""}</span>` +
        `</button>`;
    }
    html += "</div>";
    el.linkList.innerHTML = html;
  }

  async function applyOfficialCourse(subject, candidate) {
    if (!subject || !candidate) return;
    const label = subjectLabelFor(subject);
    const level = levelFor(subject);
    if (levelsConflict(level, candidate.qual)) {
      const ok = await dialog.confirm(
        `“${label}” is ${level}, but ${courseSummary(candidate)} is ${Exam.qualLabel(candidate.qual) || candidate.qual}.\n\nLinking a course from a different level can produce the wrong grade boundaries. Link it anyway?`,
        "Link anyway",
        "danger"
      );
      if (!ok) return;
    }
    if (el.linkList) el.linkList.innerHTML = "";
    try {
      const existing = findSubjectNode(subject);
      const course = { board: candidate.board, code: candidate.code, title: candidate.title, qual: candidate.qual, tier: candidate.tier || "" };
      const boardName = candidate.boardName || Exam.boardLabel(candidate.board);
      const qualName = candidate.qualName || Exam.qualLabel(candidate.qual);
      const projection = subjectProjection(subject, qualName);
      if (existing) {
        await addNode({
          ...existing,
          ...projection,
          officialCourse: course,
          customized: false,
          examBoard: existing.examBoard || boardName,
          qualification: projection.qualification || existing.qualification || qualName,
          updatedAt: Date.now()
        });
      } else {
        await addNode({
          type: "subject", ...projection,
          examBoard: boardName,
          qualification: projection.qualification || qualName,
          customized: false,
          officialCourse: course,
          createdAt: Date.now(), updatedAt: Date.now()
        });
      }
      await loadSubjects();
      closeLinkPicker();
      renderPapers();
      scheduleWarm();
      flash(`Linked ${label} to ${courseSummary(course)}. Boundaries auto-load from the fetched pack.`, true);
    } catch (err) {
      if (el.linkList) el.linkList.innerHTML = `<div class="tracker-course-empty">Could not link ${escapeHtml(label)} (${escapeHtml(err && err.message ? err.message : String(err))}).</div>`;
    }
  }

  async function unlinkOfficialCourse(subject) {
    if (!subject) return;
    if (el.linkList) el.linkList.innerHTML = "";
    const label = subjectLabelFor(subject);
    const confirmed = await dialog.confirm(`Unlink ${label} from its official course?`, "Unlink", "danger");
    if (!confirmed) return;
    try {
      const existing = findSubjectNode(subject);
      if (existing) {
        await addNode({ ...existing, subjectId: existing.subjectId || subjectIdFor(subject), officialCourse: null, updatedAt: Date.now() });
      } else {
        const projection = subjectProjection(subject);
        await addNode({
          type: "subject", ...projection,
          examBoard: "", qualification: projection.qualification || "", customized: false, officialCourse: null,
          createdAt: Date.now(), updatedAt: Date.now()
        });
      }
      await loadSubjects();
      closeLinkPicker();
      renderPapers();
      flash(`Unlinked ${label}.`, true);
    } catch (err) {
      if (el.linkList) el.linkList.innerHTML = `<div class="tracker-course-empty">Could not unlink ${escapeHtml(label)} (${escapeHtml(err && err.message ? err.message : String(err))}).</div>`;
    }
  }

  function renderProgress(model) {
    if (!el.progress) return;
    const summary = model?.summary || {};
    const pct = (value) => {
      const n = Number(value);
      return Number.isFinite(n) ? `${formatPct(n)}%` : "—";
    };
    const count = (value) => Number.isFinite(Number(value)) ? String(Number(value)) : "0";
    const date = (value) => formatAttemptShortDate(value) || "—";
    const duration = (value) => formatDurationMs(value) || "—";

    const coverage = summary.questionsTotal > 0
      ? `${count(summary.questionsAttempted)}/${count(summary.questionsTotal)} (${pct(summary.coveragePct)})`
      : "No active questions";
    const accuracy = summary.marksAvailable > 0
      ? `${pct(summary.accuracyPct)} (${count(summary.marksEarned)}/${count(summary.marksAvailable)} marks)`
      : "No marked attempts";
    const attemptsLine = `${count(summary.attemptsCount)} total · ${count(summary.markedCount)} marked · ${count(summary.unmarkedCount)} unmarked`;

    if (el.progressSummary) {
      const cards = [
        { label: "Unique coverage", value: coverage, sub: `${count(summary.questionsMarked)} marked question${Number(summary.questionsMarked) === 1 ? "" : "s"}` },
        { label: "Accuracy", value: accuracy, sub: "Marked attempts only; unmarked attempts are not 0." },
        { label: "Attempts", value: count(summary.attemptsCount), sub: attemptsLine },
        { label: "Average time", value: duration(summary.averageDurationMs), sub: `Last attempt: ${date(summary.lastAttemptedAt)}` }
      ];
      el.progressSummary.innerHTML = cards.map((card) => `
        <div class="tracker-progress-stat">
          <div class="label">${escapeHtml(card.label)}</div>
          <div class="value">${escapeHtml(String(card.value))}</div>
          <div class="sub">${escapeHtml(String(card.sub))}</div>
        </div>`).join("");
    }

    if (el.progressErrorMeta) {
      const linked = Number(summary.errorsLinkedToExamAttempts || 0);
      const notLinked = Number(summary.errorsNotLinkedToExamAttempts || 0);
      el.progressErrorMeta.textContent = `${Number(summary.errorsTotal || 0)} total · ${linked} linked to exam attempts · ${notLinked} not linked to exam attempts`;
    }
    if (el.progressErrorSummary) {
      const rows = Array.isArray(model?.errorBreakdown) ? model.errorBreakdown : [];
      const max = rows.reduce((m, row) => Math.max(m, Number(row.count || 0)), 0);
      if (!rows.length || rows.every((row) => Number(row.count || 0) === 0)) {
        el.progressErrorSummary.innerHTML = '<div class="tracker-progress-muted">No recorded mistakes yet.</div>';
      } else {
        el.progressErrorSummary.innerHTML = `<div class="tracker-progress-error-list">${rows.map((row) => {
          const n = Number(row.count || 0);
          const width = max > 0 ? Math.max(0, Math.round((n / max) * 100)) : 0;
          return `
            <div class="tracker-progress-error-row">
              <div>
                <div class="name">${escapeHtml(String(row.code || ""))} — ${escapeHtml(String(row.label || ""))}</div>
                <div class="tracker-progress-bar" aria-hidden="true"><div style="width:${width}%"></div></div>
              </div>
              <div class="count">${n}</div>
            </div>`;
        }).join("")}</div>`;
      }
    }

    if (el.progressInsights) {
      const insights = Array.isArray(model?.insights) ? model.insights : [];
      if (!insights.length) {
        el.progressInsights.innerHTML = '<div class="tracker-progress-muted">No insights yet. Add questions or attempts to see factual next steps.</div>';
      } else {
        el.progressInsights.innerHTML = `<div class="tracker-progress-insights">${insights.map((insight) => `
          <div class="tracker-progress-insight">
            <div class="title">${escapeHtml(String(insight.title || ""))}</div>
            <div class="detail">${escapeHtml(String(insight.detail || ""))}</div>
          </div>`).join("")}</div>`;
      }
    }

    if (el.progressHeatmap) {
      const questions = Array.isArray(model?.questions) ? model.questions : [];
      const groups = Array.isArray(model?.byPaper) ? model.byPaper : [];
      if (!questions.length) {
        el.progressHeatmap.innerHTML = '<div class="tracker-empty">No active exam questions yet. Add questions in Exam Questions to see progress here.</div>';
        return;
      }
      const legend = `
        <div class="tracker-progress-legend" aria-label="Heatmap legend">
          <span><i class="tracker-progress-swatch band-unattempted"></i>Not attempted</span>
          <span><i class="tracker-progress-swatch band-unmarked"></i>Unmarked only</span>
          <span><i class="tracker-progress-swatch band-below_60"></i>Below 60%</span>
          <span><i class="tracker-progress-swatch band-from_60_to_79"></i>60–79%</span>
          <span><i class="tracker-progress-swatch band-from_80"></i>80%+</span>
        </div>`;

      const groupHtml = groups.map((group) => {
        const groupQuestions = Array.isArray(group.questions) ? group.questions : [];
        const gAcc = group.marksAvailable > 0 ? `${formatPct(group.accuracyPct)}% accuracy` : "no marked accuracy";
        const meta = `${group.questionsAttempted}/${group.questionsTotal} attempted · ${gAcc}`;
        const tiles = groupQuestions.map((q) => {
          const band = String(q.band || "unattempted");
          const latestMarked = q.latestMarked;
          const scoreText = latestMarked
            ? `${formatPct(latestMarked.pct)}% (${latestMarked.awardedMarks}/${latestMarked.availableMarks})`
            : (q.totalAttempts > 0 ? "Unmarked" : "Not attempted");
          const indicators = [];
          indicators.push(`${q.totalAttempts} attempt${q.totalAttempts === 1 ? "" : "s"}`);
          if (q.unmarkedCount > 0) indicators.push(`${q.unmarkedCount} unmarked`);
          if (q.errorCount > 0) indicators.push(`${q.errorCount} error${q.errorCount === 1 ? "" : "s"}`);
          if (q.averageDurationMs != null) indicators.push(`avg ${formatDurationMs(q.averageDurationMs)}`);
          if (q.latestAttemptedAt) indicators.push(`last ${formatAttemptShortDate(q.latestAttemptedAt)}`);
          const best = q.bestMarked ? `Best ${formatPct(q.bestMarked.pct)}% (${q.bestMarked.awardedMarks}/${q.bestMarked.availableMarks}).` : "No marked best yet.";
          const latest = q.latestMarked ? `Latest marked ${formatPct(q.latestMarked.pct)}% (${q.latestMarked.awardedMarks}/${q.latestMarked.availableMarks}).` : "No marked attempts.";
          const aria = `${q.title}. ${scoreText}. ${indicators.join(", ")}. ${latest} ${best}`;
          const subjectLine = (q.subjectLabels || []).length ? escapeHtml(q.subjectLabels.join(", ")) : "No subject";
          const topicLine = (q.topicLabels || []).length ? escapeHtml(q.topicLabels.slice(0, 3).join(", ")) : "No topics";
          return `
            <article class="tracker-progress-q band-${escapeHtml(band)}" tabindex="0" aria-label="${escapeHtml(aria)}" title="${escapeHtml(aria)}">
              <div class="top">
                <div class="qtitle">${escapeHtml(String(q.title || "Untitled question"))}</div>
                <div class="qscore band-${escapeHtml(band)}">${escapeHtml(scoreText)}</div>
              </div>
              <div class="qmeta">${subjectLine}</div>
              <div class="qmeta">${topicLine}</div>
              <div class="qmeta">${escapeHtml(indicators.join(" · "))}</div>
            </article>`;
        }).join("");
        return `
          <section class="tracker-progress-paper">
            <div class="tracker-progress-paper-head">
              <h4>${escapeHtml(String(group.paperLabel || "No paper"))}</h4>
              <div class="meta">${escapeHtml(meta)}</div>
            </div>
            <div class="tracker-progress-heatmap">${tiles || '<div class="tracker-progress-muted">No questions in this group.</div>'}</div>
          </section>`;
      }).join("");

      el.progressHeatmap.innerHTML = legend + groupHtml;
    }
  }

  // ---- view switching ----
  let progressLoadSeq = 0;

  async function loadProgressData() {
    const seq = ++progressLoadSeq;
    if (el.progressSummary) {
      el.progressSummary.innerHTML = '<div class="tracker-empty">Loading progress…</div>';
    }
    let questions, attempts, examPapers, errorLogEntries, topics;
    try {
      [questions, attempts, examPapers, errorLogEntries, topics] = await Promise.all([
        typeof getAllExamQuestions === "function" ? getAllExamQuestions() : [],
        typeof getAllExamAttempts === "function" ? getAllExamAttempts() : [],
        typeof getAllExamPapers === "function" ? getAllExamPapers() : [],
        typeof getAllErrorLogEntries === "function" ? getAllErrorLogEntries() : [],
        typeof getAllTopics === "function" ? getAllTopics() : []
      ]);
    } catch (error) {
      if (seq !== progressLoadSeq) return;
      const message = escapeHtml(String(error?.message || "Could not load progress data."));
      if (el.progressSummary) {
        el.progressSummary.innerHTML = `<div class="tracker-empty">${message}</div>`;
      }
      return;
    }
    if (seq !== progressLoadSeq) return;
    const model = computeTrackerProgress({
      questions: Array.isArray(questions) ? questions : [],
      attempts: Array.isArray(attempts) ? attempts : [],
      papers: Array.isArray(examPapers) ? examPapers : [],
      topics: Array.isArray(topics) ? topics : [],
      subjects: Array.isArray(subjectRecords) ? subjectRecords : [],
      errorLogEntries: Array.isArray(errorLogEntries) ? errorLogEntries : []
    });
    if (seq !== progressLoadSeq) return;
    renderProgress(model);
  }

  function showView(view) {
    el.papers.style.display = view === "papers" ? "" : "none";
    el.stats.style.display = view === "stats" ? "" : "none";
    if (el.progress) el.progress.style.display = view === "progress" ? "" : "none";
    el.papersBtn.classList.toggle("active", view === "papers");
    el.statsBtn.classList.toggle("active", view === "stats");
    if (el.progressBtn) el.progressBtn.classList.toggle("active", view === "progress");
    if (view === "papers") renderPapers();
    if (view === "stats") renderStats();
    if (view === "progress") void loadProgressData();
  }

  // ---- papers list ----
  function refreshSubjectDatalist() {
    const options = subjectRecords.map((record) => `<option value="${escapeHtml(record.key)}">${escapeHtml(subjectOptionLabel(record))}</option>`);
    const known = new Set(subjectRecords.map((record) => record.key.toLocaleLowerCase()));
    for (const paper of papers) {
      if (!paper.subject || known.has(paper.subject.toLocaleLowerCase())) continue;
      known.add(paper.subject.toLocaleLowerCase());
      options.push(`<option value="${escapeHtml(paper.subject)}"></option>`);
    }
    el.subjectList.innerHTML = options.join("");
  }

  // The datalist stores the compatibility key as the option value and shows
  // the disambiguated "Biology · A-Level" label. If the user types a displayed
  // label instead of selecting, map it back to the unique record key.
  function resolveSubjectInput(raw) {
    const text = String(raw || "").trim();
    if (!text) return "";
    const byKey = subjectRecords.find((record) => subjectKeyMatches(record.key, text));
    if (byKey) return byKey.key;
    const matches = subjectRecords.filter((record) => subjectOptionLabel(record) === text || record.name === text);
    return matches.length === 1 ? matches[0].key : text;
  }

  function sittingAverage(sitting) {
    const scored = (sitting.results || []).map((r) => bestAttemptPct(r)).filter((p) => p !== null);
    if (scored.length === 0) return null;
    return Math.round(scored.reduce((m, p) => m + p, 0) / scored.length);
  }

  function latestAttempt(result) {
    if (!result.attempts || result.attempts.length === 0) return result;
    return result.attempts[result.attempts.length - 1];
  }

  function numberEq(v) {
    // null/undefined/empty are "no value", NOT 0 — Number(null) coerces to 0
    // which turns an undated lookup into a phantom year-0 lookup.
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function bestAttemptPct(result) {
    const list = (result.attempts && result.attempts.length ? result.attempts : [result]);
    let best = null;
    for (const a of list) {
      const score = numberEq(a.score);
      const max = numberEq(a.maxMarks);
      if (score === null || max === null || max <= 0) continue;
      const p = pct(score, max);
      if (best === null || p > best) best = p;
    }
    return best;
  }

  function compareSorted(a, b) {
    const yb = (numberEq(b.year) || 0) - (numberEq(a.year) || 0);
    if (yb !== 0) return yb;
    const SESSION_ORDER = { "November": 3, "October": 2, "June": 1, "May": 1, "March": 0, "Specimen": -1, "Mock": -1 };
    const sb = (SESSION_ORDER[b.series] ?? 0) - (SESSION_ORDER[a.series] ?? 0);
    if (sb !== 0) return sb;
    return 0;
  }

  function visiblePapers() {
    return focusedSubject
      ? papers.filter((p) => (p.subject || "Unassigned") === focusedSubject)
      : papers;
  }

  function setAllNotes(open) {
    const visible = visiblePapers();
    for (const s of visible) {
      if (!s.notes) continue;
      if (open) expandedNotes.add(s.id);
      else expandedNotes.delete(s.id);
    }
    renderPapers();
  }

  function renderPapers() {
    refreshSubjectDatalist();

    const showAll = !focusedSubject;
    const visible = visiblePapers();

    if (el.tableInfo) {
      el.tableInfo.innerHTML = showAll
        ? `All subjects`
        : `<b>${escapeHtml(focusedSubject)}</b> &middot; ${visible.length} sitting${visible.length === 1 ? "" : "s"}`;
    }

    const anyNotes = visible.some((s) => !!s.notes);
    el.dropBtn.disabled = !anyNotes;
    el.collapseBtn.disabled = !anyNotes;

    if (showAll) {
      if (el.linkPill) el.linkPill.innerHTML = "";
    } else {
      renderLinkArea();
    }

    el.paperGroups.innerHTML = "";
    if (visible.length === 0) {
      el.paperGroups.innerHTML =
        '<div class="tracker-empty">' + (showAll ? "No past papers tracked yet." : `No past papers for <b>${escapeHtml(focusedSubject)}</b> yet.`) +
        '<br><button id="trackerEmptyAddBtn" class="tracker-btn primary">Add a sitting</button></div>';
      const b = $("trackerEmptyAddBtn");
      if (b) b.addEventListener("click", () => openModal(null));
      renderBoundaryChips();
      return;
    }

    const sorted = visible.slice().sort(compareSorted);

    const scroll = document.createElement("div");
    scroll.className = "sit-scroll";
    const table = document.createElement("table");
    table.className = "sit-table";
    const thead = document.createElement("thead");
    let header = `<tr>` + (showAll ? `<th class="col-subject">Subject</th>` : "");
    if (cols.sitting) header += `<th class="col-session">Sitting</th>`;
    header += `<th class="col-papers">Papers</th>`;
    if (cols.achieved) header += `<th class="col-achieved" title="Subject grade calculated from your entered paper marks; projected until every paper is complete">Achieved</th>`;
    if (cols.boundary) header += `<th class="col-boundary" title="Default: the highest grade threshold. Use Customise to pick exact grades. Hover a badge for the full table.">Boundary</th>`;
    if (cols.avg) header += `<th class="col-avg">Avg</th>`;
    header += `<th class="col-actions"></th></tr>`;
    thead.innerHTML = header;
    table.appendChild(thead);

    const tbody = document.createElement("tbody");
    const openNow = new Set(expandedNotes);
    for (const sitting of sorted) {
      const hasNote = !!sitting.notes;
      const row = renderMainRow(sitting, showAll, hasNote && openNow.has(sitting.id));
      tbody.appendChild(row.main);
      if (hasNote) {
        row.note.hidden = !openNow.has(sitting.id);
        tbody.appendChild(row.note);
      }
    }
    table.appendChild(tbody);
    scroll.appendChild(table);
    el.paperGroups.appendChild(scroll);
    renderBoundaryChips();
  }

  // Auto-ensure boundary packs for every dated row that has no cached table
  // yet, so per-year boundaries are populated without the user having to open
  // the Scraper. Runs TARGETED (only the series each row actually needs, via
  // the shared engine) and NEVER renders from inside itself — a previous
  // version called a full sweep + renderPapers() from here, which made
  // focus-subject spin render -> warm -> render -> ... forever with no idle
  // between microtasks: the whole app froze with no clicks.
  //
  // The warm path is deliberately decoupled from rendering:
  //  - renderPapers() does NOT kick it, so a cache-change render can never
  //    re-enter network work from inside the render pass.
  //  - scheduleWarm() defers to a macrotask and is single-flight (a running
  //    warm consumes pending kicks; there is no recursion in a finally).
  //  - each kick fetches at most MAX_WARM_JOBS_PER_KICK series, yields
  //    between every fetch, and continues via a fresh macrotask only when it
  //    actually made progress, so it provably terminates.
  //  - series that failed within the retry window are skipped, so a dead
  //    legacy URL cannot churn fetch+parse churn from every schedule.
  const MAX_WARM_JOBS_PER_KICK = 6;
  let warmTimer = null;
  let warmRunning = false;
  const warnedBoundaryFailures = new Set();

  // Human-readable warm-job labels double as the activity-toast copy. The
  // toast is deliberately driven by the scheduler's real work only: it never
  // advances progress for a cache hit or a requirement that was not queued.
  const WARM_BOARD_NAMES = { aqa: "AQA", ocr: "OCR", pearson: "Pearson" };
  const WARM_MONTH_NAMES = {
    JAN: "January", FEB: "February", MAR: "March", APR: "April",
    MAY: "May", JUN: "June", JUL: "July", AUG: "August",
    SEP: "September", OCT: "October", NOV: "November", DEC: "December"
  };
  let warmActivity = null;
  let warmActivityStats = null;
  let warmConsecutiveFailures = 0;
  let warmGaveUp = false;
  let warmGaveUpUntil = 0;
  const MAX_WARM_CONSECUTIVE_FAILURES = 3;
  const WARM_RETRY_COOLDOWN_MS = 10 * 60 * 1000;

  function warmJobLabel(r) {
    const parsed = parseCourseKey(r.courseKey) || {};
    const board = WARM_BOARD_NAMES[r.board] || String(r.board || "").toUpperCase();
    const tier = parsed.tier && parsed.tier !== "_" ? String(parsed.tier) : "";
    let title = "";
    try {
      const course = (Exam.courseList ? Exam.courseList() : []).find((c) =>
        c.board === r.board &&
        c.qual === r.qual &&
        String(c.code || "") === String(parsed.code || "") &&
        String(c.tier || "") === tier
      );
      title = course && course.title ? course.title : "";
    } catch {
      title = "";
    }
    const subject = title || `${parsed.code || "Boundaries"}${tier ? `/${tier}` : ""}`;
    const month = WARM_MONTH_NAMES[String(r.series && r.series.month || "").toUpperCase()]
      || (r.series && r.series.month) || "Series";
    const year = r.series && r.series.year ? ` ${r.series.year}` : "";
    return `${board} ${subject} · ${month}${year}`;
  }

  // Turn engine reason codes into a sentence the toast can actually explain.
  // Raw codes stay in diagnostics; users get the cause and the next step.
  const WARM_FAILURE_TEXT = {
    NO_EXACT_SOURCE: "no exact official source published",
    SOURCE_NOT_FOUND: "official source not found",
    FETCH_FAILED: "download failed",
    RATE_LIMITED: "board rate-limited the request",
    PARSER_FAILED: "official document could not be parsed",
    WRONG_DOCUMENT: "source did not match the requested series",
    WRONG_YEAR: "source was for a different year",
    WRONG_SERIES: "source was for a different series",
    WRONG_QUALIFICATION: "source was for a different qualification",
    TIER_MISMATCH: "source tier did not match",
    CONFLICTING_SOURCES: "official sources conflict",
    COURSE_UNRESOLVED: "course could not be resolved",
    AMBIGUOUS: "course identity is ambiguous",
    UNMAPPED_SERIES: "series could not be mapped",
    IDENTITY_CONFLICT: "course identity conflicts with saved data",
    DISCOVERY_INCOMPLETE: "board source discovery is incomplete",
    UNKNOWN_METADATA: "board metadata is incomplete",
    COMPONENT_BOUNDARY: "only component boundaries were found",
    "mock-specimen": "mock/specimen has no official boundaries",
    "series-not-fetched": "series has not been fetched",
    "no-data": "no boundary data published"
  };

  function warmFailureReason(res, error) {
    if (error) return String(error && error.message ? error.message : error);
    if (res && res.__warmTimeout) return "timed out after 60s";
    if (res && res.error) return String(res.error);
    const code = res && (res.reason || (res.decision && res.decision.reason));
    if (code && WARM_FAILURE_TEXT[code]) return WARM_FAILURE_TEXT[code];
    if (code) return String(code).replace(/_/g, " ").toLowerCase();
    return "no boundary table returned";
  }

  function warmFailureLine(label, reason) {
    return `${label} — ${reason}`;
  }

  function ensureWarmActivity(total) {
    if (warmActivityStats) return;
    warmActivityStats = { total, finished: 0, loaded: 0, failed: 0, active: new Set() };
    if (typeof activityToast !== "function") return;
    warmActivity = activityToast("Fetching official grade boundaries", {
      key: "boundary-warm",
      detail: `${total} series queued`,
      progress: { value: 0, max: total }
    });
  }

  function paintWarmActivity(message = "Fetching official grade boundaries") {
    if (!warmActivityStats || !warmActivity) return;
    const labels = [...warmActivityStats.active];
    const detail = labels.length === 1
      ? labels[0]
      : labels.length > 1
        ? `${labels.length} series in flight · ${labels.slice(0, 2).join(" · ")}`
        : `${Math.max(0, warmActivityStats.total - warmActivityStats.finished)} series remaining`;
    warmActivity.update(message, {
      detail,
      progress: { value: warmActivityStats.finished, max: warmActivityStats.total }
    });
  }

  function finishWarmActivity(message, options) {
    if (warmActivity) warmActivity.complete(message, options);
    warmActivity = null;
    warmActivityStats = null;
  }

  function failWarmActivity(message, options) {
    if (warmActivity) warmActivity.fail(message, options);
    warmActivity = null;
    warmActivityStats = null;
  }

  // ---- planner-based warm path (examData scheduler) ----
  // Only the exam-data scheduler decides what work exists. This browser layer
  // owns execution: real network fetches, the retry window, and the per-kick
  // cap. Boundary and paper requirements for the same course+series are two
  // outputs of one fetch (the scraper returns papers with the boundary pack),
  // so the executor satisfies both with a single Exam.ensureForSitting call.

  function warmEnrollment(sitting) {
    if (!sitting || !sitting.subject) return null;
    const course = resolveSittingCourse(sitting);
    if (!course) return null;
    const board = boardId(course && course.board);
    const qual = qualId(course && course.qual);
    if (!board || !qual) return null;
    return {
      board,
      qual,
      code: String(course.code || ""),
      tier: String(course.tier || "").toUpperCase() || undefined
    };
  }

  function warmSatisfied() {
    return (type, courseKey, seriesKey, base) => {
      const parsed = parseCourseKey(courseKey);
      if (!parsed) return true;
      if (type === REQUIREMENT_TYPES.BOUNDARY) {
        const year = Number(base.series.year);
        if (!Number.isFinite(year)) return true;
        const word = { JUN: "Jun", NOV: "Nov" }[String(base.series.month || "").toUpperCase()] ||
          String(base.series.month || "");
        const decision = Exam.decisionFor(parsed, year, word, {});
        return decision.kind === "official" || decision.kind === "manual";
      }
      // Papers are satisfied once the series boundary record carries paper
      // metadata — the boundary fetch itself delivers that, so the seam needs
      // no extra work.
      const boundary = Exam.boundaryFor(courseKey, seriesKey);
      return !!(boundary && Array.isArray(boundary.papers) && boundary.papers.length > 0);
    };
  }

  function planWarmRequirements() {
    // A dated sitting may omit the month (the exported demo rows mostly do).
    // GCSE's published default is June, and that is exactly what the table
    // already displays via boundarySeriesFor(); warm the same series instead
    // of silently dropping every year-only row. Non-GCSE year-only sittings
    // stay unplanned rather than guessing a session.
    const warmSittings = (papers || []).map((sitting) => {
      if (!sitting || sitting.series) return sitting;
      const enrollment = warmEnrollment(sitting);
      return enrollment && enrollment.qual === "gcse"
        ? { ...sitting, series: "June" }
        : sitting;
    });
    const reqs = planRequirements(
      warmSittings,
      (sitting) => warmEnrollment(sitting),
      warmSatisfied()
    );
    // Do not invent June for a year-only sitting. Such a row can still render
    // an already-cached exact table through the display policy, but warming
    // requires an explicitly identified series.
    return reqs.filter((r) => r.type === REQUIREMENT_TYPES.BOUNDARY && r.series && r.series.month &&
      !Exam.recentlyAttempted(r.key));
  }

  function setWarmStatus(text) {
    if (!el.warmStatus) return;
    const value = text || "";
    if (el.warmStatus.textContent !== value) el.warmStatus.textContent = value;
    el.warmStatus.hidden = !value;
  }

  function scheduleWarm() {
    if (warmGaveUp) {
      if (Date.now() < warmGaveUpUntil) return;
      warmGaveUp = false;
      warmGaveUpUntil = 0;
      warmConsecutiveFailures = 0;
    }
    if (warmRunning || warmTimer) return;
    warmTimer = setTimeout(() => {
      warmTimer = null;
      warmRunning = true;
      (async () => {
        try {
          await runWarmFlight();
        } finally {
          warmRunning = false;
        }
      })();
    }, 0);
  }

  // Best-effort; a failure just leaves that series uncached. Concurrent runs
  // share one in-flight fetch inside ensureForSitting.
  async function runWarmFlight() {
    warmRunning = true;
    renderPapers();
    const reqs = planWarmRequirements();
    diag("R? ", "runWarmFlight", { reqCount: reqs.length, boundaryReqs: reqs.filter(function (r) { return r.type === REQUIREMENT_TYPES.BOUNDARY; }).length });
    if (reqs.length === 0) {
      setWarmStatus("");
      if (warmActivityStats) {
        const stats = warmActivityStats;
        finishWarmActivity("Official grade boundaries ready", {
          detail: `${stats.loaded} series loaded${stats.failed ? ` · ${stats.failed} unavailable` : ""}`,
          progress: { value: stats.finished, max: stats.total }
        });
      }
      warmRunning = false;
      renderPapers();
      return;
    }
    let madeFetch = false;
    const boundaryCandidates = reqs.filter((r) => r.type === REQUIREMENT_TYPES.BOUNDARY)
      .filter((r) => !Exam.recentlyAttempted(r.key));
    const boundaryRemaining = boundaryCandidates.length;
    const batch = boundaryCandidates.slice(0, MAX_WARM_JOBS_PER_KICK);
    const total = batch.length;
    let finished = 0;
    let batchLoaded = 0;
    let batchFailed = 0;
    const warmFailureNotes = [];
    if (total > 0) ensureWarmActivity(boundaryRemaining);
    setWarmStatus(total ? `Fetching boundaries 0/${total}…` : "");
    console.info(`[NEURONET warm] start ${total} boundary job(s)`);
    await Promise.all(batch.map(async (r, i) => {
      const parsed = parseCourseKey(r.courseKey) || {};
      const seriesWord = String(r.series.month);
      const tierText = parsed.tier && parsed.tier !== "_" ? `/${parsed.tier}` : "";
      const label = `${String(r.board || "").toUpperCase()} ${parsed.code || ""}${tierText} ${seriesWord} ${r.series && r.series.year}`;
      const friendlyLabel = warmJobLabel(r);
      let acquired = false;
      console.info(`[NEURONET warm] -> ${label} (${i + 1}/${total})`);
      setWarmStatus(`Fetching ${label} (${i + 1}/${total})…`);
      if (warmActivityStats) {
        warmActivityStats.active.add(friendlyLabel);
        paintWarmActivity();
      }
      diag("R? ", "runWarmFlight: acquiring", { board: r.board, qual: r.qual, code: parsed.code, tier: parsed.tier, year: r.series && r.series.year, series: seriesWord });
      try {
        const res = await Promise.race([
          Exam.ensureForSitting({
            board: r.board,
            qual: r.qual,
            code: String(parsed.code || ""),
            tier: parsed.tier && parsed.tier !== "_" ? String(parsed.tier) : null,
            year: r.series && r.series.year,
            seriesWord,
            acquire: true
          }),
          new Promise((resolve) => setTimeout(() => resolve({ __warmTimeout: true }), 60000))
        ]);
        if (res && res.__warmTimeout) {
          console.info(`[NEURONET warm] TIMEOUT ${label} after 60s — moving on`);
          warmFailureNotes.push(warmFailureLine(friendlyLabel, "timed out after 60s"));
          Exam.rememberAttempt(r.key);
          return;
        }
        const acquiredOfficially = res && (res.status === "complete" || (res.decision && res.decision.kind === "official"));
        console.info(`[NEURONET warm] <- ${label} status=${res && res.status} reason=${res && res.reason || "none"} decision=${res && res.decision && res.decision.kind || "none"}`);
        diag("R? ", "runWarmFlight: Exam.ensureForSitting result", { board: r.board, code: parsed.code, tier: parsed.tier, status: res && res.status, reason: res && res.reason || null, decision: res && res.decision && res.decision.kind });
        if (acquiredOfficially) {
          acquired = true;
          madeFetch = true;
          return; // stored in canonical shape; the next read model sees it
        }
        // The verified engine is the single acquisition path. A missing exact
        // source is a settled result, not a reason to launch the old legacy
        // fetcher (which could leave the UI reporting "fetching" forever).
        warmFailureNotes.push(warmFailureLine(friendlyLabel, warmFailureReason(res)));
        Exam.rememberAttempt(r.key);
      } catch (e) {
        console.warn(`[NEURONET warm] FAILED ${label}: ${String(e && e.message ? e.message : e)}`);
        warmFailureNotes.push(warmFailureLine(friendlyLabel, warmFailureReason(null, e)));
        Exam.rememberAttempt(r.key);
        diag("R? ", "runWarmFlight: acquireBoundary THREW", { board: r.board, code: parsed.code, error: String(e && e.message ? e.message : e) });
      } finally {
        finished += 1;
        if (acquired) batchLoaded += 1;
        else batchFailed += 1;
        if (warmActivityStats) {
          warmActivityStats.finished += 1;
          if (acquired) warmActivityStats.loaded += 1;
          else warmActivityStats.failed += 1;
          warmActivityStats.active.delete(friendlyLabel);
          paintWarmActivity(acquired ? "Official boundary loaded" : "Boundary unavailable");
        }
        setWarmStatus(finished < total ? `Fetched ${finished}/${total} boundary series…` : "");
      }
    }));
    // Stop after a short run of batches that produced nothing. Failed series
    // are already in the one-hour retry window; this guard additionally stops
    // the scheduler from hammering the console/network when a board is down.
    if (batchLoaded > 0) warmConsecutiveFailures = 0;
    else warmConsecutiveFailures += batchFailed;
    if (warmConsecutiveFailures >= MAX_WARM_CONSECUTIVE_FAILURES) {
      warmGaveUp = true;
      warmGaveUpUntil = Date.now() + WARM_RETRY_COOLDOWN_MS;
      diag("R? ", "runWarmFlight: circuit opened", { warmConsecutiveFailures: warmConsecutiveFailures, batchFailed: batchFailed });
    }
    setWarmStatus("");
    // The bridge normally emits Exam.onChanged(), but the production tool can
    // be opened while main.js is still replacing the tool DOM. Explicitly
    // refresh the repository and paint once after the batch so a successful
    // fetch can never remain invisible because its event fired too early.
    try {
      await Exam.sync();
      renderPapers();
    } catch (e) {
      diag("R? ", "runWarmFlight: final sync/render failed", { error: String(e && e.message ? e.message : e) });
    }
    // If this kick did real work and rows still need series, continue in a
    // fresh macrotask rather than recursively re-entering the flight.
    const remainingReqs = planWarmRequirements();
    const remaining = remainingReqs.length > 0;
    const remainingBoundary = remainingReqs
      .filter((r) => r.type === REQUIREMENT_TYPES.BOUNDARY && !Exam.recentlyAttempted(r.key))
      .length;
    diag("R? ", "runWarmFlight done", { madeFetch: madeFetch, remaining: remaining, remainingBoundary: remainingBoundary });
    // Failed jobs are recorded with rememberAttempt() and removed by
    // planWarmRequirements(), so remaining work is always safe to continue.
    // Only boundary requirements are fetchable here. If none remain we stop
    // even when paper requirements do; otherwise the old loop re-entered
    // forever and poured console output onto the main thread.
    const continueWarm = remainingBoundary > 0 && !warmGaveUp;
    if (warmGaveUp) {
      const stats = warmActivityStats;
      const failedCount = stats ? stats.failed : batchFailed;
      const sample = warmFailureNotes.slice(0, 2).join(" · ");
      failWarmActivity("Boundary fetch paused", {
        detail: `${failedCount} failed in a row · retry in 10 min`,
        meta: sample ? `ERROR: ${sample}` : "ERROR: repeated boundary fetch failures",
        hint: "TRY: Refresh to retry now."
      });
      setWarmStatus("Boundary fetch paused after repeated failures.");
    } else if (warmActivityStats) {
      if (remainingBoundary > 0) {
        paintWarmActivity("Fetching more official boundaries");
      } else {
        const stats = warmActivityStats;
        const detail = stats.loaded > 0
          ? `${stats.loaded} series loaded${stats.failed ? ` · ${stats.failed} unavailable` : ""}`
          : `${stats.failed} series unavailable`;
        if (stats.loaded > 0) {
          finishWarmActivity("Official grade boundaries ready", {
            detail,
            progress: { value: stats.finished, max: stats.total }
          });
        } else {
          const sample = warmFailureNotes.slice(0, 2).join(" · ");
          failWarmActivity("No official boundaries found", {
            detail: `${stats.failed} series checked`,
            meta: sample ? `ERROR: ${sample}` : "ERROR: no boundary table returned",
            hint: "TRY: Check the board/series, or retry when the source updates."
          });
        }
      }
    }
    // If only paper requirements remain (boundary records lack paper metadata)
    // there is nothing fetchable for them here yet — the paper catalogue seam
    // (Phase C-2) will own that work; do not busy-loop over it.
    warmRunning = false;
    renderPapers();
    // Clear the single-flight guard before scheduling the next batch. Calling
    // scheduleWarm while warmRunning is still true silently discarded the
    // continuation, leaving every requirement after the first six unfetched.
    if (continueWarm) scheduleWarm();
  }

  function shortSeries(s) {
    if (!s) return "";
    const m = { june: "J", jun: "J", summer: "S", november: "N", nov: "N", autumn: "A", winter: "W", march: "M" };
    const k = String(s).toLowerCase();
    return m[k] ? m[k] : String(s);
  }

  function sessionTitle(sitting) {
    if (sitting.year == null || sitting.year === "") {
      if (sitting.series) return escapeHtml(shortSeries(sitting.series));
      if (sitting.label) return escapeHtml(String(sitting.label));
      return "Unstated";
    }
    let t = String(sitting.year);
    const ser = shortSeries(sitting.series);
    if (ser) t += " <span class=\"series\">(" + escapeHtml(ser) + ")</span>";
    return t;
  }

  function scoreSummary(sitting) {
    const parts = (sitting.results || []).map((r) => {
      const at = latestAttempt(r);
      const score = numberEq(at.score);
      const max = numberEq(at.maxMarks);
      if (score == null || max == null) return null;
      const short = r.paper ? r.paper.replace(/^Paper\s+/i, "P") : "?";
      const p = pct(score, max);
      const low = p !== null && isLow(p) ? " low" : "";
      return `<span class="head-score"><span class="head-score-name">${escapeHtml(short)}</span> <b${low}>${score}</b>/<i>${max}</i>${p != null ? ` <em>${p}%</em>` : ""}</span>`;
    }).filter(Boolean);
    if (parts.length === 0) return `<span class="tracker-sitting-badge">no scores</span>`;
    return `<span class="head-scores">${parts.join("")}</span>`;
  }

  function highestGradeLabel(subject) {
    const q = qualFor(subject);
    if (/A.?Level/i.test(q)) return "A*";
    if (/GCSE/i.test(q)) return "Grade 9";
    return "Boundary";
  }

  async function ensureQualifications() {
    const want = Array.from(new Set(papers.map((p) => p.subject).filter(Boolean)));
    const missing = [];
    for (const subject of want) {
      let node = findSubjectNode(subject);
      const projection = subjectProjection(subject);
      if (!node) {
        await addNode({
          type: "subject", ...projection,
          examBoard: "", qualification: projection.qualification || "", customized: false, officialCourse: null,
          createdAt: Date.now(), updatedAt: Date.now()
        });
        node = findSubjectNode(subject);
      } else if (
        node.name !== projection.name
        || (node.level || "") !== (projection.level || "")
        || (projection.qualification && node.qualification !== projection.qualification)
      ) {
        node = { ...node, ...projection, updatedAt: Date.now() };
        await addNode(node);
      }
      // Level answers the qualification question by itself. Only ask when the
      // subject has neither a level nor any stored qualification.
      const qualification = projection.qualification || qualificationLabel(qualificationForLevel(node?.level || "")) || (node && node.qualification) || "";
      if (!qualification) missing.push(subject);
    }
    if (missing.length === 0) return;

    let answer = null;
    if (missing.length === 1) {
      answer = await dialog.prompt(`Is ${missing[0]} GCSE or A-Level?`, "GCSE");
    } else {
      answer = await dialog.prompt(`What level are these subjects: ${missing.join(", ")}?\n(GCSE or A-Level - drives the grade labels)`, "GCSE");
    }
    if (answer === null) return; // user declined
    const qual = (answer || "").trim();
    if (!qual) return;
    const level = qualificationLabel(normalizeQualificationId(qual)) || qual;
    const renamed = new Map();
    for (const subject of missing) {
      const record = recordFor(subject);
      // Write the answer back to the subject row so the sidebar and every other
      // tool see the same level, not just this tracker node.
      if (record && !record.level && typeof setSubjectLevel === "function") {
        try {
          const updated = await setSubjectLevel(record.id, level);
          if (updated) renamed.set(subject, updated.key);
        } catch { /* collide/rename failed: keep the node-level answer below */ }
      }
      const nodes = (await getAllNodes()) || [];
      const node = nodes.find((n) => n.type === "subject" && record && (n.subjectId === record.id || subjectKeyMatches(n.subject, record.key)))
        || nodes.find((n) => n.type === "subject" && n.subject === subject);
      if (node) await addNode({ ...node, level, qualification: level, updatedAt: Date.now() });
    }
    if (renamed.size) {
      if (focusedSubject && renamed.has(focusedSubject)) focusedSubject = renamed.get(focusedSubject);
      await loadPapers();
    }
    await loadSubjects();
  }

  function renderMainRow(sitting, showSubject, noteOpen, cacheSrc) {
    const course = resolveSittingCourse(sitting);
    const yearNum = numberEq(sitting.year);
    const effectiveSeries = boundarySeriesFor(sitting, course);
    const decision = Exam.decisionFor(course, yearNum, effectiveSeries, sitting);
    const gb = decision.hasTable ? decision.table : null;

    const avg = sittingAverage(sitting);
    const avgEl = avg !== null
      ? `<span style="color:${avg < 60 ? "#ff8c8c" : "var(--accent)"};font-weight:700;">${avg}%</span>`
      : `<span class="tracker-sitting-badge">&ndash;</span>`;
    const achievedEl = subjectGradeChip(sitting, gb) || `<span class="tracker-sitting-badge">&ndash;</span>`;

    const tr = document.createElement("tr");
    tr.className = "row-main";
    const annotatedSitting = annotateSitting(sitting);
    const boundarySitting = effectiveSeries && !annotatedSitting.series
      ? { ...annotatedSitting, series: effectiveSeries }
      : annotatedSitting;
    tr.dataset.courseId = String(annotatedSitting.courseId || "");
    tr.dataset.seriesId = String(annotatedSitting.seriesId || "");

    const cells = [];
    if (showSubject) {
      cells.push(td(`<span class="sit-subject">${escapeHtml(sitting.subject || "Unassigned")}</span>`, "col-subject"));
    }
    if (cols.sitting) {
      cells.push(td(`<span class="sit-session">${sessionTitle(sitting)}</span>`, "col-session"));
    }
    cells.push(td(`<div class="sit-papers">${scoreSummary(sitting)}</div>`, "col-papers"));
    if (cols.achieved) {
      cells.push(td(achievedEl, "col-achieved"));
    }
    if (cols.boundary) {
      cells.push(td(boundaryBadges(sitting.subject, decision, boundarySitting), "col-boundary"));
    }
    if (cols.avg) {
      cells.push(td(avgEl, "col-avg"));
    }

    const hasNote = !!sitting.notes;
    const actionsCell = document.createElement("td");
    actionsCell.className = "col-actions";
    actionsCell.innerHTML =
      (hasNote ? `<button class="row-btn note-toggle ${noteOpen ? "open" : ""}" data-act="note" title="${noteOpen ? "Collapse" : "Expand"} note">` +
        `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 15.7v-5.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="7.1" r="1.3" fill="currentColor"/></svg>` +
        `</button>` : "") +
      `<button class="row-btn" data-act="edit" title="Edit">&#9998;</button>` +
      `<button class="row-btn danger" data-act="del" title="Delete">&#10005;</button>`;
    if (hasNote) {
      actionsCell.querySelector('[data-act="note"]').addEventListener("click", () => toggleNote(sitting));
    }
    actionsCell.querySelector('[data-act="edit"]').addEventListener("click", () => openModal(sitting));
    actionsCell.querySelector('[data-act="del"]').addEventListener("click", () => removePaper(sitting));
    cells.push(actionsCell);

    for (const c of cells) tr.appendChild(c);

    let note = null;
    if (hasNote) {
      note = document.createElement("tr");
      note.className = "note-row";
      const ntd = document.createElement("td");
      ntd.colSpan = cells.length;
      ntd.innerHTML = `<div class="note-inner"></div>`;
      ntd.firstChild.textContent = sitting.notes;
      note.appendChild(ntd);
    }
    return { main: tr, note };
  }

  function boundaryBadges(subject, decision, sitting) {
    diag("R? ", "boundaryBadges {subject: " + subject + ", sittingCourseId: " + (sitting && sitting.courseId) + ", decisionHasTable: " + (decision && decision.hasTable) + "}");
    const aim = aimFor(subject);
    const model = Exam.getBoundaryDisplayModel({ sitting, selectedGrades: aim });
    diag("R? ", "boundaryBadges model.state=" + model.state + ", model.reason=" + (model.reason || "none") + ", hasTable=" + !!model.table);
    if (decision && decision.hasTable) {
      const d = decision.table;
      if (d && Array.isArray(d.gradesInOrder) && d.gradesInOrder.length) {
        const picks = aim.length ? aim : defaultDisplayGrades(d);
        if (picks.length) {
          const projected = decision.kind === "projected" || model.projected;
          const cls = `tracker-sitting-badge bnd${projected ? " bnd-proj" : ""}`;
          const title = (projected ? "Official boundary · projected from newest published series" : "Fetched boundary") +
            ` · ${boundsTooltip(d)}`;
          return picks.map((pick) => {
            const mark = Exam.findGradeMark(d, pick);
            return `<span class="${cls}" title="${escapeHtml(title)}">${escapeHtml(pick)}${mark != null ? ` &ge; ${escapeHtml(String(mark))}` : " &ge; &ndash;"}</span>`;
          }).join("");
        }
      }
    }
    if (model.state === "unknown") {
      const pending = warmRunning;
      if (pending && sitting && sitting.year != null && sitting.year !== "") {
        return `<span class="tracker-sitting-badge bnd bnd-pending" title="Fetching the official boundary from the exam board">Fetching&hellip;</span>`;
      }
      const reasonText = model.tip || (decision && decision.tip) || model.reason || "No boundary data";
      const reasonLabel = model.reason === "NO_BOUNDARIES_PUBLISHED"
        ? "No summer exams"
        : "Unavailable";
      // Mock/specimen rows have no official series by definition; do not let
      // them bury the real acquisition failures in the console.
      const expectedUnknown = model.reason === "mock-specimen" || model.reason === "NO_BOUNDARIES_PUBLISHED";
      const warnKey = `${sitting && (sitting.id || sitting.paperId || sitting.key) || subject}|${model.reason || "unknown"}`;
      if (!expectedUnknown && !warnedBoundaryFailures.has(warnKey)) {
        warnedBoundaryFailures.add(warnKey);
        console.warn(
          `[NEURONET boundary-failure] ${subject || "?"} | ${sitting && sitting.year != null ? sitting.year : "year?"} ${sitting && sitting.series || "series?"} | reason=${model.reason || "unknown"} | decision=${decision && decision.reason || "none"} | course=${sitting && sitting.courseId || "none"} | seriesId=${sitting && sitting.seriesId || "none"}`,
          {
            decision: decision ? {
              kind: decision.kind || null,
              reason: decision.reason || null,
              tip: decision.tip || null,
              hasTable: !!decision.hasTable,
              source: decision.sourceLabel || null
            } : null,
            model: {
              state: model.state,
              reason: model.reason || null,
              courseId: model.courseId || null,
              seriesId: model.seriesId || null,
              source: model.source || null
            },
            rawSitting: sitting
          }
        );
      }
      return `<span class="tracker-sitting-badge bnd bnd-unknown" title="${escapeHtml(reasonText)}" aria-label="Boundary unavailable: ${escapeHtml(reasonText)}">Boundary: &mdash; <span class="tracker-boundary-note">(${escapeHtml(reasonLabel)})</span></span>`;
    }
    const table = model.table || (decision && decision.table);
    const badgeClass = `tracker-sitting-badge bnd${model.projected ? " bnd-proj" : ""}`;
    const badgeTitle = (model.projected
      ? `${model.source || "Official"} · projected from newest published series`
      : (model.source || "Fetched boundary")) + (table ? ` · ${boundsTooltip(table)}` : "");
    if (aim.length && table) {
      const items = aim.map((label) => ({ label, mark: Exam.findGradeMark(table, label) }));
      const missing = items.filter((x) => x.mark == null);
      if (missing.length) {
        console.warn("[NEURONET boundary-failure]", {
          subject: subject || null,
          year: sitting && sitting.year != null ? sitting.year : null,
          series: sitting && sitting.series || null,
          courseId: sitting && sitting.courseId || null,
          seriesId: sitting && sitting.seriesId || null,
          requestedGrades: missing.map((x) => x.label),
          availableGrades: table.gradesInOrder || Object.keys(table.grades || {}),
          reason: "REQUESTED_GRADE_MARK_MISSING",
          rawSitting: sitting
        });
      }
      if (items.length) {
        return items.map((x) =>
          `<span class="${badgeClass}" title="${escapeHtml(badgeTitle)}">${escapeHtml(x.label)} &ge; ${x.mark != null ? escapeHtml(String(x.mark)) : "&ndash;"}</span>`
        ).join("");
      }
    }
    // No explicit aim: show only the highest grade. The full table is in the
    // badge tooltip; lower grades are opt-in through Customise.
    const defaultPicks = table ? defaultDisplayGrades(table) : [];
    if (defaultPicks.length) {
      return defaultPicks.map((label) => {
        const mark = Exam.findGradeMark(table, label);
        return `<span class="${badgeClass}" title="${escapeHtml(badgeTitle)}">${escapeHtml(label)}${mark != null ? ` &ge; ${escapeHtml(String(mark))}` : ""}</span>`;
      }).join("");
    }
    const defaultGrade = model.defaultGrade || (table && table.gradesInOrder ? table.gradesInOrder[0] : null);
    const mark = table && defaultGrade ? Exam.findGradeMark(table, defaultGrade) : (decision && decision.top);
    if (mark == null) {
      console.warn("[NEURONET boundary-failure]", {
        subject: subject || null,
        year: sitting && sitting.year != null ? sitting.year : null,
        series: sitting && sitting.series || null,
        courseId: sitting && sitting.courseId || null,
        seriesId: sitting && sitting.seriesId || null,
        requestedGrade: defaultGrade || null,
        availableGrades: table && (table.gradesInOrder || Object.keys(table.grades || {})),
        reason: "DEFAULT_GRADE_MARK_MISSING",
        rawSitting: sitting
      });
    }
    const label = defaultGrade || highestGradeLabel(subject);
    return `<span class="${badgeClass}" title="${escapeHtml(badgeTitle)}">${escapeHtml(label)}${mark != null ? ` &ge; ${escapeHtml(String(mark))}` : ""}</span>`;
  }

  function td(html, cls) {
    const c = document.createElement("td");
    if (cls) c.className = cls;
    c.innerHTML = html;
    return c;
  }

  function toggleNote(sitting) {
    const id = sitting.id;
    if (expandedNotes.has(id)) expandedNotes.delete(id);
    else expandedNotes.add(id);
    renderPapers();
  }

  // ---- modal (add / edit a sitting) ----
  function openModal(sitting) {
    editingId = sitting ? sitting.id : null;
    slotSeq = (sitting && sitting.results) ? sitting.results.map((r) => r.paper || "").filter(Boolean) : [];
    el.modalTitle.textContent = editingId ? "Edit sitting" : "Add sitting";

    const initSubject = sitting ? (sitting.subject || "") : (focusedSubject || "");
    el.formSubject.value = initSubject;
    el.formYear.value = sitting ? (sitting.year ?? "") : "";
    el.formSeries.value = sitting ? (sitting.series || "") : "";
    el.formNotes.value = sitting ? (sitting.notes || "") : "";

    const slots = sitting ? (sitting.results || []) : [];
    el.slotList.innerHTML = "";
    const premade = sitting ? null : coursePapers(initSubject);
    if (premade && premade.length) {
      premade.forEach((p) => addSlotRow(null, { paper: p.label, maxMark: p.maxMark }));
    } else if (slots.length === 0) addSlotRow();
    else slots.forEach((r) => addSlotRow(r));

    el.formMsg.textContent = "";
    el.modal.classList.add("open");
    setTimeout(() => el.formSubject.focus(), 0);
  }

  function todayDate() {
    return new Date().toISOString().slice(0, 10);
  }

  function addSlotRow(result, preset) {
    const idx = el.slotList.children.length;
    const row = document.createElement("div");
    row.className = "tracker-slot-editor";
    row.dataset.slot = idx;

    const att = (result && result.attempts) ? result.attempts : [];
    const base = result || {};
    const fresh = att.length === 0;
    const baseMax = fresh && preset && preset.maxMark != null ? preset.maxMark : null;

    let attemptsHTML = "";
    const list = att.length ? att : [{ score: base.score, maxMarks: base.maxMarks, date: base.date }];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const maxVal = a.maxMarks != null ? a.maxMarks : baseMax;
      const dateVal = a.date || (fresh && i === 0 ? todayDate() : "");
      attemptsHTML +=
        `<div class="attempt-row">` +
        `<label style="flex:none;font-size:0.75rem;color:var(--text-muted);">${i === 0 ? "1st" : i === 1 ? "2nd" : (i + 1) + "th"}:</label>` +
        `<input data-att-score class="tracker-att-score" type="number" placeholder="Score" value="${a.score != null ? escapeHtml(String(a.score)) : ""}" />` +
        `<input data-att-max class="tracker-att-max" type="number" placeholder="Max" value="${maxVal != null ? escapeHtml(String(maxVal)) : ""}" />` +
        `<input data-att-date class="tracker-att-date" type="text" placeholder="Date" value="${dateVal ? escapeHtml(String(dateVal)) : ""}" />` +
        `<button class="tracker-att-del" type="button" title="Remove attempt">&times;</button>` +
        `</div>`;
    }

    const usedNames = new Set(slotSeq);
    let paperVal = (preset && preset.paper) || base.paper || "";
    if (!paperVal) {
      let n = 1;
      while (usedNames.has("Paper " + n)) n++;
      paperVal = "Paper " + n;
    }
    usedNames.add(paperVal);

    row.innerHTML =
      `<div class="head">` +
      `<input class="tracker-slot-paper" type="text" placeholder="Paper name" value="${escapeHtml(paperVal)}" />` +
      `<button type="button" class="tracker-slot-del" title="Remove paper">Remove</button>` +
      `</div>` +
      `<div class="tracker-att-list">${attemptsHTML}</div>` +
      `<button type="button" class="tracker-att-add">+ Attempt</button>`;

    row.querySelector(".tracker-slot-del").addEventListener("click", () => row.remove());
    row.querySelector(".tracker-att-add").addEventListener("click", () => {
      const wrap = row.querySelector(".tracker-att-list");
      const div = document.createElement("div");
      div.className = "attempt-row";
      div.innerHTML =
        `<label style="flex:none;font-size:0.75rem;color:var(--text-muted);">${wrap.children.length + 1}-th:</label>` +
        `<input data-att-score type="number" placeholder="Score" />` +
        `<input data-att-max type="number" placeholder="Max" />` +
        `<input data-att-date type="text" placeholder="Date" value="${todayDate()}" />` +
        `<button class="tracker-att-del" type="button" title="Remove attempt">&times;</button>`;
      div.querySelector(".tracker-att-del").addEventListener("click", () => div.remove());
      wrap.appendChild(div);
    });
    row.querySelectorAll(".tracker-att-del").forEach((b) =>
      b.addEventListener("click", (e) => {
        const wrap = row.querySelector(".tracker-att-list");
        if (wrap.children.length <= 1) return;
        e.target.closest(".attempt-row").remove();
      })
    );

    el.slotList.appendChild(row);
  }

  function closeModal() {
    el.modal.classList.remove("open");
    editingId = null;
  }

  async function collectSitting() {
    const subject = resolveSubjectInput(el.formSubject.value);
    const yearRaw = el.formYear.value.trim();
    const year = yearRaw === "" ? null : Number(yearRaw);
    const series = el.formSeries.value;
    const notes = el.formNotes.value.trim();
    const examBoard = boardFor(subject);
    const qualification = qualFor(subject);

    if (!subject) { flash("Subject is required.", false); return null; }
    if ((year !== null && !Number.isFinite(year))) { flash("Enter a valid year.", false); return null; }

    const gradeBoundaries = resolveBoundaryTable(subject, year, series) || null;
    let boundary = gradeBoundaries ? topGradeOf(gradeBoundaries) : null;
    if (boundary === null) {
      const existing = editingId && papers.find((p) => p.id === editingId);
      const existingBoundary = existing ? numberEq(existing.gradeBoundary) : null;
      if (existingBoundary !== null && existingBoundary !== 0) boundary = existingBoundary;
      else {
        const sittingLabel = [year, series].filter(Boolean).join(" ") || "this sitting";
        const continueManual = await dialog.confirm(
          `No official grade-boundary data is available for ${subject} (${sittingLabel}). You will need to enter the boundary yourself.`,
          "Enter manually",
          "primary"
        );
        if (!continueManual) { flash("Sitting not saved: a boundary is required.", false); return null; }
        const raw = await dialog.prompt(
          `Enter the top-grade boundary mark for ${subject} (${sittingLabel}). This value will be saved with this sitting.`,
          ""
        );
        if (raw === null || raw.trim() === "") { flash("Sitting not saved: enter a boundary mark.", false); return null; }
        boundary = Number(raw.trim());
        if (!Number.isFinite(boundary) || boundary < 0) {
          flash("Sitting not saved: the boundary must be a non-negative number.", false);
          return null;
        }
      }
    }

    const results = [];
    for (const row of el.slotList.querySelectorAll(".tracker-slot-editor")) {
      const paper = row.querySelector(".tracker-slot-paper").value.trim();
      if (!paper) continue;
      const attempts = [];
      for (const ar of row.querySelectorAll(".attempt-row")) {
        const score = ar.querySelector("[data-att-score]").value.trim();
        const max = ar.querySelector("[data-att-max]").value.trim();
        if (score === "" && max === "") continue;
        if (score === "" || max === "") { flash("Each attempt needs both score and max.", false); return null; }
        const nScore = Number(score), nMax = Number(max);
        if (!Number.isFinite(nScore) || !Number.isFinite(nMax)) { flash("Scores must be numbers.", false); return null; }
        attempts.push({ score: nScore, maxMarks: nMax, date: ar.querySelector("[data-att-date]").value.trim() });
      }
      if (attempts.length === 0) continue;
      results.push({
        paper,
        score: attempts[attempts.length - 1].score,
        maxMarks: attempts[attempts.length - 1].maxMarks,
        date: attempts[attempts.length - 1].date,
        attempts
      });
    }

    return { subject, year, series, gradeBoundary: boundary, gradeBoundaries, notes, examBoard, qualification, results };
  }

  function flash(text, ok) {
    el.formMsg.textContent = text;
    el.formMsg.className = "tracker-form-msg " + (ok ? "ok" : "err");
    clearTimeout(flash._t);
    flash._t = setTimeout(() => { el.formMsg.textContent = ""; }, 3000);
  }

  async function save() {
    const data = await collectSitting();
    if (!data) return;
    const now = nowISO();
    if (editingId) {
      const existing = papers.find((p) => p.id === editingId);
      await persist({
        ...existing,
        ...data,
        id: editingId,
        createdAt: existing ? existing.createdAt : now
      });
      flash("Saved.", true);
    } else {
      await persist({ ...data, id: `paper-${crypto.randomUUID()}`, createdAt: now });
      flash("Added.", true);
    }
    await ensureSubjectMeta(data.subject, {
      examBoard: data.examBoard || "",
      qualification: data.qualification || qualFor(data.subject)
    });
    closeModal();
    renderPapers();
    if (window.__neuronetRefreshSubjects) window.__neuronetRefreshSubjects();
  }

  // ---- stats ----
  function bestAttemptScore(result) {
    const list = (result.attempts && result.attempts.length ? result.attempts : [result]);
    return list.map((a) => ({ score: numberEq(a.score), max: numberEq(a.maxMarks) }))
      .filter((a) => a.score !== null && a.max !== null && a.max > 0)
      .reduce((best, a) => (best === null || pct(a.score, a.max) > pct(best.score, best.max) ? a : best), null);
  }

  function renderStats() {
    const bySubject = {};
    for (const p of papers) {
      (bySubject[p.subject || "Unassigned"] = bySubject[p.subject || "Unassigned"] || []).push(p);
    }
    el.statsGrid.innerHTML = "";
    const names = Object.keys(bySubject).sort();
    if (names.length === 0) {
      el.statsGrid.innerHTML = '<div class="tracker-empty">No data yet. Add some sittings.</div>';
      return;
    }
    for (const subject of names) {
      const set = bySubject[subject];
      const bests = [];
      const gradeCounts = {};
      let projCount = 0, realCount = 0;
      for (const s of set) {
        const gb = effectiveTable(s);
        const hasT = !!(gb && Array.isArray(gb.gradesInOrder) && gb.gradesInOrder.length && gb.grades && typeof gb.grades === "object");
        for (const r of s.results || []) {
          const b = bestAttemptScore(r);
          if (!b) bests.push(null);
          else bests.push(b);
        }
        if (hasT) {
          const sg = subjectGrade(s, gb);
          if (sg) {
            if (sg.real) { gradeCounts[sg.grade] = (gradeCounts[sg.grade] || 0) + 1; realCount++; }
            else { gradeCounts[sg.grade] = (gradeCounts[sg.grade] || 0) + 1; projCount++; }
          }
        }
      }
      const seen = bests.filter((b) => b !== null);
      const avg = seen.length ? Math.round(seen.reduce((m, b) => m + pct(b.score, b.max), 0) / seen.length) : null;
      const max = seen.length ? Math.max(...seen.map((b) => pct(b.score, b.max))) : null;
      const min = seen.length ? Math.min(...seen.map((b) => pct(b.score, b.max))) : null;

      const dist = Object.keys(gradeCounts).sort().map((g) => `${g}\u00d7${gradeCounts[g]}`).join(" ");
      const projNote = projCount ? ` <em style="color:var(--text-muted);font-size:0.72rem;">includes ${projCount} projected</em>` : "";

      const card = document.createElement("div");
      card.className = "tracker-stat-card";
      card.innerHTML =
        `<h4>${escapeHtml(subject)} <span class="count" style="font-size:0.75rem;color:var(--text-muted);">${set.length} sitting${set.length===1?"":"s"}</span></h4>` +
        `<div class="stat">${avg !== null ? avg + "%" : "&ndash;"}</div>` +
        `<div class="stat-sub">average (best per paper)</div>` +
        (max !== null
          ? `<div class="tracker-bar"><div style="width:${Math.max(4, max)}%"></div></div>` +
            `<div class="tracker-trend">best ${max}% &middot; lowest ${min}%</div>`
          : "") +
        (dist ? `<div class="tracker-trend" style="margin-top:4px;">grades <b>${escapeHtml(dist)}</b>${projNote}</div>` : "");
      el.statsGrid.appendChild(card);
    }
  }

  // ---- export / import ----
  function exportData() {
    const data = {
      type: "neuronet-pastpapers",
      version: 4,
      exportedAt: nowISO(),
      subjects: subjectNodes.map((n) => {
        const key = n.subject || n.name;
        const record = recordFor(key);
        return {
          key,
          name: record?.name || n.name || key,
          level: record?.level || n.level || "",
          examBoard: n.examBoard || "",
          qualification: n.qualification || "",
          customized: n.customized || false,
          officialCourse: n.officialCourse ?? null,
          createdAt: n.createdAt, updatedAt: n.updatedAt
        };
      }),
      sittings: papers.map((p) => ({
        subject: p.subject,
        year: p.year,
        series: p.series,
        label: p.label || null,
        gradeBoundary: p.gradeBoundary,
        gradeBoundaries: p.gradeBoundaries || null,
        examBoard: p.examBoard,
        notes: p.notes,
        results: p.results,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt
      }))
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "past-papers-tracker.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importDataFile(file) {
    const text = await file.text();
    let data;
    try { data = JSON.parse(text); } catch (e) { flash("Invalid JSON file.", false); return; }
    if (data.type && data.type !== "neuronet-pastpapers") { flash("Unrecognised export (wrong type).", false); return; }

    // Legacy flat export (the old tracker's downloaded rows): array of rows with
    // paper1/paper2/paper3 slots. Transform via the shared importer.
    if (Array.isArray(data) && data.length && "paper1" in data[0]) {
      const { subjects, sittings } = transformRows(data);
      if (sittings.length === 0) { flash("No sittings found in file.", false); return; }
      const existingKeys = new Set(papers.map((p) => p.subject + "|" + p.year + "|" + p.series + "|" + p.gradeBoundary));
      const toAdd = sittings.filter((p) => !existingKeys.has(p.subject + "|" + p.year + "|" + p.series + "|" + p.gradeBoundary));
      if (toAdd.length === 0) { flash("Nothing new to import (all sittings already exist).", false); return; }
      await persistMany(toAdd);
      for (const s of subjects) {
        if (!(await subjectNodeExists(s.name))) await addNode(s);
      }
      await loadSubjects();
      await ensureQualifications();
      flash(`Imported ${toAdd.length} sitting${toAdd.length === 1 ? "" : "s"} across ${subjects.length} subjects. Set each subject's exam board once.`, true);
      renderPapers();
      if (window.__neuronetRefreshSubjects) window.__neuronetRefreshSubjects();
      return;
    }

    let imported = [];
    if (Array.isArray(data)) {
      // v1-style export: array of papers
      imported = data;
    } else if (Array.isArray(data.sittings)) {
      imported = data.sittings;
    } else {
      flash("Unrecognised export format.", false);
      return;
    }

    const valid = imported.filter((p) => p && p.subject);
    if (valid.length === 0) { flash("No sittings found in file.", false); return; }

    const existingKeys = new Set(papers.map((p) => p.subject + "|" + p.year + "|" + p.series));
    const toAdd = valid.filter((p) => !existingKeys.has(p.subject + "|" + p.year + "|" + p.series));
    if (toAdd.length === 0) { flash("Nothing new to import (all sittings already exist).", false); return; }

    for (const p of toAdd) {
      p.id = `paper-${crypto.randomUUID()}`;
      if (!Array.isArray(p.results)) p.results = [];
    }
    await persistMany(toAdd);

    for (const p of toAdd) {
      if (p.examBoard) await setSubjectBoard(p.subject, p.examBoard);
    }

    // Ensure a subject node exists for every imported subject, applying any
    // board / qualification carried in the file.
    const subjectMeta = {};
    for (const s of (data.subjects || [])) {
      const key = s && (s.key || s.name);
      if (key) subjectMeta[key] = s;
    }
    for (const subject of new Set(toAdd.map((p) => p.subject).filter(Boolean))) {
      const meta = subjectMeta[subject] || subjectMeta[recordFor(subject)?.key || ""] || {};
      const projection = subjectProjection(subject, meta.qualification);
      if (!(await subjectNodeExists(subject))) {
        await addNode({
          type: "subject", ...projection,
          examBoard: meta.examBoard || "",
          qualification: projection.qualification || meta.qualification || "",
          customized: meta.customized || false,
          officialCourse: meta.officialCourse ?? null,
          createdAt: Date.now(), updatedAt: Date.now()
        });
      } else if (meta.examBoard || meta.qualification || meta.customized || meta.officialCourse) {
        await setSubjectMeta(subject, meta);
      }
    }

    await loadSubjects();
    await ensureQualifications();
    flash(`Imported ${toAdd.length} sitting${toAdd.length === 1 ? "" : "s"}.`, true);
    renderPapers();
    if (window.__neuronetRefreshSubjects) window.__neuronetRefreshSubjects();
  }

  async function setSubjectMeta(name, meta) {
    const nodes = (await getAllNodes()) || [];
    const record = recordFor(name);
    const existing = nodes.find((n) => n.type === "subject" && record && n.subjectId === record.id)
      || nodes.find((n) => n.type === "subject" && (n.subject === name || (!record && n.name === name)));
    const projection = subjectProjection(name, meta.qualification);
    if (!existing) {
      await addNode({
        type: "subject", ...projection,
        examBoard: meta.examBoard || "",
        qualification: projection.qualification || meta.qualification || "",
        customized: meta.customized || false,
        officialCourse: meta.officialCourse ?? null,
        createdAt: Date.now(), updatedAt: Date.now()
      });
    } else {
      await addNode({
        ...existing,
        ...projection,
        examBoard: meta.examBoard ?? existing.examBoard ?? "",
        qualification: projection.qualification || (meta.qualification ?? existing.qualification ?? ""),
        customized: meta.customized ?? existing.customized ?? false,
        officialCourse: meta.officialCourse ?? existing.officialCourse ?? null,
        updatedAt: Date.now()
      });
    }
    await loadSubjects();
  }

  async function subjectNodeExists(name) {
    const nodes = (await getAllNodes()) || [];
    const record = recordFor(name);
    if (record) {
      return nodes.some((n) => n.type === "subject" && (n.subjectId === record.id || subjectKeyMatches(n.subject, record.key)));
    }
    return nodes.some((n) => n.type === "subject" && n.subject === name);
  }

  // ---- wire up ----
  function wire() {
    el.papersBtn.addEventListener("click", () => showView("papers"));
    el.statsBtn.addEventListener("click", () => showView("stats"));
    if (el.progressBtn) el.progressBtn.addEventListener("click", () => showView("progress"));
    el.addBtn.addEventListener("click", () => openModal(null));
    el.dropBtn.addEventListener("click", () => setAllNotes(true));
    el.collapseBtn.addEventListener("click", () => setAllNotes(false));
    el.saveBtn.addEventListener("click", save);
    el.cancelBtn.addEventListener("click", () => closeModal());
    el.modalClose.addEventListener("click", () => closeModal());
    el.modalOverlay.addEventListener("click", () => closeModal());

    // ---- link-to-official-subject picker (persistent popover) ----
    el.linkArea.addEventListener("click", (e) => {
      const pill = e.target.closest(".tracker-link-pill");
      if (!pill) return;
      e.preventDefault();
      e.stopPropagation();
      if (pill.dataset.act === "suggest") {
        if (linkHint) applyOfficialCourse(focusedSubject, linkHint);
      } else {
        openLinkPicker(focusedSubject);
      }
    });
    el.linkFilter.addEventListener("input", () => renderLinkPickerList());
    el.linkFilters.addEventListener("click", (e) => {
      const ch = e.target.closest(".tracker-chip");
      if (!ch) return;
      const f = ch.dataset.f || "";
      if (f === "") {
        chipTokens.clear();
        el.linkFilter.value = "";
      } else {
        const typed = normalizeSearch(el.linkFilter.value);
        const typedTokens = typed ? typed.split(/\s+/).filter(Boolean) : [];
        const inTyped = typedTokens.includes(f) || (f === "pearson" && typedTokens.some((t) => t.includes("edexcel")));
        if (chipTokens.has(f) || inTyped) {
          chipTokens.delete(f);
          const keep = typedTokens.filter((t) => t !== f && !(f === "pearson" && t.includes("edexcel")));
          el.linkFilter.value = keep.join(" ");
        } else {
          chipTokens.add(f);
        }
      }
      renderLinkPickerList();
    });
    el.linkList.addEventListener("click", (e) => {
      const item = e.target.closest(".tracker-course-item");
      if (!item) return;
      const c = availableCourses().find(
        (x) => x.board === item.dataset.board && x.qual === item.dataset.qual &&
          x.code === item.dataset.code && normalizeTitle(x.title) === normalizeTitle(item.dataset.title) &&
          String(x.tier || "") === String(item.dataset.tier || "")
      );
      if (c) applyOfficialCourse(focusedSubject, c);
    });
    el.unlinkBtn.addEventListener("click", () => unlinkOfficialCourse(focusedSubject));
    el.addSlotBtn.addEventListener("click", () => addSlotRow(null));
    el.exportBtn.addEventListener("click", exportData);
    el.importBtn.addEventListener("click", () => el.importFile.click());

    // ---- table customise popover (persistent element, bound once) ----
    el.colsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      closeLinkPicker();
      if (el.colsPop.hidden) {
        renderBoundaryChips();
        renderColList();
        el.colsPop.hidden = false;
      } else {
        el.colsPop.hidden = true;
      }
    });
    el.colsPop.addEventListener("click", (e) => {
      // Stop the click from reaching the document-level outside-click handler,
      // which uses e.target.closest(".tracker-cus-wrap") to decide whether to
      // close. Toggling a chip re-renders the chip list (toggleAim ->
      // renderPapers -> renderBoundaryChips), detaching the clicked node BEFORE
      // the event finishes bubbling, so closest() returns null and the popover
      // gets wrongly closed on every grade pick. Clicking inside the popover
      // must never close it.
      e.stopPropagation();
      const chip = e.target.closest(".tracker-grade-chip");
      if (chip) {
        toggleAim(focusedSubject, chip.dataset.g);
        renderBoundaryChips();
        return;
      }
      const colBtn = e.target.closest(".tracker-col-toggle");
      if (colBtn) {
        cols = loadCols();
        cols[colBtn.dataset.col] = !cols[colBtn.dataset.col];
        saveCols();
        renderColList();
        renderPapers();
      }
    });
    el.cusReset.addEventListener("click", () => {
      cols = { ...COL_DEFAULTS };
      saveCols();
      aimGrades = {};
      saveAimGrades();
      renderColList();
      renderBoundaryChips();
      renderPapers();
    });
    document.addEventListener("click", (e) => {
      if (el.colsPop && !el.colsPop.hidden && !e.target.closest(".tracker-cus-wrap")) el.colsPop.hidden = true;
      if (el.linkPop && !el.linkPop.hidden && !e.target.closest(".tracker-link-area")) el.linkPop.hidden = true;
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (el.colsPop) el.colsPop.hidden = true;
      if (el.linkPop) el.linkPop.hidden = true;
    });
    el.importFile.addEventListener("change", async () => {
      if (el.importFile.files[0]) await importDataFile(el.importFile.files[0]);
      el.importFile.value = "";
    });

    // ---- join the ONE shared exam-data fetch model ----
    // The customise popover bails out with "fetching… wait" if the shared fetch
    // (this page's picker, the auto-warm, or a fetch running in the scraper tab
    // in another browser tab) is mid-flight, and both modals re-render live as
    // series land in the cache. Throttled so a long sweep doesn't repaint the
    // whole table per job.
    let bsPending = false;
    let bsTimer = null;
    Exam.onStatus(() => {
      if (bsPending) return;
      bsPending = true;
      bsTimer = setTimeout(() => {
        bsPending = false;
        renderBoundaryChips();
        // Status changes belong to the main tracker table too. Without this,
        // rows stay on their first `Boundary: --` paint while the fetch runs.
        renderPapers();
        if (el.linkPop && !el.linkPop.hidden) showLinkStatus(sweepMessage(Exam.status()));
      }, 150);
    });
    let bcPending = false;
    let bcTimer = null;
    Exam.onChanged(() => {
      if (bcPending) return;
      bcPending = true;
      bcTimer = setTimeout(() => {
        bcPending = false;
        renderLinkPickerList();
        renderPapers();
      }, 150);
    });
  }

  // ---- init ----
  async function init() {
    await Exam.init();
    wire();
    await loadPapers();
    await loadSubjects();
    await ensureQualifications();
    renderPapers();
    // Start catalogue discovery and boundary warming independently. Linked
    // sittings already carry their canonical courseId, so they must not wait
    // for a slow/unreachable board catalogue before their boundaries fetch.
    const catalogueLoad = loadSubjectCatalogues();
    // Targeted auto-warm for the rows' own series. Single-flight, decoupled
    // from the render path (see runWarmFlight), so it can neither re-enter a
    // render nor loop. This is the ONLY background fetcher the tracker runs:
    // the full board-wide sweep is triggered on demand by the link picker
    // (loadLinkPickerCourses), never from init. Firing it here stormed the whole
    // AQA history (proxy + CORS fallback per series) plus OCR/Pearson PDF
    // parses on every scope, janking the main thread for a minute+.
    scheduleWarm();
    // Once catalogues arrive, make a second pass for informal/unlinked rows
    // that could not be resolved during the first pass.
    await catalogueLoad;
    scheduleWarm();
  }

  if (typeof context.onload === "function") {
    context.onload(init());
  } else {
    init();
  }

  return { load: init, reload: () => init() };
}
