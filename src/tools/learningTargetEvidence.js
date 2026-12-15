import {
  examEvidencePracticeItemRef,
  getLinksForPracticeItem,
  indexLearningTargets,
  memoryEvidencePracticeItemRef
} from "./learningTargetModel.js";

export const LEARNING_TARGET_EVIDENCE_PROJECTION_VERSION = 1;

function requiredText(value, field) {
  const text = value == null ? "" : String(value).trim();
  if (!text) throw new TypeError(field + " is required.");
  return text;
}

function optionalTimestamp(value, field) {
  if (value == null) return null;
  const timestamp = Number(value);
  if (!Number.isFinite(timestamp) || timestamp < 0) {
    throw new TypeError(field + " must be null or a finite non-negative number.");
  }
  return timestamp;
}

function plainClone(value) {
  if (value == null) return value ?? null;
  return JSON.parse(JSON.stringify(value));
}

function compareObservations(left, right) {
  const leftTime = left.occurredAt;
  const rightTime = right.occurredAt;
  if (leftTime == null && rightTime != null) return 1;
  if (leftTime != null && rightTime == null) return -1;
  if (leftTime != null && rightTime != null && leftTime !== rightTime) {
    return leftTime - rightTime;
  }
  return left.id.localeCompare(right.id);
}

function createObservation({ targetId, link, evidenceId, source, occurredAt, practiceItem, scope, nativeEvidence }) {
  const id = [
    "target-evidence-v1",
    targetId,
    link.id,
    source,
    evidenceId,
    scope
  ].map(encodeURIComponent).join("|");
  return {
    id,
    evidenceId,
    source,
    occurredAt,
    targetId,
    linkId: link.id,
    relationship: link.relationship,
    dimension: link.dimension ?? null,
    practiceItem: plainClone(practiceItem),
    scope,
    nativeEvidence: plainClone(nativeEvidence)
  };
}

function memoryNativeEvidence(event) {
  const outcome = event.outcome || {};
  return {
    modelVersion: event.provenance?.modelVersion ?? null,
    sessionId: event.sessionId ?? null,
    actionType: event.action?.type ?? null,
    grade: outcome.grade ?? null,
    responseTimeMs: outcome.responseTimeMs ?? null,
    responseTimeMsUsedForSrs: outcome.responseTimeMsUsedForSrs ?? null,
    answerReviewDwellMs: outcome.answerReviewDwellMs ?? null,
    context: plainClone(event.context || {}),
    provenance: plainClone(event.provenance || {})
  };
}

function examQuestionNativeEvidence(event) {
  const outcome = event.outcome || {};
  return {
    modelVersion: event.modelVersion ?? null,
    sessionId: event.sessionId ?? null,
    questionVersion: event.questionVersion,
    attempt: plainClone(event.attempt || {}),
    marks: {
      awarded: outcome.awardedMarks ?? null,
      available: outcome.availableMarks ?? null,
      scoreRatio: outcome.scoreRatio ?? null
    },
    confidence: outcome.confidence ?? null,
    marking: {
      status: outcome.markingStatus ?? "unknown",
      source: outcome.markingSource ?? "unknown"
    },
    timing: plainClone(event.timing || {}),
    context: plainClone(event.context || {}),
    provenance: plainClone(event.provenance || {})
  };
}

function examPartNativeEvidence(event, part) {
  const outcome = event.outcome || {};
  return {
    modelVersion: event.modelVersion ?? null,
    sessionId: event.sessionId ?? null,
    questionVersion: event.questionVersion,
    attempt: plainClone(event.attempt || {}),
    part: {
      partId: part.partId,
      marks: {
        awarded: part.awardedMarks ?? null,
        available: part.availableMarks ?? null
      },
      skillIds: Array.isArray(part.skillIds) ? [...part.skillIds] : [],
      lostMarkReasons: Array.isArray(part.lostMarkReasons) ? [...part.lostMarkReasons] : []
    },
    // These signals were recorded for the whole question, not this part.
    questionLevelSignals: {
      confidence: outcome.confidence ?? null,
      marking: {
        status: outcome.markingStatus ?? "unknown",
        source: outcome.markingSource ?? "unknown"
      },
      timing: plainClone(event.timing || {})
    },
    context: plainClone(event.context || {}),
    provenance: plainClone(event.provenance || {})
  };
}

function appendObservation(profiles, observation) {
  const profile = profiles.get(observation.targetId);
  if (!profile) throw new TypeError("Evidence references missing target profile: " + observation.targetId);
  if (observation.dimension == null) {
    profile.unassigned.push(observation);
  } else {
    profile.byDimension[observation.dimension].push(observation);
  }
  profile.associationObservationCount += 1;
}

/**
 * Project immutable source events onto explicitly linked learning targets.
 *
 * This is a read-only projection, not a new evidence store or mastery score.
 * Question-level marks are attached only to whole-question links; part marks
 * are attached only to links for that exact part. Memory grades remain Memory
 * grades. A null link dimension goes to unassigned, never an inferred bucket.
 */
