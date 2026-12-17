/**
 * Explicit learner-confirmed prerequisite relationships between learning targets.
 *
 * These directed edges are separate from practice-to-target links and generic
 * Mindmap associations. Only a confirmed edge can participate in readiness.
 */
import { LEARNING_EVIDENCE_DIMENSIONS } from "./learningTargetModel.js";

export const LEARNING_TARGET_PREREQUISITE_SCHEMA_VERSION = 1;
export const LEARNING_TARGET_PREREQUISITE_POLICY_VERSION = 1;

const DIMENSIONS = new Set(LEARNING_EVIDENCE_DIMENSIONS);
const PHASE_RANK = Object.freeze({ acquisition: 0, consolidation: 1, maintenance: 2 });
const ENFORCEMENTS = new Set(["advisory", "gate"]);

function text(value, field) {
  const result = String(value ?? "").trim();
  if (!result) throw new TypeError(field + " is required.");
  return result;
}

function timestamp(value, field) {
  const result = Number(value);
  if (!Number.isFinite(result) || result < 0) {
    throw new TypeError(field + " must be a finite non-negative timestamp.");
  }
  return result;
}

export function learningTargetPrerequisiteId(input) {
  const subjectId = text(input?.subjectId, "Prerequisite subjectId");
  const prerequisiteTargetId = text(input?.prerequisiteTargetId, "Prerequisite targetId");
  const dependentTargetId = text(input?.dependentTargetId, "Dependent targetId");
  const dimension = text(input?.dimension, "Prerequisite dimension");
  if (!DIMENSIONS.has(dimension)) throw new TypeError("Unsupported prerequisite evidence dimension.");
  // Identity survives edits to the required phase or enforcement mode.
  return ["target-prerequisite-v1", subjectId, prerequisiteTargetId, dependentTargetId,
    dimension].map(encodeURIComponent).join("|");
}

/** Create a confirmed, directed prerequisite edge. */
export function createLearningTargetPrerequisite(input, { now = Date.now() } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("A learning-target prerequisite record is required.");
  }
  const subjectId = text(input.subjectId, "Prerequisite subjectId");
  const prerequisiteTargetId = text(input.prerequisiteTargetId, "Prerequisite targetId");
  const dependentTargetId = text(input.dependentTargetId, "Dependent targetId");
  if (prerequisiteTargetId === dependentTargetId) {
    throw new RangeError("A learning target cannot be its own prerequisite.");
  }
  if (input.learnerConfirmed !== true) {
    throw new TypeError("A prerequisite must be explicitly confirmed by the learner.");
  }
  const dimension = text(input.dimension, "Prerequisite dimension");
  const minimumPhase = text(input.minimumPhase, "Prerequisite minimumPhase");
  const enforcement = text(input.enforcement || "advisory", "Prerequisite enforcement");
  if (!["consolidation", "maintenance"].includes(minimumPhase)) {
    throw new TypeError("Prerequisite minimumPhase must be consolidation or maintenance.");
  }
  if (!ENFORCEMENTS.has(enforcement)) {
    throw new TypeError("Prerequisite enforcement must be advisory or gate.");
  }
  const id = learningTargetPrerequisiteId({
    subjectId, prerequisiteTargetId, dependentTargetId, dimension, minimumPhase, enforcement
  });
  const createdAt = timestamp(input.createdAt ?? now, "createdAt");
  const updatedAt = timestamp(input.updatedAt ?? createdAt, "updatedAt");
  const confirmedAt = timestamp(input.confirmedAt ?? now, "confirmedAt");
  const status = String(input.status || "active");
  if (!["active", "archived"].includes(status)) {
    throw new TypeError("Prerequisite status must be active or archived.");
  }
  const provenance = input.provenance && typeof input.provenance === "object" &&
    !Array.isArray(input.provenance) ? input.provenance : {};
  const provenanceKind = String(provenance.kind || "manual");
  if (!["manual", "import"].includes(provenanceKind)) {
    throw new TypeError("Prerequisite provenance kind must be manual or import.");
  }
  return {
    id,
    schemaVersion: LEARNING_TARGET_PREREQUISITE_SCHEMA_VERSION,
    subjectId,
    prerequisiteTargetId,
    dependentTargetId,
    dimension,
    minimumPhase,
    enforcement,
    learnerConfirmed: true,
    confirmedAt,
    provenance: {
      kind: provenanceKind,
      referenceId: String(provenance.referenceId || "").trim()
    },
    status,
    createdAt,
    updatedAt
  };
}

