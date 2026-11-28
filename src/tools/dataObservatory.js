import { getSyncQueueView, getSyncConflicts, resolveSyncConflict } from "../db.js";
import { getCloudSyncMetrics, syncNow } from "../sync.js";

const CLOUD_COLLECTIONS = new Set([
  "nodes", "quotes", "cues", "cards", "heaps",
  "decks", "subjects", "tasks", "commitments"
]);

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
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
  const summary = root.querySelector("#obsSummary");
  const queueRows = root.querySelector("#obsQueueRows");
  const queueCount = root.querySelector("#obsQueueCount");
  const queueMore = root.querySelector("#obsQueueMore");
  const syncedRows = root.querySelector("#obsSyncedRows");
  const syncedCount = root.querySelector("#obsSyncedCount");
  const diagnostics = root.querySelector("#obsCloudDiagnostics");
  const conflictSection = root.querySelector("#obsConflictSection");
  const conflictList = root.querySelector("#obsConflictList");
  const refreshButton = root.querySelector("#obsRefresh");
  const syncButton = root.querySelector("#obsSyncNow");
  const controller = new AbortController();
  let refreshing = false;
  let liveStatus = null;
  let lastQueue = null;

  function setNotice(message, state = "idle") {
    if (!notice) return;
    notice.textContent = message;
    notice.dataset.state = state;
  }

  function renderQueue(queue) {
    const pending = queue.pending || [];
    if (queueRows) {
      queueRows.innerHTML = pending.length ? pending.map((entry) => {
        const status = entry.status === "conflict" ? "Conflict" : "Waiting";
        const state = entry.status === "conflict" ? "conflict" : "pending";
        const fullId = String(entry.recordId || "");
        const shownId = fullId.length > 30 ? fullId.slice(0, 27) + "…" : fullId;
        return `
          <tr>
            <td>${escapeHtml(operationLabel(entry.type))}</td>
            <td>${escapeHtml(entry.collection)}</td>
            <td><span class="nn-cloud-id nn-mono" title="${escapeHtml(fullId)}">${escapeHtml(shownId)}</span></td>
            <td class="nn-mono">${escapeHtml(formatDateTime(entry.queuedAt))}</td>
            <td><span class="nn-cloud-badge" data-state="${state}">${status}</span></td>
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
      const revision = liveStatus?.cloudRevision ?? queue.lastSyncStatus?.cloudRevision ?? "—";
      const cards = [
        ["Waiting to sync", queue.readyCount],
        ["Acknowledged records", queue.acknowledgedCount],
        ["Conflicts", queue.conflictCount],
        ["Cloud revision", revision]
      ];
      summary.innerHTML = cards.map(([label, value]) => `
        <div class="nn-cloud-card">
          <span class="nn-cloud-label">${escapeHtml(label)}</span>
          <strong class="nn-cloud-value">${escapeHtml(value)}</strong>
        </div>
      `).join("");
    }

    if (conflictSection && conflictList) {
      conflictSection.hidden = (queue.conflicts || []).length === 0;
      conflictList.innerHTML = (queue.conflicts || []).map((conflict) => {
        const id = String(conflict.recordId || "");
        return `
          <article class="nn-cloud-conflict">
            <strong>${escapeHtml(conflict.collection)} / ${escapeHtml(id)}</strong>
            <p>Different local and cloud versions need your decision.</p>
            <details><summary>Inspect both copies</summary><div data-conflict-detail data-collection="${escapeHtml(conflict.collection)}" data-record-id="${escapeHtml(id)}"></div></details>
            <div class="nn-cloud-conflict-actions">
              <button type="button" data-conflict-choice="local" data-collection="${escapeHtml(conflict.collection)}" data-record-id="${escapeHtml(id)}">Keep this device's copy</button>
              <button type="button" data-conflict-choice="remote" data-collection="${escapeHtml(conflict.collection)}" data-record-id="${escapeHtml(id)}">Use cloud copy</button>
            </div>
          </article>
        `;
      }).join("");
    }
  }

  function renderNotice(queue, cloudResult) {
    const status = liveStatus || queue.lastSyncStatus;
    if (status?.status === "syncing" || status?.status === "snapshotting") {
      setNotice(status.status === "snapshotting" ? "Restoring a cloud snapshot…" : "Synchronising changes with the cloud…", "syncing");
      return;
    }
    if (status?.status === "error") {
      setNotice(`The last synchronisation failed: ${status.message || "Unknown error"}. Your local changes remain saved and queued; they have not been confirmed by the cloud.`, "error");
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
      diagnostics.innerHTML = '<p class="nn-muted">Sign in with Google to inspect this account's cloud state.</p>';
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
      const [queue, cloudResult] = await Promise.all([
        getSyncQueueView({ pendingLimit:100, recentLimit:40 }),
        window.CLOUD_SYNC_ENABLED && window.currentUser
          ? getCloudSyncMetrics().then((metrics) => ({metrics})).catch((error) => ({error:error?.message || "Unknown cloud inspection error"}))
          : Promise.resolve(null)
      ]);
      lastQueue = queue;
      renderQueue(queue);
      renderNotice(queue, cloudResult);
      renderDiagnostics(cloudResult, queue);
      if (syncButton) syncButton.disabled = !window.currentUser || !window.CLOUD_SYNC_ENABLED || liveStatus?.status === "syncing" || liveStatus?.status === "snapshotting";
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
    liveStatus = {status:"syncing", at:Date.now()};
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
    if (liveStatus?.status === "syncing" || liveStatus?.status === "snapshotting") {
      setNotice(liveStatus.status === "snapshotting" ? "Restoring a cloud snapshot…" : "Synchronising changes with the cloud…", "syncing");
      if (syncButton) syncButton.disabled = true;
    } else {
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
  await refresh();

  window.__neuronetObservatoryCleanup = () => {
    controller.abort();
    window.removeEventListener("neuronet-sync-status", onSyncStatus);
    document.removeEventListener("db-change", onDatabaseChange);
    window.removeEventListener("online", onOnline);
  };
}
