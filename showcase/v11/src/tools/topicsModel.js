// Pure helpers for the Topics tool.
//
// A topic is a broad curricular area (e.g. "Cell biology"), optionally tied to
// a canonical Subject. Topics are deliberately *not* tags or Memory SRS items:
// they never leak into study queues. Revisions are manual,
// student-reported events only — they are not mastery, not recall evidence,
// and are never inferred from activity elsewhere in the app.

import { collapseWhitespace, compareSubjectRecords, subjectKeyMatches, subjectOptionLabel } from "../subjectModel.js";

export const MAX_TOPIC_TITLE_LENGTH = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

function makeId(kind) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Local `YYYY-MM-DD` key for a date/timestamp (defaults to now). */
export function toDateKey(value = Date.now()) {
  const date = value instanceof Date ? value : new Date(value);
  const target = Number.isNaN(date.getTime()) ? new Date() : date;
  const pad = (part) => String(part).padStart(2, "0");
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
}

/** Validate a local `YYYY-MM-DD` key, returning it or "" when not a real date. */
export function normalizeLocalDateKey(value) {
  const raw = String(value ?? "").trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (!match) return "";
  const [year, month, day] = match[1].split("-").map(Number);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return "";
  return match[1];
}

/** Trim/collapse whitespace and cap length, so titles stay one tidy line. */
export function normalizeTopicTitle(value) {
  const text = collapseWhitespace(value);
  return text.length > MAX_TOPIC_TITLE_LENGTH ? text.slice(0, MAX_TOPIC_TITLE_LENGTH) : text;
}

const MAINTENANCE_KINDS = new Set(["task", "exam", "memory"]);
const MAX_MAINTENANCE_LABEL = 160;
const MAX_MAINTENANCE_ACTIVITY_ID = 200;
const MAX_MAINTENANCE_EVIDENCE_ID = 200;
const MAX_MAINTENANCE_COUNT = 100000;

function asText(value, maxLength) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function asPositiveInt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function asCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(MAX_MAINTENANCE_COUNT, Math.round(n));
}

function normalizeMaintenanceEvidence(kind, value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (kind === "task") {
    const taskId = asText(value.taskId, MAX_MAINTENANCE_EVIDENCE_ID);
    return taskId ? { taskId } : null;
  }
  if (kind === "exam") {
    // Standalone attempt evidence (Slice 1, unchanged)
    const attemptId = asText(value.attemptId, MAX_MAINTENANCE_EVIDENCE_ID);
    const questionId = asText(value.questionId, MAX_MAINTENANCE_EVIDENCE_ID);
    if (attemptId && questionId) {
      const marked = value.marked === true;
      const awardedRaw = Number(value.awardedMarks);
      const availableRaw = Number(value.availableMarks);
      return {
        attemptId,
        questionId,
        marked,
        awardedMarks: marked && Number.isFinite(awardedRaw) ? awardedRaw : null,
        availableMarks: Number.isFinite(availableRaw) && availableRaw > 0 ? availableRaw : null
      };
    }
    // Custom-test session evidence (Slice 2)
    const sessionId = asText(value.sessionId, MAX_MAINTENANCE_EVIDENCE_ID);
    if (!sessionId) return null;
    const sessionType = String(value.sessionType || "").trim().toLowerCase() === "test" ? "test" : "practice";
    const attempts = asCount(value.attempts);
    const markedCount = asCount(value.marked);
    const unmarkedCount = asCount(value.unmarked);
    if (attempts <= 0 && markedCount <= 0 && unmarkedCount <= 0) return null;
    const hasMarked = markedCount > 0;
    const awardedRaw = Number(value.awardedMarks);
    const availableRaw = Number(value.availableMarks);
    return {
      sessionId,
      sessionType,
      attempts: attempts || (markedCount + unmarkedCount),
      marked: markedCount,
      unmarked: unmarkedCount,
      awardedMarks: hasMarked && Number.isFinite(awardedRaw) ? awardedRaw : null,
      availableMarks: hasMarked && Number.isFinite(availableRaw) && availableRaw > 0 ? availableRaw : null
    };
  }
  if (kind === "memory") {
    const sessionId = asText(value.sessionId, MAX_MAINTENANCE_EVIDENCE_ID);
    if (!sessionId) return null;
    const cards = asCount(value.cards);
    const gradesRaw = value.grades && typeof value.grades === "object" && !Array.isArray(value.grades) ? value.grades : {};
    const grades = {
      easy: asCount(gradesRaw.easy),
      kinda: asCount(gradesRaw.kinda),
      didnt_know: asCount(gradesRaw.didnt_know)
    };
    const gradeSum = grades.easy + grades.kinda + grades.didnt_know;
    const normalizedCards = cards || gradeSum;
    if (normalizedCards <= 0) return null;
    return { sessionId, cards: normalizedCards, grades };
  }
  return null;
}