function findCycle(targetIds, edges) {
  const outgoing = new Map([...targetIds].map((id) => [id, []]));
  for (const edge of edges) {
    if (edge.status === "active") outgoing.get(edge.prerequisiteTargetId).push(edge.dependentTargetId);
  }
  for (const values of outgoing.values()) values.sort();
  const visiting = new Set();
  const visited = new Set();
  const stack = [];
  function visit(id) {
    if (visiting.has(id)) {
      const start = stack.indexOf(id);
      return [...stack.slice(start), id];
    }
    if (visited.has(id)) return null;
    visiting.add(id);
    stack.push(id);
    for (const next of outgoing.get(id) || []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    stack.pop();
    visiting.delete(id);
    visited.add(id);
    return null;
  }
  for (const id of [...targetIds].sort()) {
    const cycle = visit(id);
    if (cycle) return cycle;
  }
  return null;
}

/** Validate target references, subject boundaries, duplicates and DAG shape. */
export function indexLearningTargetPrerequisites(targets = [], prerequisites = []) {
  if (!Array.isArray(targets) || !Array.isArray(prerequisites)) {
    throw new TypeError("Learning targets and prerequisites must be arrays.");
  }
  const targetsById = new Map();
  for (const target of targets) {
    const id = text(target?.id, "Learning target id");
    if (targetsById.has(id)) throw new TypeError("Duplicate learning-target id: " + id + ".");
    const status = String(target.status || "active");
    if (!["active", "archived"].includes(status)) {
      throw new TypeError("Learning-target status must be active or archived.");
    }
    targetsById.set(id, {
      id,
      subjectId: text(target.subjectId, "Learning target subjectId"),
      status
    });
  }
  const prerequisitesById = new Map();
  const byPrerequisite = new Map();
  const byDependent = new Map();
  const normalizedEdges = prerequisites
    .map((source) => createLearningTargetPrerequisite(source, { now: source?.createdAt ?? 0 }))
    .sort((left, right) => left.id.localeCompare(right.id));
  for (const edge of normalizedEdges) {
    if (prerequisitesById.has(edge.id)) throw new TypeError("Duplicate learning-target prerequisite: " + edge.id + ".");
    const prerequisite = targetsById.get(edge.prerequisiteTargetId);
    const dependent = targetsById.get(edge.dependentTargetId);
    if (!prerequisite || !dependent) throw new TypeError("Prerequisite references a missing learning target.");
    if (prerequisite.subjectId !== edge.subjectId || dependent.subjectId !== edge.subjectId) {
      throw new RangeError("Prerequisite targets must belong to the declared subject.");
    }
    if (edge.status === "active" &&
        (prerequisite.status !== "active" || dependent.status !== "active")) {
      throw new RangeError("Active prerequisite targets must both be active.");
    }
    prerequisitesById.set(edge.id, edge);
    if (edge.status !== "active") continue;
    const incoming = byDependent.get(edge.dependentTargetId) || [];
    incoming.push(edge);
    byDependent.set(edge.dependentTargetId, incoming);
    const outgoing = byPrerequisite.get(edge.prerequisiteTargetId) || [];
    outgoing.push(edge);
    byPrerequisite.set(edge.prerequisiteTargetId, outgoing);
  }
  const edges = [...prerequisitesById.values()].filter((edge) => edge.status === "active");
  const cycle = findCycle(new Set(targetsById.keys()), edges);
  if (cycle) throw new RangeError("Learning-target prerequisite graph contains a cycle: " + cycle.join(" -> ") + ".");
  const sort = (rows) => rows.sort((a, b) => a.id.localeCompare(b.id));
  for (const rows of byDependent.values()) sort(rows);
  for (const rows of byPrerequisite.values()) sort(rows);
  return { targetsById, prerequisitesById, byDependent, byPrerequisite };
}

/**
 * Project prerequisite readiness from the existing dimension-specific lifecycle
 * profiles. Unknown evidence remains unknown; only explicit gates affect eligibility.
 */
export function evaluateLearningTargetPrerequisites({
  graph,
  lifecycleProfiles,
  targetIds = null
} = {}) {
  if (!graph?.targetsById || !(graph.byDependent instanceof Map)) {
    throw new TypeError("A validated prerequisite graph is required.");
  }
  const profiles = lifecycleProfiles?.profilesByTargetId instanceof Map
    ? lifecycleProfiles.profilesByTargetId
    : lifecycleProfiles instanceof Map ? lifecycleProfiles : new Map();
  const requested = targetIds == null
    ? [...graph.targetsById.keys()]
    : [...new Set(targetIds.map((id) => text(id, "Target id")))];
  const results = requested.filter((id) => graph.targetsById.has(id)).sort()
    .map((dependentTargetId) => {
      const edges = graph.byDependent.get(dependentTargetId) || [];
      const prerequisites = edges.map((edge) => {
        const profile = profiles.get(edge.prerequisiteTargetId) || null;
        const dimension = profile?.dimensionProfiles?.[edge.dimension] || null;
        // The lifecycle policy reports "acquisition" both when there is
        // genuinely no evidence and when evidence exists but has not yet
        // demonstrated independent success. Only the latter is not-yet-met.
        // Unmarked/unknown attempts also remain unknown because they do not
        // appear in latestComparableOutcomesBySource.
        const hasComparableEvidence = Object.values(
          dimension?.latestComparableOutcomesBySource || {}
        ).some((outcome) => outcome?.evidenceId);
        const phase = hasComparableEvidence && dimension &&
          Object.hasOwn(PHASE_RANK, dimension.phase)
          ? dimension.phase
          : null;
        const met = phase !== null && PHASE_RANK[phase] >= PHASE_RANK[edge.minimumPhase];
        const status = phase === null ? "unknown" : met ? "met" : "not-yet-met";
        const evidenceReferences = Object.entries(
          dimension?.latestComparableOutcomesBySource || {}
        ).flatMap(([source, outcome]) => outcome?.evidenceId ? [{
          source,
          evidenceId: String(outcome.evidenceId),
          classification: String(outcome.classification || ""),
          occurredAt: outcome.occurredAt ?? null
        }] : []).sort((left, right) => left.source.localeCompare(right.source));
        return {
          id: edge.id,
          prerequisiteTargetId: edge.prerequisiteTargetId,
          dependentTargetId: edge.dependentTargetId,
          dimension: edge.dimension,
          requiredPhase: edge.minimumPhase,
          observedPhase: phase,
          status,
          evidenceReferences,
          enforcement: edge.enforcement,
          blocksEligibility: edge.enforcement === "gate" && !met,
          reason: status === "met"
            ? "The required " + edge.dimension + " phase has been demonstrated."
            : status === "unknown"
              ? "No phase evidence is recorded for the required " + edge.dimension + " dimension."
              : "The required phase is " + edge.minimumPhase + ", but the current phase is " + phase + "."
        };
      });
      const blockers = prerequisites.filter((item) => item.blocksEligibility);
      return {
        targetId: dependentTargetId,
        eligible: blockers.length === 0,
        prerequisiteCount: prerequisites.length,
        blockerCount: blockers.length,
        prerequisites
      };
    });
  return {
    policyVersion: LEARNING_TARGET_PREREQUISITE_POLICY_VERSION,
    targetCount: results.length,
    gatedTargetCount: results.filter((item) => item.blockerCount > 0).length,
    results
  };
}