export function projectLearningTargetEvidence({
  targets = [],
  links = [],
  memoryEvidence = [],
  examEvidence = []
} = {}) {
  if (!Array.isArray(targets) || !Array.isArray(links) ||
      !Array.isArray(memoryEvidence) || !Array.isArray(examEvidence)) {
    throw new TypeError("Targets, links and source evidence must be arrays.");
  }

  const graph = indexLearningTargets(targets, links);
  const profiles = new Map();
  for (const target of graph.targetsById.values()) {
    profiles.set(target.id, {
      targetId: target.id,
      subjectId: target.subjectId,
      targetKind: target.kind,
      title: target.title,
      status: target.status,
      byDimension: {
        understanding: [],
        retrieval: [],
        application: [],
        "analysis-evaluation": [],
        transfer: [],
        retention: [],
        fluency: []
      },
      unassigned: [],
      sourceEvidenceCount: 0,
      associationObservationCount: 0
    });
  }

  const seenEvidence = new Set();
  const registerEvidence = (source, event) => {
    if (!event || typeof event !== "object" || Array.isArray(event)) {
      throw new TypeError(source + " evidence events must be objects.");
    }
    const evidenceId = requiredText(event.id, source + " evidence id");
    const key = source + "|" + evidenceId;
    if (seenEvidence.has(key)) {
      throw new TypeError("Duplicate " + source + " evidence ID: " + evidenceId + ".");
    }
    seenEvidence.add(key);
    return {
      evidenceId,
      occurredAt: optionalTimestamp(event.occurredAt, source + ".occurredAt")
    };
  };

  for (const event of memoryEvidence) {
    const { evidenceId, occurredAt } = registerEvidence("memory", event);
    const practiceItem = memoryEvidencePracticeItemRef(event);
    const matchingLinks = getLinksForPracticeItem(graph, practiceItem);
    const matchedTargets = new Set();
    for (const link of matchingLinks) {
      const observation = createObservation({
        targetId: link.targetId,
        link,
        evidenceId,
        source: "memory",
        occurredAt,
        practiceItem,
        scope: "memory-item",
        nativeEvidence: memoryNativeEvidence(event)
      });
      appendObservation(profiles, observation);
      matchedTargets.add(link.targetId);
    }
    for (const targetId of matchedTargets) profiles.get(targetId).sourceEvidenceCount += 1;
  }

  for (const event of examEvidence) {
    const { evidenceId, occurredAt } = registerEvidence("exam-question", event);
    const questionRef = examEvidencePracticeItemRef(event);
    const questionLinks = getLinksForPracticeItem(graph, questionRef)
      .filter((link) => link.practiceItem.partId == null);
    const matchedTargets = new Set();

    for (const link of questionLinks) {
      appendObservation(profiles, createObservation({
        targetId: link.targetId,
        link,
        evidenceId,
        source: "exam-question",
        occurredAt,
        practiceItem: questionRef,
        scope: "question",
        nativeEvidence: examQuestionNativeEvidence(event)
      }));
      matchedTargets.add(link.targetId);
    }

    const parts = Array.isArray(event.parts) ? event.parts : [];
    const seenPartIds = new Set();
    for (const part of parts) {
      const partId = requiredText(part?.partId, "Exam evidence partId");
      if (seenPartIds.has(partId)) {
        throw new TypeError("Duplicate exam evidence part ID: " + partId + ".");
      }
      seenPartIds.add(partId);
      const partRef = examEvidencePracticeItemRef(event, partId);
      const partLinks = getLinksForPracticeItem(graph, partRef)
        .filter((link) => link.practiceItem.partId === partId);
      for (const link of partLinks) {
        appendObservation(profiles, createObservation({
          targetId: link.targetId,
          link,
          evidenceId,
          source: "exam-question",
          occurredAt,
          practiceItem: partRef,
          scope: "question-part",
          nativeEvidence: examPartNativeEvidence(event, part)
        }));
        matchedTargets.add(link.targetId);
      }
    }

    for (const targetId of matchedTargets) profiles.get(targetId).sourceEvidenceCount += 1;
  }

  for (const profile of profiles.values()) {
    for (const observations of Object.values(profile.byDimension)) {
      observations.sort(compareObservations);
    }
    profile.unassigned.sort(compareObservations);
  }

  return {
    schemaVersion: LEARNING_TARGET_EVIDENCE_PROJECTION_VERSION,
    targetCount: profiles.size,
    sourceEvidenceCount: seenEvidence.size,
    associationObservationCount: [...profiles.values()]
      .reduce((total, profile) => total + profile.associationObservationCount, 0),
    profilesByTargetId: profiles
  };
}

export function getLearningTargetEvidenceProfile(projection, targetId) {
  return projection?.profilesByTargetId?.get(String(targetId || "")) || null;
}