export function normalizeRevisionOrigin(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const kind = String(value.kind ?? "").trim().toLowerCase();
  if (!MAINTENANCE_KINDS.has(kind)) return null;
  const activityId = asText(value.activityId, MAX_MAINTENANCE_ACTIVITY_ID);
  const occurredAt = asPositiveInt(value.occurredAt);
  if (!activityId || !occurredAt) return null;
  const label = asText(value.label, MAX_MAINTENANCE_LABEL);
  const evidence = normalizeMaintenanceEvidence(kind, value.evidence);
  // Memory/session evidence is required; task/exam standalone evidence is optional for legacy safety.
  if (kind === "memory" && !evidence) return null;
  if (kind === "exam" && String(activityId).startsWith("examSession:") && !evidence) return null;
  const out = { kind, activityId };
  if (label) out.label = label;
  out.occurredAt = occurredAt;
  if (evidence) out.evidence = evidence;
  return out;
}

/**
 * Normalize one revision, or return null if it has no usable date. A missing
 * or invalid dateKey is derived from recordedAt when possible; ids are
 * preserved and only generated when absent. Legacy source is intentionally
 * not stored; valid auto-maintenance origin metadata is preserved separately,
 * and malformed origin is ignored.
 */
export function normalizeRevision(value = {}, { now = Date.now(), createId = () => makeId("rev") } = {}) {
  if (!value || typeof value !== "object") return null;
  const recordedRaw = Number(value.recordedAt);
  const recordedAt = Number.isFinite(recordedRaw) && recordedRaw > 0 ? Math.round(recordedRaw) : null;
  let dateKey = normalizeLocalDateKey(value.dateKey);
  if (!dateKey && recordedAt) dateKey = toDateKey(recordedAt);
  if (!dateKey) return null;
  const idRaw = String(value.id ?? "").trim();
  const id = idRaw || String(createId() || "").trim() || makeId("rev");
  const revision = {
    id,
    dateKey,
    recordedAt: recordedAt ?? (Number(now) || Date.now())
  };
  const origin = normalizeRevisionOrigin(value.origin);
  if (origin) revision.origin = origin;
  return revision;
}

export function normalizeRevisions(value, options = {}) {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  for (const item of list) {
    const revision = normalizeRevision(item, options);
    if (revision) out.push(revision);
  }
  return out;
}

/**
 * Normalize any topic-like record (new, legacy, or imported) into the canonical
 * topic shape. Valid history is preserved; missing fields get safe defaults
 * and timestamps never regress below createdAt.
 */
export function normalizeTopic(topic = {}, { now = Date.now(), createId = () => makeId("topic") } = {}) {
  const record = topic && typeof topic === "object" ? topic : {};
  const fallbackNow = Number(now) || Date.now();
  const createdRaw = Number(record.createdAt);
  const createdAt = Number.isFinite(createdRaw) && createdRaw > 0 ? Math.round(createdRaw) : fallbackNow;
  const updatedRaw = Number(record.updatedAt);
  const updatedAt = Number.isFinite(updatedRaw) && updatedRaw > 0
    ? Math.max(Math.round(updatedRaw), createdAt)
    : createdAt;
  const idRaw = String(record.id ?? "").trim();
  return {
    id: idRaw || String(createId() || "").trim() || makeId("topic"),
    type: "topic",
    title: normalizeTopicTitle(record.title),
    subject: collapseWhitespace(record.subject),
    subjectId: String(record.subjectId ?? "").trim(),
    revisions: normalizeRevisions(record.revisions, { now: fallbackNow }),
    createdAt,
    updatedAt
  };
}

