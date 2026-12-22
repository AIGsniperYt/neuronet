/**
 * Project explicitly mapped source evidence onto stable learning objectives.
 * Topic links and question-level marks are intentionally not used as fallbacks.
 */
export const OBJECTIVE_EVIDENCE_POLICY_VERSION = 1;

function text(value) {
  return value == null ? "" : String(value).trim();
}

function ids(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(text).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function eventTime(event) {
  if (event?.occurredAt == null || event.occurredAt === "") return null;
  const value = Number(event?.occurredAt);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function sourceRef(event, fallback) {
  return text(event?.id || event?.attemptId || fallback);
}

function marksRatio(awarded, available) {
  const score = Number(awarded);
  const maximum = Number(available);
  return Number.isFinite(score) && Number.isFinite(maximum) && maximum > 0 && score >= 0 && score <= maximum
    ? score / maximum
    : null;
}

function logGamma(value) {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.3234287776531,
    -176.6150291621406, 12.5073432786869, -0.13857109526572,
    9.984369578019572e-6, 1.505632735149312e-7
  ];
  const shifted = value - 1;
  let sum = 0.9999999999998099;
  for (let index = 0; index < coefficients.length; index += 1) {
    sum += coefficients[index] / (shifted + index + 1);
  }
  const t = shifted + coefficients.length - 0.5;
  return 0.9189385332046727 + (shifted + 0.5) * Math.log(t) - t + Math.log(sum);
}

function betaContinuedFraction(a, b, x) {
  const maxIterations = 200;
  const epsilon = 3e-14;
  const minimum = 1e-300;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - qab * x / qap;
  if (Math.abs(d) < minimum) d = minimum;
  d = 1 / d;
  let value = d;
  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    const twice = 2 * iteration;
    let coefficient = iteration * (b - iteration) * x /
      ((qam + twice) * (a + twice));
    d = 1 + coefficient * d;
    if (Math.abs(d) < minimum) d = minimum;
    c = 1 + coefficient / c;
    if (Math.abs(c) < minimum) c = minimum;
    d = 1 / d;
    value *= d * c;
    coefficient = -(a + iteration) * (qab + iteration) * x /
      ((a + twice) * (qap + twice));
    d = 1 + coefficient * d;
    if (Math.abs(d) < minimum) d = minimum;
    c = 1 + coefficient / c;
    if (Math.abs(c) < minimum) c = minimum;
    d = 1 / d;
    const delta = d * c;
    value *= delta;
    if (Math.abs(delta - 1) <= epsilon) return value;
  }
  throw new Error("Beta interval calculation did not converge.");
}

function regularizedBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) +
    a * Math.log(x) + b * Math.log1p(-x)
  );
  return x < (a + 1) / (a + b + 2)
    ? front * betaContinuedFraction(a, b, x) / a
    : 1 - front * betaContinuedFraction(b, a, 1 - x) / b;
}

function betaQuantile(probability, a, b) {
  if (probability <= 0) return 0;
  if (probability >= 1) return 1;
  let lower = 0;
  let upper = 1;
  for (let iteration = 0; iteration < 80; iteration += 1) {
    const middle = (lower + upper) / 2;
    if (regularizedBeta(middle, a, b) < probability) lower = middle;
    else upper = middle;
  }
  return (lower + upper) / 2;
}

function emptyProjection(objective) {
  return {
    objectiveId: objective.id,
    subjectId: objective.subjectId,
    topicIds: ids(objective.topicIds),
    exposure: [],
    reconstruction: [],
    retrieval: [],
    application: [],
    applicationHistory: [],
    applicationSummary: null,
    todoActivity: [],
    unknowns: []
  };
}

/**
 * Build a deterministic, descriptive evidence projection. This function does
 * not infer objectives, declare mastery, create actions, or close repairs.
 */
