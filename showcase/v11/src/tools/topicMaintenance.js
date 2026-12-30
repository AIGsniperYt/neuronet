// Pure helpers for Topic Maintenance (Slice 1).
// No DB, no DOM, no storage side effects except through injected storage.

import { normalizeTopicIds, normalizeTopicTitle } from "./topicsModel.js";
import { questionTopicIds } from "./customTestModel.js";
import { questionDisplayTitle } from "./questionsModel.js";
import { isMarkedAttempt } from "./attemptStatsModel.js";

export const TOPIC_MAINTENANCE_PREFS_KEY = "neuronet:topicMaintenancePrefs.v1";
export const TOPIC_MAINTENANCE_KINDS = Object.freeze(["task", "exam", "memory"]);
const KIND_SET = new Set(TOPIC_MAINTENANCE_KINDS);
const MEMORY_GRADES = ["easy", "kinda", "didnt_know"];
const MODE_SET = new Set(["ask", "auto"]);

export const MAX_MAINTENANCE_LABEL_LENGTH = 160;
export const MAX_ACTIVITY_ID_LENGTH = 200;
export const MAX_TOPIC_TOAST_NAMES = 3;

function asTrimmedString(value, maxLength = MAX_MAINTENANCE_LABEL_LENGTH) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length > maxLength ? text.slice(0, maxLength) : text;
}

function asTimestamp(value, fallback = null) {
  const n = Number(value);
  if (Number.isFinite(n) && n > 0) return Math.round(n);
  return fallback;
}

function normalizeMode(value) {
  const mode = String(value ?? "").trim().toLowerCase();
  return MODE_SET.has(mode) ? mode : "ask";
}

export function defaultTopicMaintenancePrefs() {
  return { task: "ask", exam: "ask", memory: "ask" };
}

export function normalizeTopicMaintenancePrefs(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    task: normalizeMode(source.task),
    exam: normalizeMode(source.exam),
    memory: normalizeMode(source.memory)
  };
}

function safeStorage(storage) {
  if (storage && typeof storage.getItem === "function" && typeof storage.setItem === "function") return storage;
  try {
    if (typeof localStorage !== "undefined" && localStorage && typeof localStorage.getItem === "function") return localStorage;
  } catch {}
  return null;
}

export function readTopicMaintenancePrefs(storage = undefined) {
  const store = safeStorage(storage);
  if (!store) return defaultTopicMaintenancePrefs();
  try {
    const raw = store.getItem(TOPIC_MAINTENANCE_PREFS_KEY);
    if (!raw) return defaultTopicMaintenancePrefs();
    return normalizeTopicMaintenancePrefs(JSON.parse(raw));
  } catch {
    return defaultTopicMaintenancePrefs();
  }
}

export function writeTopicMaintenancePrefs(prefs, storage = undefined) {
  const store = safeStorage(storage);
  const normalized = normalizeTopicMaintenancePrefs(prefs);
  if (!store) return { ok: false, prefs: normalized };
  try {
    store.setItem(TOPIC_MAINTENANCE_PREFS_KEY, JSON.stringify(normalized));
    return { ok: true, prefs: normalized };
  } catch {
    return { ok: false, prefs: normalized };
  }
}

export function getTopicMaintenanceMode(kind, storage = undefined) {
  const prefs = readTopicMaintenancePrefs(storage);
  return KIND_SET.has(kind) ? prefs[kind] : "ask";
}

export function setTopicMaintenanceMode(kind, mode, storage = undefined) {
  if (!KIND_SET.has(kind)) return { ok: false, prefs: readTopicMaintenancePrefs(storage) };
  const prefs = readTopicMaintenancePrefs(storage);
  prefs[kind] = normalizeMode(mode);
  return writeTopicMaintenancePrefs(prefs, storage);
}

export function existingTopicIdSet(topics = []) {
  const ids = new Set();
  for (const topic of Array.isArray(topics) ? topics : []) {
    const id = String(topic?.id || "").trim();
    if (id) ids.add(id);
  }
  return ids;
}

export function filterLinkedTopicIds(topicIds = [], topics = []) {
  const existing = existingTopicIdSet(topics);
  const normalized = normalizeTopicIds(topicIds, { max: 50 });
  return normalized.filter((id) => existing.has(id));
}

export function taskMaintenanceActivityId(taskId, completedAt) {
  const id = String(taskId || "").trim();
  const ts = asTimestamp(completedAt, 0);
  if (!id || !ts) return "";
  return asTrimmedString(`task:${id}:${ts}`, MAX_ACTIVITY_ID_LENGTH);
}

export function examMaintenanceActivityId(attemptId) {
  const id = String(attemptId || "").trim();
  if (!id) return "";
  return asTrimmedString(`examAttempt:${id}`, MAX_ACTIVITY_ID_LENGTH);
}