/**
 * Append a manual revision to a topic, preserving all existing history and
 * advancing updatedAt. The input topic is not mutated. When the revision date
 * is invalid the normalized topic is returned unchanged (no revision added).
 */
export function recordTopicRevision(topic, revisionInput = {}, { now = Date.now(), todayKey = "", createId = () => makeId("rev") } = {}) {
  const recordedAt = Number(now) || Date.now();
  const base = normalizeTopic(topic, { now: recordedAt });
  const input = revisionInput && typeof revisionInput === "object" ? revisionInput : {};
  const inputDateKey = input.dateKey === undefined || input.dateKey === null || input.dateKey === ""
    ? ""
    : String(input.dateKey);
  const dateKey = normalizeLocalDateKey(inputDateKey)
    || (inputDateKey ? "" : (normalizeLocalDateKey(todayKey) || toDateKey(recordedAt)));
  if (!dateKey) return base;
  const revision = normalizeRevision({
    ...input,
    dateKey,
    recordedAt: input.recordedAt || recordedAt
  }, { now: recordedAt, createId });
  if (!revision) return base;
  return {
    ...base,
    revisions: [...base.revisions, revision],
    updatedAt: Math.max(recordedAt, base.updatedAt)
  };
}

export function appendTopicMaintenanceRevision(topic, event = {}, { now = Date.now(), createId = () => makeId("rev"), evidence = undefined } = {}) {
  const recordedAt = Number(now) || Date.now();
  const base = normalizeTopic(topic, { now: recordedAt });
  const origin = normalizeRevisionOrigin(event?.origin || {
    kind: event?.kind,
    activityId: event?.activityId,
    label: event?.label,
    occurredAt: event?.occurredAt,
    evidence: evidence !== undefined ? evidence : event?.evidence
  });
  if (!origin) return base;
  const revision = normalizeRevision({
    id: typeof createId === "function" ? createId() : makeId("rev"),
    dateKey: toDateKey(origin.occurredAt),
    recordedAt,
    origin
  }, { now: recordedAt, createId });
  if (!revision) return base;
  return {
    ...base,
    revisions: [...base.revisions, revision],
    updatedAt: Math.max(recordedAt, base.updatedAt)
  };
}

export function topicHasMaintenanceActivity(topic, activityId = "") {
  const wanted = asText(activityId, MAX_MAINTENANCE_ACTIVITY_ID);
  if (!wanted) return false;
  return normalizeRevisions(topic?.revisions).some((revision) => revision?.origin?.activityId === wanted);
}

export function removeTopicMaintenanceActivity(topic, activityId = "", { now = Date.now() } = {}) {
  const wanted = asText(activityId, MAX_MAINTENANCE_ACTIVITY_ID);
  const recordedAt = Number(now) || Date.now();
  const base = normalizeTopic(topic, { now: recordedAt });
  if (!wanted) return { topic: base, removed: 0 };
  const revisions = base.revisions.filter((revision) => !(revision?.origin?.activityId === wanted));
  const removed = base.revisions.length - revisions.length;
  if (removed === 0) return { topic: base, removed: 0 };
  return {
    topic: {
      ...base,
      revisions,
      updatedAt: Math.max(recordedAt, base.updatedAt)
    },
    removed
  };
}

/** Latest revision by dateKey, tie-broken by recordedAt (later entry wins a full tie). */
export function latestRevision(topic) {
  const revisions = normalizeRevisions(topic?.revisions);
  let latest = null;
  for (const revision of revisions) {
    if (!latest
      || revision.dateKey > latest.dateKey
      || (revision.dateKey === latest.dateKey && revision.recordedAt >= latest.recordedAt)) {
      latest = revision;
    }
  }
  return latest;
}

export function revisionCount(topic) {
  return normalizeRevisions(topic?.revisions).length;
}

