const clean = (value) => String(value ?? "").trim();
const finite = (value, fallback) => value == null || (typeof value === "string" && !value.trim())
  ? fallback
  : Number.isFinite(Number(value)) ? Number(value) : fallback;

export function normalizeTopic(input = {}, { now = Date.now() } = {}) {
  const subjectId = clean(input.subjectId);
  const title = clean(input.title || input.name);
  if (!subjectId) throw new Error("A topic must belong to a subject.");
  if (!title) throw new Error("A topic title is required.");
  const id = clean(input.id) || (globalThis.crypto?.randomUUID?.() || `topic-${now}-${Math.random().toString(36).slice(2)}`);
  const createdAt = finite(input.createdAt, now);
  const status = input.status === "archived" ? "archived" : "active";
  return {
    ...input,
    id,
    type: "topic",
    subjectId,
    title,
    description: clean(input.description),
    priority: Math.max(1, Math.min(5, Math.round(finite(input.priority, 3)))),
    weakness: input.weakness === true,
    status,
    order: Math.max(0, Math.floor(finite(input.order, 0))),
    createdAt,
    updatedAt: finite(input.updatedAt, now)
  };
}

export function createTopicRevisionEvent(input = {}, { now = Date.now() } = {}) {
  const topicId = clean(input.topicId);
  const subjectId = clean(input.subjectId);
  if (!topicId || !subjectId) throw new Error("A revision event must identify its topic and subject.");
  const occurredAt = finite(input.occurredAt, now);
  if (occurredAt < 0) throw new Error("A revision event timestamp must be non-negative.");
  return {
    id: clean(input.id) || (globalThis.crypto?.randomUUID?.() || `revision-${occurredAt}-${Math.random().toString(36).slice(2)}`),
    type: "topic-revision",
    topicId,
    subjectId,
    occurredAt,
    source: "learner-reported",
    provenance: "self-reported",
    note: clean(input.note),
    createdAt: finite(input.createdAt, now)
  };
}

export function buildTopicRevisionSummary(topics = [], events = []) {
  const byTopic = new Map();
  for (const event of events) {
    if (!event?.topicId || !Number.isFinite(Number(event.occurredAt))) continue;
    const previous = byTopic.get(event.topicId);
    if (!previous || Number(event.occurredAt) > Number(previous.occurredAt)) byTopic.set(event.topicId, event);
  }
  return (topics || []).map((topic) => {
    const topicEvents = (events || []).filter((event) => event?.topicId === topic.id);
    const latest = byTopic.get(topic.id) || null;
    const revisionDays = new Set(topicEvents.map((event) => {
      const date = new Date(Number(event.occurredAt));
      return [date.getFullYear(), date.getMonth(), date.getDate()].join("-");
    })).size;
    return {
      topicId: topic.id,
      subjectId: topic.subjectId,
      lastRevisedAt: latest ? Number(latest.occurredAt) : null,
      revisionCount: topicEvents.length,
      revisionDays,
      lastRevisionSource: latest?.provenance || null
    };
  });
}