export function memoryMaintenanceActivityId(sessionId) {
  const id = String(sessionId || "").trim();
  if (!id) return "";
  return asTrimmedString(`memorySession:${id}`, MAX_ACTIVITY_ID_LENGTH);
}

export function examSessionMaintenanceActivityId(sessionId) {
  const id = String(sessionId || "").trim();
  if (!id) return "";
  return asTrimmedString(`examSession:${id}`, MAX_ACTIVITY_ID_LENGTH);
}

function normalizeGrade(value) {
  const g = String(value || "").trim().toLowerCase();
  return MEMORY_GRADES.includes(g) ? g : "";
}

export function buildMemoryMaintenanceEvent({ sessionId = "", occurredAt = Date.now(), cards = [] } = {}, { decks = [], topics = [] } = {}) {
  const sid = asTrimmedString(sessionId, 200);
  if (!sid) return null;
  const existingTopics = existingTopicIdSet(topics);
  const deckById = new Map((Array.isArray(decks) ? decks : []).map((deck) => [String(deck?.id || ""), deck]));

  // Dedupe by card identity, keep latest grade.
  const byCard = new Map();
  for (const item of Array.isArray(cards) ? cards : []) {
    const cardId = asTrimmedString(item?.cardId, 200);
    const deckId = asTrimmedString(item?.deckId, 200);
    const grade = normalizeGrade(item?.grade);
    if (!cardId || !deckId || !grade) continue;
    byCard.set(cardId, { cardId, deckId, grade });
  }

  // Attribute to linked existing topics.
  const perTopic = new Map(); // topicId -> { sessionId, cards, grades }
  for (const card of byCard.values()) {
    const deck = deckById.get(card.deckId);
    const topicIds = filterLinkedTopicIds(deck?.topicId ? [String(deck.topicId)] : [], topics).filter((id) => existingTopics.has(id));
    for (const topicId of topicIds) {
      if (!perTopic.has(topicId)) {
        perTopic.set(topicId, { sessionId: sid, cards: 0, grades: { easy: 0, kinda: 0, didnt_know: 0 } });
      }
      const entry = perTopic.get(topicId);
      entry.cards += 1;
      entry.grades[card.grade] += 1;
    }
  }

  const topicIds = Array.from(perTopic.keys());
  if (topicIds.length === 0) return null;
  const topicEvidence = {};
  for (const [topicId, evidence] of perTopic.entries()) topicEvidence[topicId] = evidence;

  return {
    kind: "memory",
    activityId: memoryMaintenanceActivityId(sid),
    occurredAt: asTimestamp(occurredAt, Date.now()),
    label: "Memory session",
    topicIds,
    topicEvidence
  };
}

export function buildTaskMaintenanceEvent(task = {}, { now = Date.now(), topics = [] } = {}) {
  const taskId = String(task?.id || "").trim();
  const completedAt = asTimestamp(task?.completedAt, asTimestamp(now, Date.now()));
  if (!taskId || !completedAt) return null;
  const topicIds = filterLinkedTopicIds(task?.topicIds, topics);
  if (topicIds.length === 0) return null;
  const label = asTrimmedString(task?.title, MAX_MAINTENANCE_LABEL_LENGTH) || "Untitled task";
  return {
    kind: "task",
    activityId: taskMaintenanceActivityId(taskId, completedAt),
    occurredAt: completedAt,
    label,
    topicIds,
    evidence: { taskId }
  };
}

function normalizeExamOutcome(attempt = {}) {
  const marked = isMarkedAttempt(attempt);
  const awardedRaw = Number(attempt?.awardedMarks);
  const availableRaw = Number(attempt?.availableMarks);
  return {
    attemptId: asTrimmedString(attempt?.id, 200),
    questionId: asTrimmedString(attempt?.questionId, 200),
    marked,
    awardedMarks: marked && Number.isFinite(awardedRaw) ? awardedRaw : null,
    availableMarks: Number.isFinite(availableRaw) && availableRaw > 0 ? availableRaw : null
  };
}

