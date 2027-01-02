import { getSyncQueueView, getSyncConflicts, resolveSyncConflict } from "../db.js";
import {
  getCloudSyncMetrics, getLocalSyncRecordCount, getCurrentSyncStatus, syncNow,
  forcePushLocalToCloud, restoreCloudToDevice, undoLastCloudReplacement
} from "../sync.js";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function hasPendingCloudRestore() {
  try {
    return !!window.localStorage.getItem("neuronet.pending-cloud-restore.v1");
  } catch {
    return true;
  }
}

function formatBytes(value) {
  const bytes = Math.max(0, Number(value) || 0);
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function formatDateTime(value) {
  const timestamp = Number(value);
  if (!timestamp) return "—";
  return new Intl.DateTimeFormat(undefined, { dateStyle:"medium", timeStyle:"short" }).format(new Date(timestamp));
}

function operationLabel(type) {
  return type === "delete" ? "Delete" : "Save";
}

export async function initDataObservatory() {
  const root = document.getElementById("dataObservatory");
  if (!root) return;

  const notice = root.querySelector("#obsNotice");
  const progress = root.querySelector("#obsProgress");
  const progressLabel = root.querySelector("#obsProgressLabel");
  const progressCount = root.querySelector("#obsProgressCount");
  const progressFill = root.querySelector("#obsProgressFill");
  const summary = root.querySelector("#obsSummary");
  const queueRows = root.querySelector("#obsQueueRows");
  const queueCount = root.querySelector("#obsQueueCount");
  const queueMore = root.querySelector("#obsQueueMore");
  const syncedRows = root.querySelector("#obsSyncedRows");
  const syncedCount = root.querySelector("#obsSyncedCount");
  const diagnostics = root.querySelector("#obsCloudDiagnostics");
  const conflictSection = root.querySelector("#obsConflictSection");
  const conflictTitle = root.querySelector("#obsConflictTitle");
  const conflictDescription = root.querySelector("#obsConflictDescription");
  const conflictList = root.querySelector("#obsConflictList");
  const recoveryDialog = root.querySelector("#obsRecoveryDialog");
  const actionConfirmDialog = root.querySelector("#obsActionConfirmDialog");
  const actionConfirmTitle = root.querySelector("#obsActionConfirmTitle");
  const actionConfirmImpact = root.querySelector("#obsActionConfirmImpact");
  const actionConfirmWarning = root.querySelector("#obsActionConfirmWarning");
  const actionConfirmPhrase = root.querySelector("#obsActionConfirmPhrase");
  const actionConfirmInput = root.querySelector("#obsActionConfirmInput");
  const actionConfirmButton = root.querySelector("#obsActionConfirmButton");
  const actionConfirmCancel = root.querySelector("#obsActionConfirmCancel");
  const forcePushButton = root.querySelector("#obsForcePushLocal");
  const restoreCloudButton = root.querySelector("#obsRestoreCloud");
  const reviewConflictsButton = root.querySelector("#obsReviewConflicts");
  const recoveryDismissButton = root.querySelector("#obsRecoveryDismiss");
  const recoveryAvailability = root.querySelector("#obsRecoveryAvailability");
  const openRecoveryButton = root.querySelector("#obsOpenRecovery");
  const checkpointPanel = root.querySelector("#obsCheckpointPanel");
  const checkpointDescription = root.querySelector("#obsCheckpointDescription");
  const undoReplacementButton = root.querySelector("#obsUndoReplacement");
  const refreshButton = root.querySelector("#obsRefresh");
  const syncButton = root.querySelector("#obsSyncNow");
  let refreshing = false;
  let liveStatus = getCurrentSyncStatus();
  let latestCloudMetrics = null;
  let conflictPrompted = false;

  function setNotice(message, state = "idle") {
    if (!notice) return;
    notice.textContent = message;
    notice.dataset.state = state;
  }

  function renderQueue(queue, localRecordCount, cloudMetrics) {
    const pending = queue.pending || [];
    if (queueRows) {
      queueRows.innerHTML = pending.length ? pending.map((entry) => {
        const status = entry.status === "conflict" ? "Conflict" : "Waiting";
        const state = entry.status === "conflict" ? "conflict" : "pending";
        const fullId = String(entry.recordId || "");
        const shownId = fullId.length > 30 ? fullId.slice(0, 27) + "…" : fullId;
        return `
          <tr data-queue-operation data-collection="${escapeHtml(entry.collection)}" data-record-id="${escapeHtml(fullId)}">
            <td>${escapeHtml(operationLabel(entry.type))}</td>
            <td>${escapeHtml(entry.collection)}</td>
            <td><span class="nn-cloud-id nn-mono" title="${escapeHtml(fullId)}">${escapeHtml(shownId)}</span></td>
            <td class="nn-mono">${escapeHtml(formatDateTime(entry.queuedAt))}</td>
            <td data-queue-status><span class="nn-cloud-badge" data-state="${state}">${status}</span></td>
          </tr>
        `;
      }).join("") : '<tr><td colspan="5" class="nn-muted">The local outbox is empty. There are no changes waiting to upload.</td></tr>';
    }

    if (queueCount) {
      queueCount.textContent = `${queue.pendingCount} queued · ${queue.readyCount} ready · ${queue.blockedCount} blocked`;
    }
    if (queueMore) {
      queueMore.textContent = queue.pendingCount > pending.length
        ? `Showing ${pending.length} of ${queue.pendingCount} queued operations.`
        : "The queue updates as records are edited and as the cloud acknowledges them.";
    }

    const recentlySynced = queue.recentlySynced || [];
    if (syncedRows) {
      syncedRows.innerHTML = recentlySynced.length ? recentlySynced.map((entry) => {
        const fullId = String(entry.recordId || "");
        const shownId = fullId.length > 30 ? fullId.slice(0, 27) + "…" : fullId;
        return `
          <tr>
            <td>${escapeHtml(operationLabel(entry.operationType))}</td>
            <td>${escapeHtml(entry.collection)}</td>
            <td><span class="nn-cloud-id nn-mono" title="${escapeHtml(fullId)}">${escapeHtml(shownId)}</span></td>
            <td class="nn-mono">${escapeHtml(formatDateTime(entry.updatedAt))}</td>
            <td class="nn-mono">v${Number(entry.serverVersion)} · r${Number(entry.serverRevision)}</td>
          </tr>
        `;
      }).join("") : '<tr><td colspan="5" class="nn-muted">No cloud acknowledgements have been recorded on this device yet.</td></tr>';
    }
    if (syncedCount) syncedCount.textContent = `${queue.acknowledgedCount} acknowledged record versions tracked`;

    if (summary) {
      const cards = [
        ["Records on this device", localRecordCount],
        ["Records in the cloud", cloudMetrics ? Number(cloudMetrics.liveRecordCount || 0) : "Unavailable"],
        ["Waiting to upload", queue.readyCount],
        ["Conflicts to resolve", queue.conflictCount]
      ];
      summary.innerHTML = cards.map(([label, value]) => `
        <div class="nn-cloud-card">
          <span class="nn-cloud-label">${escapeHtml(label)}</span>
          <strong class="nn-cloud-value">${escapeHtml(value)}</strong>
        </div>
      `).join("");
    }

  }

  function renderConflicts(conflicts, checkpoint = null) {
    if (!conflictSection || !conflictList) return;
    const hasConflicts = conflicts.length > 0;
    const hasCheckpoint = !!checkpoint?.checkpointId;
    conflictSection.hidden = !hasConflicts && !hasCheckpoint;
    if (conflictTitle) {
      conflictTitle.textContent = hasConflicts ? "Conflicts requiring a decision" : "Recovery checkpoint";
    }
    if (conflictDescription) {
      conflictDescription.textContent = hasConflicts
        ? "Both copies are preserved. Resolve genuine competing edits individually, or use a guarded whole-dataset recovery action."
        : "Your last whole-dataset replacement saved a one-step copy of the previous live cloud dataset. You can restore it once.";
    }
    if (openRecoveryButton) openRecoveryButton.hidden = !hasConflicts;
    if (checkpointPanel) checkpointPanel.hidden = !hasCheckpoint;
    if (undoReplacementButton) undoReplacementButton.hidden = !hasCheckpoint;
    if (checkpointDescription && hasCheckpoint) {
      checkpointDescription.textContent =
        "One-step cloud checkpoint · " + Number(checkpoint.recordCount || 0).toLocaleString() +
        " records · saved " + formatDateTime(checkpoint.createdAt) +
        ". The previous live cloud dataset can be restored once.";
    }
    if (recoveryAvailability) {
      if (!latestCloudMetrics) {
        recoveryAvailability.hidden = false;
        recoveryAvailability.textContent = "Cloud recovery availability could not be verified. Refresh the cloud view before choosing a whole-dataset action.";
      } else if (latestCloudMetrics.replacementEnabled !== true) {
        recoveryAvailability.hidden = false;
        recoveryAvailability.textContent =
          "Force Push and one-step rollback are not enabled on the cloud yet. Apply worker/migrations/0004_account_replacement_recovery.sql to the existing D1 database, then deploy the latest worker/src/index.js. Restore from cloud remains available.";
      } else if (latestCloudMetrics.replacementApiAvailable !== true) {
        recoveryAvailability.hidden = false;
        recoveryAvailability.textContent =
          "The Worker and D1 migration are ready, but Render has not yet confirmed the replacement API routes. Keep Force Push and Undo locked until the latest neuronet-backend main deployment is live. Restore from cloud remains available.";
      } else {
        recoveryAvailability.hidden = true;
        recoveryAvailability.textContent = "";
      }
    }
    if (!hasConflicts) {
      conflictList.innerHTML = "";
      if (recoveryDialog?.open) recoveryDialog.close();
      conflictPrompted = false;
      return;
    }
    const groups = new Map();
    for (const conflict of conflicts) {
      const collection = String(conflict.collection || "Other");
      if (!groups.has(collection)) groups.set(collection, []);
      groups.get(collection).push(conflict);
    }
    conflictList.innerHTML = [...groups.entries()].map(([collection, entries]) => {
      const rows = entries.map((conflict) => {
        const local = conflict.localOperation || {};
        const remote = conflict.remoteChange || {};
        const id = String(conflict.recordId || "");
        const deleted = remote.type === "delete";
        const idempotency = remote.type === "idempotency_mismatch";
        const reason = idempotency
          ? "The operation ID was already used for different content. Retrying creates a fresh operation."
          : deleted
            ? "Deleted in cloud. Keeping the local copy will recreate it; using the cloud state will delete this device copy."
            : remote.payload
              ? "Both devices changed this record. Choose which version should win."
              : "The cloud has no live copy available. Keeping local will recreate it.";
        const localCopy = local.type === "delete" ? "Deleted on this device" : local.payload ? JSON.stringify(local.payload, null, 2) : "No local payload available";
        const cloudCopy = deleted ? "Deleted in cloud" : remote.payload ? JSON.stringify(remote.payload, null, 2) : "No live cloud copy";
        const canUseRemote = deleted || !!remote.payload;
        return '<article class="nn-cloud-conflict"><strong>' + escapeHtml(id) + '</strong>' +
          '<p>' + escapeHtml(reason) + '</p>' +
          '<p class="nn-muted">Local base version: ' + Number(local.baseVersion || 0) + ' · Cloud version: ' + Number(remote.version ?? remote.currentVersion ?? 0) + '</p>' +
          '<details><summary>Inspect both copies</summary><div class="nn-cloud-metrics">' +
          '<div><span class="nn-cloud-label">Local copy</span><pre>' + escapeHtml(localCopy) + '</pre></div>' +
          '<div><span class="nn-cloud-label">Cloud copy</span><pre>' + escapeHtml(cloudCopy) + '</pre></div></div></details>' +
          '<div class="nn-cloud-conflict-actions"><button type="button" data-conflict-choice="local" data-collection="' + escapeHtml(collection) + '" data-record-id="' + escapeHtml(id) + '">' + (idempotency ? "Retry local" : "Keep local") + '</button>' +
          (canUseRemote ? '<button type="button" data-conflict-choice="remote" data-collection="' + escapeHtml(collection) + '" data-record-id="' + escapeHtml(id) + '">Use cloud</button>' : "") + '</div></article>';
      }).join("");
      return '<details class="nn-cloud-conflict-group" open><summary><strong>' + escapeHtml(collection) + '</strong> <span class="nn-cloud-count">' + entries.length + ' conflict(s)</span></summary><div class="nn-cloud-conflicts">' + rows + '</div></details>';
    }).join("");
    if (!conflictPrompted && recoveryDialog && typeof recoveryDialog.showModal === "function") {
      conflictPrompted = true;
      if (!recoveryDialog.open) recoveryDialog.showModal();
    }
  }
  function updateProgress(status) {
    if (!progress) return;
    const active = status && ["waking", "syncing", "snapshotting"].includes(status.status);
    progress.hidden = !active;
    if (!active) return;

    let label = "Synchronising with the cloud…";
    let completed = Number(status.completed);
    let total = Number(status.total);
    let showDeterminate = Number.isFinite(completed) && Number.isFinite(total) && total > 0;

    if (status.status === "waking") {
      const seconds = Math.max(0, Math.floor(Number(status.elapsedMs || 0) / 1000));
      label = seconds
        ? `Waking the cloud server… (${seconds}s)`
        : "Checking whether the cloud server is awake…";
      completed = 0;
      total = 0;
      showDeterminate = false;
    } else if (status.status === "snapshotting") {
      label = "Restoring cloud snapshot";
      completed = Number(status.received || 0);
      total = Number(status.expected || 0);
      showDeterminate = Number.isFinite(total) && total > 0;
    } else if (status.phase === "replacing") {
      label = "Replacing the cloud dataset safely";
    } else if (status.phase === "connecting") {
      label = "Connecting to your cloud account…";
      showDeterminate = false;
    } else if (status.phase === "downloading") {
      label = "Downloading cloud changes…";
    } else if (status.phase === "uploading") {
      label = "Uploading changes";
    } else if (status.phase === "finalising") {
      label = "Checking for final cloud updates…";
      showDeterminate = false;
    }

    if (progressLabel) progressLabel.textContent = label;
    if (progressCount) {
      progressCount.textContent = showDeterminate
        ? `${Math.min(completed, total)} / ${total}`
        : "";
    }
    if (progressFill) {
      progressFill.classList.toggle("indeterminate", !showDeterminate);
      progressFill.style.width = showDeterminate
        ? `${Math.max(0, Math.min(100, completed / total * 100))}%`
        : "32%";
    }

    const uploadingKeys = new Set((status.uploading || []).map((entry) =>
      String(entry.collection) + "\u001f" + String(entry.recordId)
    ));
    if (uploadingKeys.size && queueRows) {
      for (const row of queueRows.querySelectorAll("[data-queue-operation]")) {
        const key = String(row.dataset.collection) + "\u001f" + String(row.dataset.recordId);
        if (!uploadingKeys.has(key)) continue;
        const cell = row.querySelector("[data-queue-status]");
        if (cell) cell.innerHTML = '<span class="nn-cloud-badge" data-state="pending">Uploading…</span>';
      }
    }

    const current = status.current;
    if (current && queueRows) {
      for (const row of queueRows.querySelectorAll("[data-queue-operation]")) {
        if (row.dataset.collection !== String(current.collection) ||
            row.dataset.recordId !== String(current.recordId)) continue;
        const cell = row.querySelector("[data-queue-status]");
        if (!cell) break;
        cell.innerHTML = current.outcome === "conflict"
          ? '<span class="nn-cloud-badge" data-state="conflict">Conflict</span>'
          : '<span class="nn-cloud-badge" data-state="synced">Saved to cloud ✓</span>';
        break;
      }
    }
  }

  function renderNotice(queue, cloudResult) {
    const status = liveStatus || queue.lastSyncStatus;
    if (status?.status === "waking" || status?.status === "syncing" || status?.status === "snapshotting") {
      const label = status.status === "waking"
        ? `Waking the cloud server… (${Math.floor(Number(status.elapsedMs || 0) / 1000)}s)`
        : status.status === "snapshotting" ? "Restoring a cloud snapshot…" :
        status.phase === "replacing" ? `Replacing cloud dataset (${Number(status.completed || 0)} of ${Number(status.total || 0)} records staged)…` :
        status.phase === "uploading" ? `Uploading changes (${Number(status.completed || 0)} of ${Number(status.total || 0)})…` :
        status.phase === "downloading" ? "Downloading cloud changes…" :
        "Synchronising changes with the cloud…";
      setNotice(label, "syncing");
      return;
    }
    if (status?.status === "busy") {
      setNotice(status.message || "Another browser tab is already synchronising this account. Your changes remain safely queued.", "syncing");
      return;
    }
    if (status?.status === "error") {
      setNotice(`The last synchronisation failed: ${status.message || "Unknown error"}. Your local changes remain saved and queued; they have not been confirmed by the cloud.`, "error");
      return;
    }
    if (status?.status === "synced") {
      const snapshotNote = Number(status.snapshotRecords || 0) > 0 ? ` (including ${Number(status.snapshotRecords)} records restored from a snapshot)` : "";
      setNotice(`Last sync completed ${formatDateTime(status.at)}: ${Number(status.pulled || 0)} new cloud changes applied${snapshotNote}; ${Number(status.pushed || 0)} changes uploaded. ${Number(status.pending || 0)} waiting, ${Number(status.conflicts || 0)} conflicts. Cloud revision r${Number(status.cloudRevision || 0)}.`, "synced");
      return;
    }
    if (status?.status === "pending") {
      setNotice(`Last sync ${formatDateTime(status.at)} applied ${Number(status.pulled || 0)} new cloud changes and uploaded ${Number(status.pushed || 0)}. ${Number(status.pending || 0)} remain queued and ${Number(status.conflicts || 0)} need attention.`, "pending");
      return;
    }
    if (status?.status === "conflict" || queue.conflictCount > 0) {
      setNotice(`${queue.conflictCount} conflict(s) need a decision. NeuroNet has kept the competing copies rather than silently overwriting either one.`, "conflict");
      return;
    }
    if (queue.readyCount > 0) {
      setNotice(`${queue.readyCount} change(s) are waiting in this browser's outbox. They are not yet confirmed as stored in the cloud.`, "pending");
      return;
    }
    if (cloudResult?.metrics) {
      setNotice("This device has no queued changes, and the authenticated cloud inspection succeeded. The latest local changes have been acknowledged.", "synced");
      return;
    }
    if (cloudResult?.error) {
      setNotice(`The local queue is clear, but cloud inspection failed: ${cloudResult.error}`, "error");
      return;
    }
    setNotice("Local sync information loaded. Sign in to inspect and synchronise this account.", "idle");
  }

  function renderDiagnostics(cloudResult, queue) {
    if (!diagnostics) return;
    if (!window.CLOUD_SYNC_ENABLED) {
      diagnostics.innerHTML = '<p class="nn-muted">Cloud synchronisation is disabled in this build.</p>';
      return;
    }
    if (!window.currentUser) {
      diagnostics.innerHTML = '<p class="nn-muted">Sign in with Google to inspect this account&#39;s cloud state.</p>';
      return;
    }
    if (cloudResult?.error) {
      diagnostics.innerHTML = `<p>Authenticated cloud inspection failed.</p><p class="nn-muted">${escapeHtml(cloudResult.error)}</p><p class="nn-muted">Local queue information above is still read directly from IndexedDB. This error means cloud storage state has not been independently verified.</p>`;
      return;
    }
    const cloud = cloudResult?.metrics;
    if (!cloud) {
      diagnostics.innerHTML = '<p class="nn-muted">Cloud diagnostics have not been retrieved yet.</p>';
      return;
    }
    const metrics = [
      ["Live cloud records", cloud.liveRecordCount],
      ["Live payload", formatBytes(cloud.livePayloadBytes)],
      ["Retained changes", cloud.retainedChangeCount],
      ["Tombstones", cloud.tombstoneCount],
      ["Operation receipts", cloud.operationReceiptCount],
      ["Active snapshots", cloud.activeSnapshotCount],
      ["Baseline revision", cloud.baselineRevision],
      ["Current revision", cloud.revision],
      ["Last compaction", formatDateTime(cloud.lastCompactedAt)]
    ];
    diagnostics.innerHTML = `
      <p><strong>Signed in as:</strong> ${escapeHtml(window.currentUser?.email || "Unknown account")}</p>
      <p>Server-side metrics are account-scoped. Record contents are not returned by this inspection.</p>
      <div class="nn-cloud-metrics">${metrics.map(([label, value]) => `
        <div class="nn-cloud-metric"><span class="nn-cloud-label">${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>
      `).join("")}</div>
      <div class="nn-cloud-table-wrap" style="margin-top:12px;">
        <table><thead><tr><th>Collection</th><th>Live records</th><th>Payload</th></tr></thead>
          <tbody>${(cloud.collections || []).map((row) => `
            <tr><td>${escapeHtml(row.collection)}</td><td class="nn-mono">${Number(row.recordCount).toLocaleString()}</td><td class="nn-mono">${formatBytes(row.payloadBytes)}</td></tr>
          `).join("") || '<tr><td colspan="3" class="nn-muted">No live cloud records.</td></tr>'}</tbody>
        </table>
      </div>
    `;
  }

  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    if (refreshButton) refreshButton.disabled = true;
    try {
      const [queue, conflicts, cloudResult, localRecordCount] = await Promise.all([
        getSyncQueueView({ pendingLimit:200, recentLimit:40 }),
        getSyncConflicts(),
        window.CLOUD_SYNC_ENABLED && window.currentUser
          ? getCloudSyncMetrics().then((metrics) => ({metrics})).catch((error) => ({error:error?.message || "Unknown cloud inspection error"}))
          : Promise.resolve(null),
        getLocalSyncRecordCount()
      ]);
      latestCloudMetrics = cloudResult?.metrics || null;
      renderQueue(queue, localRecordCount, latestCloudMetrics);
      renderConflicts(conflicts, latestCloudMetrics?.replacementCheckpoint || null);
      renderNotice(queue, cloudResult);
      updateProgress(liveStatus || queue.lastSyncStatus);
      renderDiagnostics(cloudResult, queue);
      const busy = ["syncing", "snapshotting", "waking"].includes(liveStatus?.status);
      const restorePending = hasPendingCloudRestore();
      const accountReady = window.neuronetAccountReady === true && !restorePending;
      const cloudVerified = !!latestCloudMetrics;
      const replacementReady = latestCloudMetrics?.replacementEnabled === true &&
        latestCloudMetrics?.replacementApiAvailable === true;
      if (syncButton) syncButton.disabled = !window.currentUser || !window.CLOUD_SYNC_ENABLED || !accountReady || busy;
      if (forcePushButton) {
        forcePushButton.disabled = !window.currentUser || !window.CLOUD_SYNC_ENABLED || !accountReady || busy || !replacementReady;
      }
      if (restoreCloudButton) {
        // Restore is the one recovery action that must remain available while
        // a previous restore is pending; all other cloud mutations stay locked.
        restoreCloudButton.disabled = !window.currentUser || !window.CLOUD_SYNC_ENABLED || busy || !cloudVerified;
      }
      if (undoReplacementButton) {
        undoReplacementButton.disabled = !window.currentUser || !window.CLOUD_SYNC_ENABLED || !accountReady || busy ||
          !replacementReady || !latestCloudMetrics?.replacementCheckpoint?.checkpointId;
      }
      if (restorePending) {
        setNotice("A cloud restore is pending. Ordinary sync and cloud replacement are paused; retry Restore cloud to complete recovery.", "error");
      }
    } catch (error) {
      setNotice(`Unable to read the local sync queue: ${error?.message || "Unknown error"}`, "error");
      if (queueRows) queueRows.innerHTML = '<tr><td colspan="5" class="nn-muted">Unable to read the local outbox.</td></tr>';
    } finally {
      refreshing = false;
      if (refreshButton) refreshButton.disabled = false;
    }
  }

  syncButton?.addEventListener("click", async () => {
    if (!window.currentUser) {
      setNotice("Sign in with Google before synchronising.", "error");
      return;
    }
    syncButton.disabled = true;
    liveStatus = {status:"syncing", phase:"connecting", at:Date.now()};
    updateProgress(liveStatus);
    setNotice("Synchronising changes with the cloud…", "syncing");
    try {
      await syncNow(window.currentUser);
    } catch (error) {
      setNotice(`Synchronisation failed: ${error?.message || "Unknown error"}. Local changes remain queued.`, "error");
    } finally {
      syncButton.disabled = false;
      await refresh();
    }
  });

  function confirmWholeDatasetAction({ impact, finalWarning, phrase, finalLabel }) {
    // Close the choice dialog before opening the final confirmation. Keeping
    // two modal layers open was the source of the old stacked/uncentred popup.
    recoveryDialog?.close();
    if (!actionConfirmDialog || !actionConfirmInput || !actionConfirmButton ||
        typeof actionConfirmDialog.showModal !== "function") {
      setNotice("This browser cannot open the secure recovery confirmation. No data was changed.", "error");
      return Promise.resolve(false);
    }

    if (actionConfirmTitle) actionConfirmTitle.textContent = finalLabel || "Confirm recovery action";
    if (actionConfirmImpact) actionConfirmImpact.textContent = impact;
    if (actionConfirmWarning) actionConfirmWarning.textContent = finalWarning;
    if (actionConfirmPhrase) actionConfirmPhrase.textContent = phrase;
    actionConfirmInput.value = "";
    actionConfirmButton.textContent = finalLabel || "Confirm";
    actionConfirmButton.disabled = true;

    return new Promise((resolve) => {
      let settled = false;
      const detach = () => {
        actionConfirmInput.removeEventListener("input", onInput);
        actionConfirmButton.removeEventListener("click", onConfirm);
        actionConfirmCancel?.removeEventListener("click", onCancel);
        actionConfirmDialog.removeEventListener("cancel", onDialogCancel);
        actionConfirmDialog.removeEventListener("click", onBackdropClick);
      };
      const finish = (confirmed) => {
        if (settled) return;
        settled = true;
        detach();
        if (actionConfirmDialog.open) actionConfirmDialog.close();
        resolve(confirmed);
      };
      const onInput = () => {
        actionConfirmButton.disabled = actionConfirmInput.value.trim() !== phrase;
      };
      const onConfirm = () => {
        if (actionConfirmInput.value.trim() === phrase) finish(true);
      };
      const onCancel = () => finish(false);
      const onDialogCancel = (event) => {
        event.preventDefault();
        finish(false);
      };
      const onBackdropClick = (event) => {
        if (event.target === actionConfirmDialog) finish(false);
      };

      actionConfirmInput.addEventListener("input", onInput);
      actionConfirmButton.addEventListener("click", onConfirm);
      actionConfirmCancel?.addEventListener("click", onCancel);
      actionConfirmDialog.addEventListener("cancel", onDialogCancel);
      actionConfirmDialog.addEventListener("click", onBackdropClick);

      try {
        actionConfirmDialog.showModal();
        actionConfirmInput.focus();
      } catch (error) {
        detach();
        setNotice("Could not open the recovery confirmation: " + (error?.message || "unknown error"), "error");
        resolve(false);
      }
    });
  }

  async function runRecoveryAction(button, action, successMessage) {
    if (!button || !window.currentUser) return;
    for (const control of [forcePushButton, restoreCloudButton, undoReplacementButton, syncButton, refreshButton]) {
      if (control) control.disabled = true;
    }
    recoveryDialog?.close();
    setNotice("Starting guarded cloud recovery…", "syncing");
    liveStatus = { status: "syncing", phase: "replacing", at: Date.now() };
    updateProgress(liveStatus);
    let finalMessage = successMessage;
    let finalState = "synced";
    let succeeded = false;
    try {
      await action();
      succeeded = true;
    } catch (error) {
      finalMessage = error?.message || "Cloud recovery failed. Your local data remains on this device.";
      finalState = "error";
    } finally {
      liveStatus = null;
      await refresh();
      // Refresh rebuilds the ordinary sync notice. Keep the recovery result
      // visible afterwards so a failed replacement is never hidden by stale
      // conflict/pending status.
      setNotice(finalMessage, finalState);
    }
    return succeeded;
  }

  forcePushButton?.addEventListener("click", async () => {
    const confirmed = await confirmWholeDatasetAction({
      impact:
        "This will replace the cloud's LIVE NeuroNet study dataset with the records on this device. " +
        "Cloud-only records will no longer be live. A one-step copy of the previous cloud dataset is saved first. " +
        "Your Google account, account identity, revision counter, sync history and operation receipts are retained.",
      finalWarning:
        "FINAL WARNING: the cloud will become a copy of this device, including an empty database if this device has no synced records. " +
        "The previous live cloud dataset can be restored once from its checkpoint.",
      phrase: "REPLACE CLOUD",
      finalLabel: "Confirm Force Push"
    });
    if (!confirmed) return;
    await runRecoveryAction(
      forcePushButton,
      () => forcePushLocalToCloud(window.currentUser),
      "Cloud now matches the dataset captured from this device. The previous cloud dataset is available for one-step rollback."
    );
  });

  restoreCloudButton?.addEventListener("click", async () => {
    const confirmed = await confirmWholeDatasetAction({
      impact:
        "This will replace the cloud-synced study data on THIS DEVICE with the current cloud snapshot. " +
        "Unsynced device edits and existing conflict decisions will be discarded. Device-only journals and preferences are not part of cloud sync and will remain untouched.",
      finalWarning:
        "FINAL WARNING: the cloud copy wins for all nine cloud-synchronised collections on this device. " +
        "The cloud itself is not changed by this action.",
      phrase: "RESTORE CLOUD",
      finalLabel: "Confirm Cloud Restore"
    });
    if (!confirmed) return;
    const restored = await runRecoveryAction(
      restoreCloudButton,
      () => restoreCloudToDevice(window.currentUser),
      "This device has been restored from the cloud snapshot. The cloud dataset was not changed."
    );
    if (restored) window.location.reload();
  });

  undoReplacementButton?.addEventListener("click", async () => {
    const checkpoint = latestCloudMetrics?.replacementCheckpoint;
    if (!checkpoint?.checkpointId) {
      setNotice("No one-step cloud recovery checkpoint is currently available.", "error");
      await refresh();
      return;
    }
    const confirmed = await confirmWholeDatasetAction({
      impact:
        "This will restore the previous live cloud dataset saved before the last Force Push. " +
        "The current live cloud dataset will be replaced by that checkpoint. The restoration is recorded as new sync changes.",
      finalWarning:
        "FINAL WARNING: this consumes the one-step checkpoint after restoration. " +
        "The account and its full revision/change history remain intact.",
      phrase: "UNDO REPLACEMENT",
      finalLabel: "Confirm Undo"
    });
    if (!confirmed) return;
    await runRecoveryAction(
      undoReplacementButton,
      () => undoLastCloudReplacement(checkpoint.checkpointId, window.currentUser),
      "The previous cloud dataset has been restored. Run Sync on other devices to bring them back to that state."
    );
  });

  const openRecovery = () => {
    if (recoveryDialog && !recoveryDialog.open) recoveryDialog.showModal();
  };
  openRecoveryButton?.addEventListener("click", openRecovery);
  recoveryDismissButton?.addEventListener("click", () => recoveryDialog?.close());
  recoveryDialog?.addEventListener("click", (event) => {
    if (event.target === recoveryDialog) recoveryDialog.close();
  });
  reviewConflictsButton?.addEventListener("click", () => {
    recoveryDialog?.close();
    conflictSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  conflictList?.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-conflict-choice]");
    if (!button) return;
    const { collection, recordId, conflictChoice } = {
      collection:button.dataset.collection,
      recordId:button.dataset.recordId,
      conflictChoice:button.dataset.conflictChoice
    };
    const decision = conflictChoice === "local" ? "keep this device's copy" : "replace it with the cloud copy";
    if (!window.confirm(`Are you sure you want to ${decision} for ${collection} / ${recordId}?`)) return;
    button.disabled = true;
    try {
      await resolveSyncConflict(collection, recordId, conflictChoice);
      await refresh();
    } catch (error) {
      button.disabled = false;
      setNotice(`Unable to resolve conflict: ${error?.message || "Unknown error"}`, "error");
    }
  });

  const onSyncStatus = (event) => {
    liveStatus = event.detail || null;
    if (liveStatus?.status === "waking" || liveStatus?.status === "syncing" || liveStatus?.status === "snapshotting") {
      updateProgress(liveStatus);
      if (liveStatus.status === "waking") {
        setNotice(`Render is waking up the cloud service… (${Math.floor(Number(liveStatus.elapsedMs || 0) / 1000)}s). Your local changes are safe.`, "syncing");
      } else if (liveStatus.phase === "uploading") {
        setNotice(`Uploading changes (${Number(liveStatus.completed || 0)} of ${Number(liveStatus.total || 0)})…`, "syncing");
      } else if (liveStatus.status === "snapshotting") {
        setNotice(`Restoring cloud snapshot (${Number(liveStatus.received || 0)} of ${Number(liveStatus.expected || 0)} records)…`, "syncing");
      } else if (liveStatus.phase === "replacing") {
        setNotice(`Staging whole-dataset replacement (${Number(liveStatus.completed || 0)} of ${Number(liveStatus.total || 0)} records)…`, "syncing");
      } else if (liveStatus.phase === "downloading") {
        setNotice("Downloading cloud changes…", "syncing");
      } else if (liveStatus.phase === "replacing") {
        setNotice(`Staging whole-dataset replacement (${Number(liveStatus.completed || 0)} of ${Number(liveStatus.total || 0)} records)…`, "syncing");
      } else {
        setNotice("Synchronising changes with the cloud…", "syncing");
      }
      if (syncButton) syncButton.disabled = true;
    } else {
      updateProgress(null);
      if (syncButton) syncButton.disabled = false;
      void refresh();
    }
  };
  const onDatabaseChange = () => { void refresh(); };
  const onOnline = () => { liveStatus = null; void refresh(); };

  window.addEventListener("neuronet-sync-status", onSyncStatus);
  document.addEventListener("db-change", onDatabaseChange);
  window.addEventListener("online", onOnline);
  refreshButton?.addEventListener("click", refresh);
  // A background sync may have started before this tool was opened. Re-read
  // after subscribing to avoid missing the event between the first read and
  // listener registration.
  liveStatus = getCurrentSyncStatus() || liveStatus;
  updateProgress(liveStatus);
  await refresh();

  window.__neuronetObservatoryCleanup = () => {
    window.removeEventListener("neuronet-sync-status", onSyncStatus);
    document.removeEventListener("db-change", onDatabaseChange);
    window.removeEventListener("online", onOnline);
  };
}