function readableDateLabel(dateKey, todayKey) {
  const day = new Date(`${dateKey}T12:00:00`);
  const today = new Date(`${normalizeLocalDateKey(todayKey) || toDateKey()}T12:00:00`);
  if (Number.isNaN(day.getTime())) return dateKey;
  return day.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(day.getFullYear() === today.getFullYear() ? {} : { year: "numeric" })
  });
}

/**
 * Human label for a revision date (or a topic's latest revision):
 * "Never revised", "Today", "Yesterday", or a readable date.
 */
export function formatRevisionDateLabel(topicOrDateKey, todayKey = toDateKey()) {
  const today = normalizeLocalDateKey(todayKey) || toDateKey();
  let dateKey = "";
  if (typeof topicOrDateKey === "string") dateKey = normalizeLocalDateKey(topicOrDateKey);
  else if (topicOrDateKey && typeof topicOrDateKey === "object") dateKey = latestRevision(topicOrDateKey)?.dateKey || "";
  if (!dateKey) return "Never revised";
  if (dateKey === today) return "Today";
  const yesterday = toDateKey(new Date(new Date(`${today}T12:00:00`).getTime() - DAY_MS));
  if (dateKey === yesterday) return "Yesterday";
  return readableDateLabel(dateKey, today);
}

export function formatLatestRevisionLabel(topic, todayKey = toDateKey()) {
  const label = formatRevisionDateLabel(topic, todayKey);
  return label === "Never revised" ? label : `Last revised ${label}`;
}


/** Alphabetical by title, then creation time, then id — a stable total order. */
export function compareTopics(a, b) {
  return String(a?.title || "").localeCompare(String(b?.title || ""), undefined, { sensitivity: "base" })
    || (Number(a?.createdAt) || 0) - (Number(b?.createdAt) || 0)
    || String(a?.id || "").localeCompare(String(b?.id || ""));
}

export function sortTopics(topics = []) {
  return [...(topics || [])].sort(compareTopics);
}

export function filterTopics(topics = [], { subject, subjectId } = {}) {
  return (topics || []).filter((topic) => {
    if (subject !== undefined && subject !== null && String(topic?.subject || "") !== String(subject)) return false;
    if (subjectId !== undefined && subjectId !== null && String(topic?.subjectId ?? "") !== String(subjectId)) return false;
    return true;
  });
}

/**
 * Filter by a subject identity selection.
 * selection: "all" | "unassigned" | `subject:<id>` | `key:<subjectKey>`
 * Unknown/missing subject keys remain visible under "all" and are handled safely.
 */
export function filterTopicsBySubjectSelection(topics = [], selection = "all") {
  const value = String(selection || "all");
  if (value === "all") return [...(topics || [])];
  if (value === "unassigned") {
    return (topics || []).filter((topic) => !String(topic?.subjectId || "") && !String(topic?.subject || "").trim());
  }
  if (value.startsWith("subject:")) {
    const id = value.slice("subject:".length);
    return (topics || []).filter((topic) => String(topic?.subjectId || "") === id);
  }
  if (value.startsWith("key:")) {
    const key = value.slice("key:".length);
    return (topics || []).filter((topic) => !String(topic?.subjectId || "") && String(topic?.subject || "") === key);
  }
  return [...(topics || [])];
}

export function countNeverRevised(topics = [], options = {}) {
  return filterTopics(topics, options).filter((topic) => revisionCount(topic) === 0).length;
}

/** Most recent revision recordedAt for tie-breaking newest-first views. */
export function latestRevisionRecordedAt(topic) {
  return Number(latestRevision(topic)?.recordedAt) || 0;
}

const MAINTENANCE_EVIDENCE_KINDS = ["task", "exam", "memory"];

