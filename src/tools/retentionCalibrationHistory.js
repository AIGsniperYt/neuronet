// Rebuild item-local retention calibration deterministically from immutable
// learning-session events. The derived state is a cache: the audit source remains
// the original forecast/evaluation events stored with each session.

import {
  createRetentionCalibrationState,
  updateRetentionCalibration
} from "./retentionCalibrationPolicy.js";

export const RETENTION_CALIBRATION_HISTORY_VERSION = 1;

function targetKey(target) {
  const kind = String(target?.kind || "").trim();
  const id = String(target?.id || "").trim();
  return kind && id ? kind + ":" + id : "";
}

/**
 * Replay all recorded prediction evaluations in time order.
 *
 * Each evaluation event carries the policy options used at the time, so a
 * later default change does not silently alter how prior outcomes are replayed.
 * Returns the derived per-target state map plus any audit mismatches between
 * replayed and recorded parameter snapshots.
 */
export function rebuildRetentionCalibrationStates(sessions = []) {
  if (!Array.isArray(sessions)) throw new TypeError("sessions must be an array.");
  const records = [];
  for (const session of sessions) {
    for (const event of Array.isArray(session?.events) ? session.events : []) {
      if (event?.type !== "first-pass-outcome-recorded" || !event.retentionEvaluation) continue;
      const evaluation = event.retentionEvaluation;
      const key = targetKey(evaluation.target);
      if (!key || !String(evaluation.predictionId || "").trim()) continue;
      records.push({
        key,
        // Replay in observation time, not UI confirmation/ingestion time.
        // Imported or delayed attempts may be recorded long after they occurred.
        at: Number(evaluation.observedAt ?? event.at) || 0,
        recordedAt: Number(event.at) || 0,
        predictionId: String(evaluation.predictionId),
        evaluation,
        options: event.retentionCalibrationOptions || {},
        recordedUpdate: event.retentionCalibrationUpdate || null
      });
    }
  }
  records.sort((left, right) =>
    left.at - right.at ||
    left.key.localeCompare(right.key) ||
    left.predictionId.localeCompare(right.predictionId)
  );

  const states = new Map();
  const diagnostics = {
    replayedEvaluations: 0,
    duplicatePredictions: 0,
    snapshotMismatches: [],
    skippedMalformedEvents: 0
  };

  for (const record of records) {
    let current = states.get(record.key);
    if (!current) {
      const [kind, ...idParts] = record.key.split(":");
      current = createRetentionCalibrationState({
        target: { kind, id: idParts.join(":") }
      });
    }
    try {
      const result = updateRetentionCalibration(current, record.evaluation, record.options);
      const recordedAfter = record.recordedUpdate?.parameterAfter;
      if (recordedAfter != null &&
          Math.abs(Number(recordedAfter) - Number(result.state.intervalMultiplier)) > 1e-8) {
        diagnostics.snapshotMismatches.push({
          target: record.key,
          predictionId: record.predictionId,
          recordedParameterAfter: Number(recordedAfter),
          replayedParameterAfter: Number(result.state.intervalMultiplier),
          policyVersion: Number(record.evaluation.policyVersion) || 1
        });
      }
      states.set(record.key, result.state);
      diagnostics.replayedEvaluations += 1;
    } catch (error) {
      if (/already been processed/.test(error.message || "")) {
        diagnostics.duplicatePredictions += 1;
      } else {
        diagnostics.skippedMalformedEvents += 1;
      }
    }
  }

  return {
    schemaVersion: RETENTION_CALIBRATION_HISTORY_VERSION,
    states,
    diagnostics
  };
}

export function getRetentionCalibrationState(replay, target) {
  const key = targetKey(target);
  if (!key) throw new TypeError("A retention calibration target is required.");
  return replay?.states?.get(key) || createRetentionCalibrationState({
    target: { kind: String(target.kind), id: String(target.id) }
  });
}