export function buildCustomTestMaintenanceEvent({ sessionId = "", sessionType = "practice", startedAt = Date.now(), items = [] } = {}, { topics = [] } = {}) {
  const sid = asTrimmedString(sessionId, 200);
  if (!sid) return null;
  const type = String(sessionType || "").trim().toLowerCase() === "test" ? "test" : "practice";
  const existingTopics = existingTopicIdSet(topics);
  const perTopic = new Map();

  for (const item of Array.isArray(items) ? items : []) {
    const attempt = item?.attempt || item || {};
    const question = item?.question || null;
    const linked = filterLinkedTopicIds(
      Array.isArray(item?.topicIds) ? item.topicIds : (question ? questionTopicIds(question) : []),
      topics
    ).filter((id) => existingTopics.has(id));
    if (linked.length === 0) continue;

    const marked = isMarkedAttempt(attempt);
    const awarded = Number(attempt?.awardedMarks);
    const available = Number(attempt?.availableMarks);
    const availableMarks = Number.isFinite(available) && available > 0 ? available : null;
    const awardedMarks = marked && Number.isFinite(awarded) ? awarded : null;

    for (const topicId of linked) {
      if (!perTopic.has(topicId)) {
        perTopic.set(topicId, {
          sessionId: sid,
          sessionType: type,
          attempts: 0,
          marked: 0,
          unmarked: 0,
          awardedMarks: 0,
          availableMarks: 0,
          _hasMarked: false
        });
      }
      const entry = perTopic.get(topicId);
      entry.attempts += 1;
      if (marked) {
        entry.marked += 1;
        entry._hasMarked = true;
        if (awardedMarks != null) entry.awardedMarks += awardedMarks;
        if (availableMarks != null) entry.availableMarks += availableMarks;
      } else {
        entry.unmarked += 1;
      }
    }
  }

  const topicIds = Array.from(perTopic.keys());
  if (topicIds.length === 0) return null;
  const topicEvidence = {};
  for (const [topicId, entry] of perTopic.entries()) {
    topicEvidence[topicId] = {
      sessionId: entry.sessionId,
      sessionType: entry.sessionType,
      attempts: entry.attempts,
      marked: entry.marked,
      unmarked: entry.unmarked,
      awardedMarks: entry._hasMarked ? entry.awardedMarks : null,
      availableMarks: entry._hasMarked ? entry.availableMarks : null
    };
  }

  return {
    kind: "exam",
    activityId: examSessionMaintenanceActivityId(sid),
    occurredAt: asTimestamp(startedAt, Date.now()),
    label: type === "test" ? "Custom test · Test conditions" : "Custom test · Practice",
    topicIds,
    topicEvidence
  };
}

export function buildExamMaintenanceEvent({ attempt = {}, question = {}, topics = [], now = Date.now() } = {}) {
  const evidence = normalizeExamOutcome(attempt);
  if (!evidence.attemptId || !evidence.questionId) return null;
  const topicIds = filterLinkedTopicIds(questionTopicIds(question), topics);
  if (topicIds.length === 0) return null;
  const occurredAt = asTimestamp(attempt?.attemptedAt, asTimestamp(attempt?.createdAt, asTimestamp(now, Date.now())));
  const label = asTrimmedString(questionDisplayTitle(question), MAX_MAINTENANCE_LABEL_LENGTH) || "Exam question";
  return {
    kind: "exam",
    activityId: examMaintenanceActivityId(evidence.attemptId),
    occurredAt,
    label,
    topicIds,
    evidence
  };
}

export function topicDisplayName(topic) {
  return normalizeTopicTitle(topic?.title) || "Untitled topic";
}

export function formatTopicNameList(topics = [], maxNames = MAX_TOPIC_TOAST_NAMES) {
  const names = (Array.isArray(topics) ? topics : []).map(topicDisplayName).filter(Boolean);
  if (names.length === 0) return "selected topics";
  if (names.length <= maxNames) {
    if (names.length === 1) return `“${names[0]}”`;
    if (names.length === 2) return `“${names[0]}” and “${names[1]}”`;
    return `“${names.slice(0, -1).join('”, “')}”, and “${names[names.length - 1]}”`;
  }
  const shown = names.slice(0, maxNames).map((name) => `“${name}”`);
  const remaining = names.length - maxNames;
  return `${shown.join(", ")}, and ${remaining} more`;
}

function sourceLabelForEvent(event) {
  if (event?.kind === "task") return "this task";
  if (event?.kind === "memory") return "this Memory session";
  if (event?.kind === "exam") {
    const id = String(event?.activityId || "");
    if (id.startsWith("examSession:")) return "this custom test session";
    return "this exam attempt";
  }
  return "this activity";
}

export function buildAskMessage(event, linkedTopics = []) {
  const topicText = formatTopicNameList(linkedTopics);
  return `Add topic maintenance for ${topicText} from ${sourceLabelForEvent(event)}?`;
}

export function buildAutoMessage(event, linkedTopics = []) {
  const topicText = formatTopicNameList(linkedTopics);
  return `Auto-added topic maintenance for ${topicText} from ${sourceLabelForEvent(event)}.`;
}

export function isTopicMaintenanceEvent(value) {
  if (!value || typeof value !== "object") return false;
  if (!KIND_SET.has(value.kind)) return false;
  if (!asTrimmedString(value.activityId, MAX_ACTIVITY_ID_LENGTH)) return false;
  if (!asTimestamp(value.occurredAt, null)) return false;
  if (!Array.isArray(value.topicIds) || value.topicIds.length === 0) return false;
  return true;
}