export function summarizeTopicEvidence(topic = {}) {
  const revisions = normalizeRevisions(topic?.revisions);
  const summary = {
    total: revisions.length,
    manual: 0,
    task: 0,
    exam: 0,
    memory: 0,
    memoryCards: 0,
    missing: []
  };

  for (const revision of revisions) {
    const origin = revision?.origin && typeof revision.origin === "object" ? revision.origin : null;
    if (!origin || !MAINTENANCE_KINDS.has(origin.kind)) {
      summary.manual += 1;
      continue;
    }
    if (origin.kind === "task") summary.task += 1;
    else if (origin.kind === "exam") summary.exam += 1;
    else if (origin.kind === "memory") {
      summary.memory += 1;
      const cards = Number(origin?.evidence?.cards);
      if (Number.isFinite(cards) && cards > 0) {
        summary.memoryCards += Math.min(MAX_MAINTENANCE_COUNT, Math.round(cards));
      }
    } else {
      summary.manual += 1;
    }
  }

  summary.missing = MAINTENANCE_EVIDENCE_KINDS.filter((kind) => summary[kind] === 0);
  return summary;
}

/** Revision history newest/most-recent first (by date, then recordedAt). */
export function topicRevisionHistory(topic) {
  return normalizeRevisions(topic?.revisions)
    .slice()
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey)
      || (Number(b.recordedAt) || 0) - (Number(a.recordedAt) || 0)
      || String(a.id || "").localeCompare(String(b.id || "")));
}

export function resolveTopicSubjectRecord(topic, subjects = []) {
  const canonical = [...(subjects || [])];
  const byId = new Map(canonical.map((record) => [String(record.id || ""), record]));
  let record = topic?.subjectId ? byId.get(String(topic.subjectId)) : null;
  if (!record && topic?.subject) {
    record = canonical.find((candidate) => subjectKeyMatches(candidate.key, topic.subject))
      || canonical.find((candidate) => String(candidate.key || "").toLocaleLowerCase() === String(topic.subject).toLocaleLowerCase())
      || null;
  }
  return record;
}

/**
 * Resolve a topic's parent Subject node from Mindmap graph subject nodes.
 * Matches canonical `subjectId` first, then falls back to normalized subject
 * key/name (`subject`, `title`, or `name`). Returns null for unassigned topics
 * or when no matching Subject node exists (do not invent synthetic Subjects).
 */
export function resolveTopicSubjectNode(topic, subjectNodes = []) {
  if (!topic || typeof topic !== "object") return null;
  const candidates = Array.isArray(subjectNodes) ? subjectNodes.filter(Boolean) : [];
  if (!candidates.length) return null;

  const wantedId = String(topic.subjectId || "").trim();
  if (wantedId) {
    const byId = candidates.find((node) => {
      const nodeSubjectId = String(node.subjectId || "").trim();
      return (nodeSubjectId && nodeSubjectId === wantedId)
        || String(node.id || "").trim() === `subject-${wantedId}`;
    });
    if (byId) return byId;
  }

  const wantedKey = collapseWhitespace(topic.subject);
  if (wantedKey) {
    const byKey = candidates.find((node) => (
      subjectKeyMatches(node.subject, wantedKey)
      || subjectKeyMatches(node.title, wantedKey)
      || subjectKeyMatches(node.name, wantedKey)
    ));
    if (byKey) return byKey;
  }

  return null;
}

export function topicSubjectLabel(topic, subjects = []) {
  const record = resolveTopicSubjectRecord(topic, subjects);
  if (record) return subjectOptionLabel(record) || String(record.key || "No subject");
  const key = collapseWhitespace(topic?.subject);
  return key || "No subject";
}

/** Active topics belonging to a subject. Identity-safe: matches by subjectId
 *  when available, falls back to subject key match. */
export function activeTopicsForSubject(topics = [], { subjectId = "", subjectKey = "" } = {}) {
  const sid = String(subjectId || "").trim();
  const skey = collapseWhitespace(subjectKey);
  return sortTopics((topics || []).filter((topic) => {
    if (!topic) return false;
    const topicSid = String(topic.subjectId || "").trim();
    if (sid && topicSid) return topicSid === sid;
    if (sid && !topicSid && skey) return subjectKeyMatches(topic.subject, skey);
    if (!sid && skey) return subjectKeyMatches(topic.subject, skey);
    return false;
  }));
}

