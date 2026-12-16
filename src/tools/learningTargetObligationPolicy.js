import { indexLearningTargets } from "./learningTargetModel.js";

export const LEARNING_TARGET_OBLIGATION_POLICY_VERSION = 1;

const SUPPORTED_PRACTICE_KINDS = new Set([
  "memory-card",
  "memory-analysis",
  "exam-question"
]);

function stableText(value) {
  return value == null ? "" : String(value).trim();
}

function activityForPracticeItem(item) {
  if (item.kind === "exam-question") return "exam-question";
  if (item.kind === "memory-card" || item.kind === "memory-analysis") return "memory";
  return null;
}

function obligationId(targetId, triggerId, practiceItem) {
  return [
    "learning-reactivation-obligation-v1",
    targetId,
    triggerId,
    practiceItem.kind,
    practiceItem.id,
    practiceItem.partId || "",
    practiceItem.contentVersion == null ? "" : String(practiceItem.contentVersion)
  ].map((part) => encodeURIComponent(String(part))).join("|");
}

/**
 * Convert diagnostic lifecycle triggers into concrete, source-owned practice
 * obligations. This function never creates or edits learning evidence.
 *
 * Observed deterioration is constrained to the source/dimension/practice item
 * that produced it. External reassessment signals may use every explicitly
 * mapped practice item for the target, but never guess a mapping.
 */
export function buildLearningTargetReactivationObligations({
  targets = [],
  links = [],
  lifecycleProfiles = [],
  questions = [],
  now = Date.now()
} = {}) {
  if (!Array.isArray(targets) || !Array.isArray(links) || !Array.isArray(lifecycleProfiles)) {
    throw new TypeError("Targets, links and lifecycleProfiles must be arrays.");
  }
  const currentTime = Number(now);
  if (!Number.isFinite(currentTime) || currentTime < 0) {
    throw new TypeError("now must be a finite non-negative timestamp.");
  }

  const graph = indexLearningTargets(targets, links);
  const questionsById = new Map((Array.isArray(questions) ? questions : [])
    .filter((question) => question?.id)
    .map((question) => [String(question.id), question]));
  const profilesById = new Map(lifecycleProfiles.map((profile) => [profile.targetId, profile]));
  const obligations = new Map();
  const exclusions = [];

  for (const profile of lifecycleProfiles) {
    if (!profile?.reactivation?.active) continue;
    const target = graph.targetsById.get(stableText(profile.targetId));
    if (!target || target.status !== "active") continue;
    const targetLinks = graph.linksByTargetId.get(target.id) || [];

    for (const trigger of profile.reactivation.triggers || []) {
      const triggerId = stableText(trigger.id);
      if (trigger.resolved === true) {
        exclusions.push({ targetId: target.id, triggerId: triggerId || null, reason: "Reactivation trigger is already resolved." });
        continue;
      }
      if (!triggerId) {
        exclusions.push({ targetId: target.id, reason: "Reactivation trigger has no stable ID." });
        continue;
      }

      const linkedPractice = targetLinks.filter((link) =>
        (link.relationship === "practises" || link.relationship === "assesses") &&
        (!trigger.dimension || link.dimension === trigger.dimension) &&
        (!trigger.source ||
          (trigger.source === "memory" && link.practiceItem.kind.startsWith("memory-")) ||
          (trigger.source === "exam-question" && link.practiceItem.kind === "exam-question"))
      );

      const triggerItems = Array.isArray(trigger.practiceItems)
        ? trigger.practiceItems
        : [];
      const allowedKeys = triggerItems.length
        ? new Set(triggerItems.map((item) => [
            item?.kind || "",
            item?.id || "",
            item?.partId || "",
            item?.contentVersion == null ? "" : String(item.contentVersion)
          ].map(String).join("|")))
        : null;

      const matchingLinks = linkedPractice.filter((link) => {
        if (link.practiceItem.kind === "exam-question" &&
            link.practiceItem.contentVersion != null) {
          const question = questionsById.get(link.practiceItem.id);
          if (question && Number(question.contentVersion || 1) !== link.practiceItem.contentVersion) {
            exclusions.push({
              targetId: target.id,
              triggerId,
              practiceItem: { ...link.practiceItem },
              reason: "The reactivation link refers to an older question content version."
            });
            return false;
          }
        }
        if (!allowedKeys) return true;
        const item = link.practiceItem;
        const exact = [item.kind, item.id, item.partId || "",
          item.contentVersion == null ? "" : String(item.contentVersion)].map(String).join("|");
        const wholeQuestionFallback = item.kind === "exam-question" &&
          !item.partId && triggerItems.some((candidate) =>
            candidate?.kind === item.kind && candidate?.id === item.id
          );
        return allowedKeys.has(exact) || wholeQuestionFallback;
      });

      const seenItems = new Set();
      for (const link of matchingLinks) {
        const practiceItem = { ...link.practiceItem };
        const activity = activityForPracticeItem(practiceItem);
        if (!activity) {
          exclusions.push({
            targetId: target.id,
            triggerId,
            practiceItem,
            reason: "The current Scheduler cannot launch this practice-item kind yet."
          });
          continue;
        }
        const itemId = (activity === "exam-question" ? "exam-question:" : "memory:") +
          practiceItem.id;
        const itemKey = [itemId, practiceItem.partId || "",
          practiceItem.contentVersion == null ? "" : String(practiceItem.contentVersion)].join("|");
        if (seenItems.has(itemKey)) continue;
        seenItems.add(itemKey);

        const id = obligationId(target.id, triggerId, practiceItem);
        const evidenceReferences = [];
        if (trigger.evidenceReference) {
          evidenceReferences.push({
            evidenceId: String(trigger.evidenceReference),
            role: "triggering-outcome"
          });
        }
        if (trigger.previousSuccessEvidenceId) {
          evidenceReferences.push({
            evidenceId: String(trigger.previousSuccessEvidenceId),
            role: "previous-qualifying-result"
          });
        }

        obligations.set(id, {
          id,
          targetId: target.id,
          targetTitle: target.title,
          subjectId: target.subjectId,
          triggerId,
          triggerType: stableText(trigger.type) || "reactivation",
          dimension: trigger.dimension ?? link.dimension ?? null,
          source: trigger.source ?? (activity === "memory" ? "memory" : "exam-question"),
          itemId,
          activity,
          practiceItem,
          linkIds: [link.id],
          reason: stableText(trigger.reason) || "A mapped learning target has an active reason for reassessment.",
          evidenceReferences,
          createdAt: Number.isFinite(Number(trigger.occurredAt))
            ? Number(trigger.occurredAt)
            : currentTime,
          retirement: {
            rule: "lifecycle-trigger-cleared",
            triggerId
          }
        });
      }

      if (!matchingLinks.length) {
        exclusions.push({
          targetId: target.id,
          triggerId,
          reason: "No supported, explicitly mapped practice action matches this reactivation trigger."
        });
      }
    }
  }

  const rows = [...obligations.values()].sort((left, right) =>
    left.targetId.localeCompare(right.targetId) ||
    left.triggerId.localeCompare(right.triggerId) ||
    left.itemId.localeCompare(right.itemId) ||
    left.id.localeCompare(right.id)
  );

  return {
    policyVersion: LEARNING_TARGET_OBLIGATION_POLICY_VERSION,
    targetCount: profilesById.size,
    triggerCount: lifecycleProfiles.reduce((sum, profile) =>
      sum + (profile?.reactivation?.triggers?.length || 0), 0),
    obligationCount: rows.length,
    obligations: rows,
    exclusions
  };
}
