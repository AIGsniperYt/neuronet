// Shared objectives model (app-level, localStorage-backed).
// Objectives are user-defined areas (Study, Development, Admin) with a tier.
// This is intentionally small: no DB/sync/Worker changes.

export const OBJECTIVES_STORAGE_KEY = "neuronet:objectives:v1";
export const OBJECTIVE_TIERS = ["primary", "secondary"];
export const UNCATEGORISED_OBJECTIVE = Object.freeze({
  id: "",
  name: "Uncategorised",
  tier: "secondary",
  isFallback: true
});

function makeId() {
  return (typeof crypto !== "undefined" && crypto.randomUUID)
    ? crypto.randomUUID()
    : `obj-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function normalizeObjectiveTier(value) {
  return String(value || "").trim().toLowerCase() === "primary" ? "primary" : "secondary";
}

export function normalizeObjectiveName(value) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, 60);
}

export function normalizeObjective(value, { createId = makeId } = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const name = normalizeObjectiveName(value.name || value.title);
  if (!name) return null;
  const id = String(value.id || "").trim() || String(createId() || "").trim();
  if (!id) return null;
  const createdAt = Number(value.createdAt) || Date.now();
  const updatedAt = Number(value.updatedAt) || createdAt;
  return {
    id,
    name,
    tier: normalizeObjectiveTier(value.tier),
    createdAt,
    updatedAt
  };
}

export function normalizeObjectives(value, { createId = makeId } = {}) {
  const list = Array.isArray(value) ? value : [];
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const obj = normalizeObjective(item, { createId });
    if (!obj || seen.has(obj.id)) continue;
    seen.add(obj.id);
    out.push(obj);
  }
  return sortObjectives(out);
}

export function sortObjectives(objectives = []) {
  return (Array.isArray(objectives) ? objectives.slice() : []).sort((a, b) => {
    const tierDiff = (a?.tier === "primary" ? 0 : 1) - (b?.tier === "primary" ? 0 : 1);
    if (tierDiff !== 0) return tierDiff;
    return String(a?.name || "").localeCompare(String(b?.name || ""), undefined, { sensitivity: "base" })
      || String(a?.id || "").localeCompare(String(b?.id || ""));
  });
}

export function loadObjectives(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(OBJECTIVES_STORAGE_KEY);
    if (!raw) return [];
    return normalizeObjectives(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveObjectives(objectives = [], storage = globalThis.localStorage) {
  const normalized = normalizeObjectives(objectives);
  storage?.setItem?.(OBJECTIVES_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function createObjective({ name, tier = "secondary" } = {}, objectives = [], { createId = makeId } = {}) {
  const objective = normalizeObjective({ id: createId(), name, tier, createdAt: Date.now(), updatedAt: Date.now() }, { createId });
  if (!objective) return { objectives: normalizeObjectives(objectives), created: null };
  return { objectives: normalizeObjectives([...(Array.isArray(objectives) ? objectives : []), objective]), created: objective };
}

export function updateObjective(objectiveId, patch = {}, objectives = []) {
  const id = String(objectiveId || "").trim();
  const next = (Array.isArray(objectives) ? objectives : []).map((item) => {
    if (!item || item.id !== id) return item;
    return normalizeObjective({ ...item, ...patch, id: item.id, createdAt: item.createdAt, updatedAt: Date.now() }) || item;
  });
  return normalizeObjectives(next);
}

export function removeObjective(objectiveId, objectives = []) {
  const id = String(objectiveId || "").trim();
  return normalizeObjectives((Array.isArray(objectives) ? objectives : []).filter((item) => item && item.id !== id));
}

export function resolveObjectiveId(objectiveId, objectives = []) {
  const id = String(objectiveId || "").trim();
  if (!id) return "";
  const exists = (Array.isArray(objectives) ? objectives : []).some((item) => item && item.id === id);
  return exists ? id : "";
}

export function objectiveForId(objectiveId, objectives = []) {
  const id = resolveObjectiveId(objectiveId, objectives);
  if (!id) return null;
  return (Array.isArray(objectives) ? objectives : []).find((item) => item && item.id === id) || null;
}

export function groupItemsByObjective(items = [], objectives = [], { getObjectiveId = (item) => item?.objectiveId } = {}) {
  const normalizedObjectives = normalizeObjectives(objectives);
  const byId = new Map();
  for (const obj of normalizedObjectives) byId.set(obj.id, { objective: obj, items: [] });
  const uncategorised = { objective: { ...UNCATEGORISED_OBJECTIVE }, items: [] };

  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== "object") continue;
    const objectiveId = resolveObjectiveId(getObjectiveId(item), normalizedObjectives);
    if (objectiveId && byId.has(objectiveId)) byId.get(objectiveId).items.push(item);
    else uncategorised.items.push(item);
  }

  const groups = [];
  for (const obj of normalizedObjectives) {
    const group = byId.get(obj.id);
    if (group && group.items.length) groups.push(group);
  }
  if (uncategorised.items.length) groups.push(uncategorised);
  return groups;
}

export function groupItemsByObjectiveWithEmpty(items = [], objectives = [], { getObjectiveId = (item) => item?.objectiveId, includeEmpty = false } = {}) {
  const normalizedObjectives = normalizeObjectives(objectives);
  const byId = new Map();
  for (const obj of normalizedObjectives) byId.set(obj.id, { objective: obj, items: [] });
  const uncategorised = { objective: { ...UNCATEGORISED_OBJECTIVE }, items: [] };

  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== "object") continue;
    const objectiveId = resolveObjectiveId(getObjectiveId(item), normalizedObjectives);
    if (objectiveId && byId.has(objectiveId)) byId.get(objectiveId).items.push(item);
    else uncategorised.items.push(item);
  }

  const groups = [];
  for (const obj of normalizedObjectives) {
    const group = byId.get(obj.id);
    if (group && (includeEmpty || group.items.length)) groups.push(group);
  }
  if (includeEmpty || uncategorised.items.length) groups.push(uncategorised);
  return groups;
}