/** Resolve a topic link to its display title. Returns "" for missing/blank. */
export function resolveLinkedTopicTitle(topics = [], topicId = "") {
  const id = String(topicId || "").trim();
  if (!id) return "";
  const topic = (topics || []).find((item) => String(item?.id || "").trim() === id);
  if (!topic) return "";
  return normalizeTopicTitle(topic.title) || "";
}

export const MAX_LINKED_TOPIC_IDS = 8;

/** Normalize a topic-id list: unique trimmed strings, capped, order preserved. */
export function normalizeTopicIds(value, { max = MAX_LINKED_TOPIC_IDS } = {}) {
  const source = Array.isArray(value)
    ? value
    : (value == null || value === "" ? [] : (typeof value === "object" ? [] : [value]));
  const numericMax = Number(max);
  const limit = numericMax === Infinity
    ? Infinity
    : (Number.isFinite(numericMax) && numericMax >= 0 ? Math.floor(numericMax) : MAX_LINKED_TOPIC_IDS);
  if (limit <= 0) return [];
  const out = [];
  const seen = new Set();
  for (const item of source) {
    if (item == null || typeof item === "object") continue;
    const id = String(item).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= limit) break;
  }
  return out;
}

/** Resolve linked topic ids to existing topic records (order preserved). Missing/deleted ids are skipped. */
export function resolveLinkedTopics(topicIds, topics = []) {
  const ids = normalizeTopicIds(topicIds, { max: Infinity });
  if (!ids.length) return [];
  const byId = new Map();
  for (const topic of Array.isArray(topics) ? topics : []) {
    const id = String(topic?.id || "").trim();
    if (id && !byId.has(id)) byId.set(id, topic);
  }
  const out = [];
  for (const id of ids) {
    const topic = byId.get(id);
    if (topic) out.push(topic);
  }
  return out;
}

/** Topics available to link to a record. No subject scope allows all active topics. */
export function topicsForAssociationScope(topics = [], { subjectId = "", subjectKey = "" } = {}) {
  const list = Array.isArray(topics) ? topics.filter(Boolean) : [];
  const sid = String(subjectId || "").trim();
  const skey = String(subjectKey || "").trim();
  if (!sid && !skey) return sortTopics(list);
  return activeTopicsForSubject(list, { subjectId: sid, subjectKey });
}

/** Keep only topic ids that belong to the selected subject (identity-safe). */
export function filterTopicIdsForSubject(topicIds, topics = [], { subjectId = "", subjectKey = "" } = {}) {
  const ids = normalizeTopicIds(topicIds, { max: Infinity });
  if (!ids.length) return [];
  const allowed = new Set(
    topicsForAssociationScope(topics, { subjectId, subjectKey })
      .map((topic) => String(topic?.id || "").trim())
      .filter(Boolean)
  );
  return ids.filter((id) => allowed.has(id));
}

function compareOldestRevisionTopics(a, b) {
  const aLatest = latestRevision(a);
  const bLatest = latestRevision(b);
  const aNever = !aLatest;
  const bNever = !bLatest;
  if (aNever !== bNever) return aNever ? -1 : 1;
  if (!aNever && !bNever) {
    const byDate = aLatest.dateKey.localeCompare(bLatest.dateKey);
    if (byDate !== 0) return byDate;
  }
  return compareTopics(a, b);
}

function compareRecentRevisionTopics(a, b) {
  const aLatest = latestRevision(a);
  const bLatest = latestRevision(b);
  const byDate = String(bLatest?.dateKey || "").localeCompare(String(aLatest?.dateKey || ""));
  if (byDate !== 0) return byDate;
  const byRecorded = (Number(bLatest?.recordedAt) || 0) - (Number(aLatest?.recordedAt) || 0);
  if (byRecorded !== 0) return byRecorded;
  return compareTopics(a, b);
}

/**
 * Group visible topics by Subject in canonical subject order
 * (`compareSubjectRecords`), with the unassigned "No subject" group last.
 * Topics whose subject key no longer matches a canonical subject fall back to
 * that key as their group label, ordered after canonical groups.
 */
