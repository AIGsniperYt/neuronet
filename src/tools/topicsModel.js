// Pure helpers for the Topics tool.
//
// A topic is a broad curricular area (e.g. "Cell biology"), optionally tied to
// a canonical Subject. Topics are deliberately *not* tags or Mindmap nodes:
// they never leak into analysis/study queues. Revisions are manual,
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

/** Unknown/missing sources are self study — external must be explicit. */
export function normalizeRevisionSource(value) {
  return String(value ?? "").trim().toLowerCase() === "external" ? "external" : "self";
}

export function revisionSourceLabel(value) {
  return normalizeRevisionSource(value) === "external" ? "External revision" : "Self study";
}

/**
 * Normalize one revision, or return null if it has no usable date. A missing
 * or invalid dateKey is derived from recordedAt when possible; ids are
 * preserved and only generated when absent.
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
  return {
    id,
    dateKey,
    recordedAt: recordedAt ?? (Number(now) || Date.now()),
    source: normalizeRevisionSource(value.source)
  };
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
  const archivedRaw = Number(record.archivedAt);
  const archivedAt = record.archivedAt === null || record.archivedAt === undefined
    ? null
    : (Number.isFinite(archivedRaw) && archivedRaw > 0 ? Math.round(archivedRaw) : null);
  const idRaw = String(record.id ?? "").trim();
  return {
    id: idRaw || String(createId() || "").trim() || makeId("topic"),
    type: "topic",
    title: normalizeTopicTitle(record.title),
    subject: collapseWhitespace(record.subject),
    subjectId: String(record.subjectId ?? "").trim(),
    archivedAt,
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

export function isArchivedTopic(topic) {
  const archived = Number(topic?.archivedAt);
  return Number.isFinite(archived) && archived > 0;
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

/**
 * Archive-aware visible filtering. Archived topics are hidden unless
 * `includeArchived` is set. `subject: undefined/null` means all subjects;
 * any string (including "" for unassigned) filters to that subject key.
 * `subjectId` can be used for canonical subject identity matching.
 */
export function filterTopics(topics = [], { subject, subjectId, includeArchived = false } = {}) {
  return (topics || []).filter((topic) => {
    if (!includeArchived && isArchivedTopic(topic)) return false;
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

export function topicSubjectLabel(topic, subjects = []) {
  const record = resolveTopicSubjectRecord(topic, subjects);
  if (record) return subjectOptionLabel(record) || String(record.key || "No subject");
  const key = collapseWhitespace(topic?.subject);
  return key || "No subject";
}

/** Active (non-archived) topics belonging to a subject. Identity-safe: matches
 *  by subjectId when available, falls back to subject key match. */
export function activeTopicsForSubject(topics = [], { subjectId = "", subjectKey = "" } = {}) {
  const sid = String(subjectId || "").trim();
  const skey = collapseWhitespace(subjectKey);
  return sortTopics((topics || []).filter((topic) => {
    if (!topic || Number(topic.archivedAt) > 0) return false;
    const topicSid = String(topic.subjectId || "").trim();
    if (sid && topicSid) return topicSid === sid;
    if (sid && !topicSid && skey) return subjectKeyMatches(topic.subject, skey);
    if (!sid && skey) return subjectKeyMatches(topic.subject, skey);
    return false;
  }));
}

/** Resolve a topic link to its display title. Returns "" for missing/archived/blank. */
export function resolveLinkedTopicTitle(topics = [], topicId = "") {
  const id = String(topicId || "").trim();
  if (!id) return "";
  const topic = (topics || []).find((item) => String(item?.id || "").trim() === id);
  if (!topic || Number(topic.archivedAt) > 0) return "";
  return normalizeTopicTitle(topic.title) || "";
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
export function groupTopicsBySubject(topics = [], subjects = [], { includeArchived = false } = {}) {
  const canonical = [...(subjects || [])].sort(compareSubjectRecords);
  const bySubjectId = new Map(canonical.map((record) => [String(record.id || ""), record]));
  const byKey = new Map(canonical.map((record) => [String(record.key || "").toLocaleLowerCase(), record]));
  const visible = filterTopics(topics, { includeArchived });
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
export function getTopicsView(topics = [], subjects = [], { view = "all", subjectSelection = "all", includeArchived = false } = {}) {
  const all = topics || [];
  const archivedFiltered = filterTopics(all, { includeArchived });
  const visibleTopics = filterTopicsBySubjectSelection(archivedFiltered, subjectSelection);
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
      groups: groupTopicsBySubject(never, subjects, { includeArchived: true }),
      topics: []
    });
  }

  // all (default): grouped by Subject in canonical subject order.
  return finalize({
    kind: "grouped",
    groups: groupTopicsBySubject(visibleTopics, subjects, { includeArchived: true }),
    topics: []
  });
}