export function projectObjectiveEvidence({
  objectives = [],
  lessonEvents = [],
  memoryEvidence = [],
  examEvidence = [],
  todoTasks = [],
  now = Date.now()
} = {}) {
  if (!Array.isArray(objectives)) throw new TypeError("objectives must be an array.");
  const timestamp = Number(now);
  if (!Number.isFinite(timestamp) || timestamp < 0) throw new TypeError("now must be a non-negative timestamp.");

  const byId = new Map();
  for (const raw of objectives) {
    const id = text(raw?.id);
    if (!id) throw new TypeError("Every objective requires a stable id.");
    if (byId.has(id)) throw new TypeError("Duplicate objective ID: " + id);
    byId.set(id, { ...raw, id });
  }
  const projections = new Map([...byId.values()].map((objective) => [objective.id, emptyProjection(objective)]));
  const unmapped = [];
  const unknownObjectiveIds = new Set();

  const projectMapped = (event, objectiveIds, collection, sourceType, fallback) => {
    const occurredAt = eventTime(event);
    const ref = sourceRef(event, fallback);
    const mappedIds = ids(objectiveIds);
    if (occurredAt === null || occurredAt > timestamp) return;
    if (!mappedIds.length) {
      unmapped.push({ sourceType, sourceId: ref, occurredAt, reason: "no-explicit-objective-mapping" });
      return;
    }
    let matched = false;
    for (const objectiveId of mappedIds) {
      const projection = projections.get(objectiveId);
      if (!projection) {
        unknownObjectiveIds.add(objectiveId);
        continue;
      }
      matched = true;
      projection[collection].push({ ...event, sourceType, sourceId: ref, occurredAt, objectiveId });
    }
    if (!matched) unmapped.push({ sourceType, sourceId: ref, occurredAt, reason: "objective-id-not-in-catalogue" });
  };

  for (const event of lessonEvents) {
    const mode = text(event?.mode);
    const collection = mode === "reconstruction" ? "reconstruction" : "exposure";
    projectMapped(event, event?.objectiveIds, collection, "lesson", "lesson-event");
  }

  for (const event of memoryEvidence) {
    const grade = text(event?.outcome?.grade);
    projectMapped({ ...event, grade }, event?.objectiveIds ?? event?.context?.objectiveIds,
      "retrieval", "memory", "memory-event");
  }

  for (const event of examEvidence) {
    const occurredAt = eventTime(event);
    const ref = sourceRef(event, "exam-attempt");
    if (occurredAt === null || occurredAt > timestamp) continue;
    const parts = Array.isArray(event?.parts) ? event.parts : [];
    const criteria = Array.isArray(event?.criterionOutcomes) ? event.criterionOutcomes : [];
    const mappedUnitRefsByObjective = new Map();
    for (const [unitType, units] of [["part", parts], ["criterion", criteria]]) {
      for (const unit of units) {
        for (const objectiveId of ids(unit?.objectiveIds)) {
          if (!byId.has(objectiveId)) continue;
          const refs = mappedUnitRefsByObjective.get(objectiveId) || [];
          refs.push({ type: unitType, id: text(unit.partId || unit.criterionId) });
          mappedUnitRefsByObjective.set(objectiveId, refs);
        }
      }
    }
    for (const [objectiveId, sourceUnitRefs] of mappedUnitRefsByObjective) {
      projections.get(objectiveId).applicationHistory.push({
        sourceType: "exam-question",
        sourceId: ref,
        occurredAt,
        questionId: text(event?.target?.id || event?.questionId),
        questionVersion: Number.isSafeInteger(Number(event?.questionVersion)) ? Number(event.questionVersion) : null,
        markingStatus: text(event?.outcome?.markingStatus),
        markingSource: text(event?.outcome?.markingSource),
        scored: sourceUnitRefs.some((source) => {
          const unit = source.type === "part"
            ? parts.find((row) => text(row?.partId) === source.id)
            : criteria.find((row) => text(row?.criterionId) === source.id);
          return marksRatio(unit?.awardedMarks, unit?.availableMarks) !== null;
        }),
        sourceUnitRefs: sourceUnitRefs.sort((a, b) => (a.type + a.id).localeCompare(b.type + b.id))
      });
    }
    const recordsByObjective = new Map();
    const addRecord = (record, sourceUnitType, sourceUnitId) => {
      const ratio = marksRatio(record?.awardedMarks, record?.availableMarks);
      if (ratio === null) return;
      for (const objectiveId of ids(record?.objectiveIds)) {
        if (!byId.has(objectiveId)) {
          unknownObjectiveIds.add(objectiveId);
          continue;
        }
        const group = recordsByObjective.get(objectiveId) || [];
        group.push({
          ratio,
          awardedMarks: Number(record.awardedMarks),
          availableMarks: Number(record.availableMarks),
          sourceUnitType,
          sourceUnitId: text(sourceUnitId)
        });
        recordsByObjective.set(objectiveId, group);
      }
    };
    for (const part of parts) addRecord(part, "part", part?.partId);
    // Criteria are used only when no explicitly mapped marked parts exist for
    // that objective, avoiding double-counting overlapping representations.
    for (const criterion of criteria) addRecord(criterion, "criterion", criterion?.criterionId);

    const directlyMappedPartObjectives = new Set();
    for (const part of parts) {
      if (marksRatio(part?.awardedMarks, part?.availableMarks) === null) continue;
      for (const objectiveId of ids(part?.objectiveIds)) directlyMappedPartObjectives.add(objectiveId);
    }
    for (const [objectiveId, records] of recordsByObjective) {
      const selected = directlyMappedPartObjectives.has(objectiveId)
        ? records.filter((record) => record.sourceUnitType === "part")
        : records.filter((record) => record.sourceUnitType === "criterion");
      if (!selected.length) continue;
      const awardedMarks = selected.reduce((sum, record) => sum + record.awardedMarks, 0);
      const availableMarks = selected.reduce((sum, record) => sum + record.availableMarks, 0);
      projections.get(objectiveId).application.push({
        sourceType: "exam-question",
        sourceId: ref,
        occurredAt,
        questionId: text(event?.target?.id || event?.questionId),
        questionVersion: Number.isSafeInteger(Number(event?.questionVersion)) ? Number(event.questionVersion) : null,
        markingStatus: text(event?.outcome?.markingStatus),
        markingSource: text(event?.outcome?.markingSource),
        awardedMarks,
        availableMarks,
        scoreRatio: awardedMarks / availableMarks,
        sampleUnitCount: selected.length,
        sourceUnitRefs: selected.map((record) => ({ type: record.sourceUnitType, id: record.sourceUnitId }))
      });
    }

    const explicitMappedIds = new Set([
      ...parts.flatMap((part) => ids(part?.objectiveIds)),
      ...criteria.flatMap((criterion) => ids(criterion?.objectiveIds))
    ]);
    for (const objectiveId of explicitMappedIds) {
      if (byId.has(objectiveId)) continue;
      unknownObjectiveIds.add(objectiveId);
    }
    if (!explicitMappedIds.size) {
      unmapped.push({ sourceType: "exam-question", sourceId: ref, occurredAt, reason: "no-explicit-objective-mapping" });
    }
  }

  for (const task of todoTasks) {
    if (task?.done !== true) continue;
    if (task.completedAt == null || task.completedAt === "") continue;
    const occurredAt = eventTime({ occurredAt: task.completedAt });
    if (occurredAt === null || occurredAt > timestamp) continue;
    const taskId = text(task.id);
    const mappedIds = ids(task.objectiveIds);
    if (!mappedIds.length) continue;
    for (const objectiveId of mappedIds) {
      const projection = projections.get(objectiveId);
      if (!projection) {
        unknownObjectiveIds.add(objectiveId);
        continue;
      }
      projection.todoActivity.push({ sourceType: "todo", sourceId: taskId, occurredAt, completionRuleSatisfied: true });
    }
  }

  const sortEvents = (rows) => rows.sort((a, b) => a.occurredAt - b.occurredAt || a.sourceId.localeCompare(b.sourceId));
  for (const projection of projections.values()) {
    for (const key of ["exposure", "reconstruction", "retrieval", "application", "applicationHistory", "todoActivity"]) {
      sortEvents(projection[key]);
    }
    const latestByQuestionVersion = new Map();
    for (const attempt of projection.application) {
      const partScope = attempt.sourceUnitRefs
        .map((source) => source.type + ":" + source.id)
        .sort((a, b) => a.localeCompare(b))
        .join("|");
      const dependencyKey = JSON.stringify([attempt.questionId, attempt.questionVersion, partScope]);
      const previous = latestByQuestionVersion.get(dependencyKey);
      if (!previous || attempt.occurredAt > previous.occurredAt ||
          (attempt.occurredAt === previous.occurredAt && attempt.sourceId.localeCompare(previous.sourceId) > 0)) {
        latestByQuestionVersion.set(dependencyKey, attempt);
      }
    }
    const independentLatestAttempts = [...latestByQuestionVersion.values()];
    const fractionalSuccesses = independentLatestAttempts.reduce((sum, attempt) => sum + attempt.scoreRatio, 0);
    const fractionalFailures = independentLatestAttempts.reduce((sum, attempt) => sum + (1 - attempt.scoreRatio), 0);
    const alpha = 1 + fractionalSuccesses;
    const beta = 1 + fractionalFailures;
    projection.applicationSummary = {
      available: independentLatestAttempts.length > 0,
      alpha,
      beta,
      posteriorMean: alpha / (alpha + beta),
      posteriorVariance: (alpha * beta) / (((alpha + beta) ** 2) * (alpha + beta + 1)),
      posteriorP10: betaQuantile(0.1, alpha, beta),
      posteriorP90: betaQuantile(0.9, alpha, beta),
      intervalMethod: "beta-inverse-cdf-bisection",
      observedAttemptCount: projection.applicationHistory.length,
      predictionSampleCount: independentLatestAttempts.length,
      excludedDependentAttemptCount: projection.application.length - independentLatestAttempts.length,
      independenceAssumption: "different-question-version-part-scopes-treated-as-independent; calibration-required"
    };
  }
  unmapped.sort((a, b) => a.occurredAt - b.occurredAt || a.sourceId.localeCompare(b.sourceId));

  return {
    policyVersion: OBJECTIVE_EVIDENCE_POLICY_VERSION,
    asOf: timestamp,
    objectives: [...projections.values()],
    unmapped,
    unknownObjectiveIds: [...unknownObjectiveIds].sort((a, b) => a.localeCompare(b))
  };
}