export function groupTopicsBySubject(topics = [], subjects = []) {
  const canonical = [...(subjects || [])].sort(compareSubjectRecords);
  const bySubjectId = new Map(canonical.map((record) => [String(record.id || ""), record]));
  const byKey = new Map(canonical.map((record) => [String(record.key || "").toLocaleLowerCase(), record]));
  const visible = filterTopics(topics);
  const buckets = new Map();
  const bucketFor = (groupKey, make) => {
    if (!buckets.has(groupKey)) buckets.set(groupKey, make());
    return buckets.get(groupKey);
  };

  for (const topic of visible) {
    let record = topic.subjectId ? bySubjectId.get(String(topic.subjectId)) : null;
    if (!record && topic.subject) {
      record = canonical.find((candidate) => subjectKeyMatches(candidate.key, topic.subject))
        || byKey.get(String(topic.subject).toLocaleLowerCase());
    }
    if (record) {
      bucketFor(`subject:${record.id}`, () => ({
        subject: String(record.key || topic.subject || ""),
        subjectId: String(record.id || ""),
        label: subjectOptionLabel(record) || String(record.key || "No subject"),
        topics: []
      })).topics.push(topic);
    } else if (topic.subject) {
      bucketFor(`key:${String(topic.subject).toLocaleLowerCase()}`, () => ({
        subject: topic.subject,
        subjectId: topic.subjectId || "",
        label: topic.subject,
        topics: []
      })).topics.push(topic);
    } else {
      bucketFor("unassigned", () => ({ subject: "", subjectId: "", label: "No subject", topics: [] })).topics.push(topic);
    }
  }

  const ordered = [];
  for (const record of canonical) {
    const group = buckets.get(`subject:${record.id}`);
    if (group) {
      ordered.push(group);
      buckets.delete(`subject:${record.id}`);
    }
  }
  const leftovers = [...buckets.values()]
    .filter((group) => group.label !== "No subject")
    .sort((a, b) => String(a.label).localeCompare(String(b.label), undefined, { sensitivity: "base" }));
  ordered.push(...leftovers);
  const unassigned = buckets.get("unassigned");
  if (unassigned) ordered.push(unassigned);

  return ordered.map((group) => ({ ...group, topics: sortTopics(group.topics), count: group.topics.length }));
}

/**
 * Build the visible topic list for a view. Archived/subject filters are applied
 * consistently to all views.
 *
 * Returns { kind, groups, topics, visibleTopics, shownTopics, shownCount,
 * shownNeverRevised, totalVisible, neverRevised, storeCount }.
 */
export function getTopicsView(topics = [], subjects = [], { view = "all", subjectSelection = "all" } = {}) {
  const all = topics || [];
  const visibleTopics = filterTopicsBySubjectSelection(all, subjectSelection);
  const neverRevised = visibleTopics.filter((topic) => revisionCount(topic) === 0).length;
  const totalVisible = visibleTopics.length;
  const storeCount = all.length;

  const finalize = (result) => {
    const shownTopics = result.kind === "grouped"
      ? result.groups.flatMap((group) => group.topics || [])
      : (result.topics || []);
    return {
      ...result,
      visibleTopics,
      shownTopics,
      shownCount: shownTopics.length,
      shownNeverRevised: shownTopics.filter((topic) => revisionCount(topic) === 0).length,
      totalVisible,
      neverRevised,
      storeCount
    };
  };

  if (view === "oldest") {
    return finalize({
      kind: "flat",
      groups: [],
      topics: [...visibleTopics].sort(compareOldestRevisionTopics)
    });
  }

  if (view === "recent") {
    const revised = visibleTopics.filter((topic) => revisionCount(topic) > 0);
    return finalize({
      kind: "flat",
      groups: [],
      topics: revised.sort(compareRecentRevisionTopics)
    });
  }

  if (view === "never") {
    const never = visibleTopics.filter((topic) => revisionCount(topic) === 0);
    return finalize({
      kind: "grouped",
      groups: groupTopicsBySubject(never, subjects),
      topics: []
    });
  }

  // all (default): grouped by Subject in canonical subject order.
  return finalize({
    kind: "grouped",
    groups: groupTopicsBySubject(visibleTopics, subjects),
    topics: []
  });
}
