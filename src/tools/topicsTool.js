import { compareSubjectRecords, subjectOptionLabel } from "../subjectModel.js";
import {
  countNeverRevised,
  filterTopics,
  formatLatestRevisionLabel,
  groupTopicsBySubject,
  latestRevision,
  normalizeLocalDateKey,
  normalizeTopicTitle,
  recordTopicRevision,
  revisionCount,
  revisionSourceLabel,
  toDateKey
} from "./topicsModel.js";

// Local-first topic list. A topic is a canonical record tied to a Subject (or
// unassigned); revisions are manual, student-reported events recorded through
// addTopic only. This tool never touches tasks, activity, or any other store,
// and recording a revision never implies mastery or recall.
export async function initTopicsTool(deps, context = {}) {
  const { getAllTopics, addTopic, getSubjects, escapeHtml } = deps;
  const $ = (id) => document.getElementById(id);

  const el = {
    meta: $("topicsMeta"),
    quickAdd: $("topicsQuickAdd"),
    quickTitle: $("topicsQuickTitle"),
    quickSubject: $("topicsQuickSubject"),
    status: $("topicsStatus"),
    list: $("topicsList")
  };
  if (!el.list) return;

  const esc = (value) => (typeof escapeHtml === "function"
    ? escapeHtml(value)
    : String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"));

  const state = {
    topics: [],
    subjects: [],
    recordingId: null
  };
  let statusTimer = null;

  function setStatus(message, isError = false) {
    if (!el.status) return;
    el.status.textContent = message;
    el.status.classList.toggle("error", isError);
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      if (!el.status?.isConnected) return;
      el.status.textContent = "";
      el.status.classList.remove("error");
    }, 2600);
  }

  function subjectOptions(selectedKey = "") {
    const options = [`<option value=""${selectedKey ? "" : " selected"}>No subject</option>`];
    for (const record of state.subjects) {
      const key = String(record.key || "");
      options.push(
        `<option value="${esc(key)}"${key === selectedKey ? " selected" : ""}>${esc(subjectOptionLabel(record))}</option>`
      );
    }
    return options.join("");
  }

  function preferredSubjectKey() {
    const wantedId = String(context.subjectId || "");
    if (wantedId) {
      const byId = state.subjects.find((record) => String(record.id || "") === wantedId);
      if (byId) return String(byId.key || "");
    }
    const wantedKey = String(context.subject || "");
    if (wantedKey && state.subjects.some((record) => String(record.key || "") === wantedKey)) return wantedKey;
    return "";
  }

  function replaceTopic(updated) {
    const index = state.topics.findIndex((topic) => topic.id === updated.id);
    if (index === -1) state.topics.push(updated);
    else state.topics[index] = updated;
  }

  function revisionMetaLine(topic, todayKey) {
    const latest = latestRevision(topic);
    if (!latest) return "Never revised";
    const count = revisionCount(topic);
    return [
      formatLatestRevisionLabel(topic, todayKey),
      revisionSourceLabel(latest.source),
      `${count} revision${count === 1 ? "" : "s"}`
    ].join(" · ");
  }

  function revisionFormMarkup(topic, todayKey) {
    return `<form class="topic-revision-form" data-revision-form="${esc(topic.id)}" autocomplete="off">
      <label class="topic-revision-field">
        <span class="topics-field-label">Revision date</span>
        <input class="topics-field" name="dateKey" type="date" value="${esc(todayKey)}" max="${esc(todayKey)}" aria-label="Revision date for ${esc(topic.title)}">
      </label>
      <label class="topic-revision-field">
        <span class="topics-field-label">Source</span>
        <select class="topics-field" name="source" aria-label="Revision source for ${esc(topic.title)}">
          <option value="self" selected>Self study</option>
          <option value="external">External revision</option>
        </select>
      </label>
      <div class="topic-revision-actions">
        <button type="submit" class="topics-add-btn topics-record-btn">Save</button>
        <button type="button" class="topics-ghost-btn topics-record-btn" data-action="cancel-revision">Cancel</button>
      </div>
    </form>`;
  }

  function renderTopicRow(topic, todayKey) {
    const recording = state.recordingId === topic.id;
    return `<article class="topic-row" data-topic-id="${esc(topic.id)}">
      <div class="topic-body">
        <span class="topic-title-static">${esc(topic.title)}</span>
        <div class="topic-meta">${esc(revisionMetaLine(topic, todayKey))}</div>
        ${recording ? revisionFormMarkup(topic, todayKey) : ""}
      </div>
      ${recording ? "" : `<div class="topic-row-actions">
        <button type="button" class="topics-ghost-btn topics-record-btn" data-action="record-revision" aria-label="Record revision for ${esc(topic.title)}">Record revision</button>
      </div>`}
    </article>`;
  }

  function render() {
    if (!el.list) return;
    const todayKey = toDateKey();
    const visible = filterTopics(state.topics);
    const groups = groupTopicsBySubject(visible, state.subjects);

    if (el.meta) {
      const total = visible.length;
      const never = countNeverRevised(state.topics);
      el.meta.textContent = total
        ? `${total} topic${total === 1 ? "" : "s"} · ${never} never revised`
        : "No topics yet";
    }

    el.list.innerHTML = groups.length
      ? groups.map((group) => `<section class="topics-group">
          <h2 class="topics-group-title">${esc(group.label)}<span class="topics-group-count">${group.topics.length}</span></h2>
          <div class="topics-group-list">${group.topics.map((topic) => renderTopicRow(topic, todayKey)).join("")}</div>
        </section>`).join("")
      : `<div class="topics-empty">
          <i class="fa-solid fa-layer-group" aria-hidden="true"></i>
          <p>No topics yet.</p>
          <span>Add one above — you can leave the subject blank and record revisions as you go.</span>
        </div>`;

    if (state.recordingId) {
      const input = el.list.querySelector(`[data-topic-id="${CSS.escape(state.recordingId)}"] input[name="dateKey"]`);
      input?.focus();
    }
  }

  async function addFromQuickForm(event) {
    event.preventDefault();
    const title = normalizeTopicTitle(el.quickTitle?.value || "");
    if (!title) {
      setStatus("Give the topic a name first.", true);
      el.quickTitle?.focus();
      return;
    }
    const subject = String(el.quickSubject?.value || "");
    const record = state.subjects.find((item) => String(item.key || "") === subject);
    try {
      const topic = await addTopic({ title, subject, subjectId: record?.id || "" });
      replaceTopic(topic);
      // Keep the selected subject so adding another topic stays quick.
      if (el.quickTitle) el.quickTitle.value = "";
      render();
      setStatus("Topic added.");
      el.quickTitle?.focus();
    } catch {
      setStatus("Could not add the topic.", true);
    }
  }

  function cancelRecording({ refocus = true } = {}) {
    const cancelledId = state.recordingId;
    state.recordingId = null;
    render();
    if (refocus && cancelledId) {
      el.list?.querySelector(`[data-topic-id="${CSS.escape(cancelledId)}"] [data-action="record-revision"]`)?.focus();
    }
  }

  async function saveRevision(form) {
    const topicId = form.dataset.revisionForm;
    const topic = state.topics.find((item) => item.id === topicId);
    if (!topic) {
      state.recordingId = null;
      render();
      return;
    }
    const todayKey = toDateKey();
    const dateKey = normalizeLocalDateKey(form.elements.dateKey?.value || "");
    if (!dateKey) {
      setStatus("Choose a valid revision date.", true);
      form.elements.dateKey?.focus();
      return;
    }
    if (dateKey > todayKey) {
      setStatus("Revision date cannot be in the future.", true);
      form.elements.dateKey?.focus();
      return;
    }
    const source = String(form.elements.source?.value || "self");
    try {
      const updated = await addTopic(recordTopicRevision(topic, { dateKey, source }, { now: Date.now(), todayKey }));
      replaceTopic(updated);
      state.recordingId = null;
      render();
      setStatus("Revision recorded.");
    } catch {
      setStatus("Could not record the revision.", true);
    }
  }

  el.quickAdd?.addEventListener("submit", (event) => {
    addFromQuickForm(event).catch(() => {});
  });

  el.list.addEventListener("click", (event) => {
    const recordBtn = event.target.closest('[data-action="record-revision"]');
    if (recordBtn) {
      const row = recordBtn.closest("[data-topic-id]");
      // Switching rows simply replaces recordingId, cancelling any open form.
      state.recordingId = row?.dataset.topicId || null;
      render();
      return;
    }
    const cancelBtn = event.target.closest('[data-action="cancel-revision"]');
    if (cancelBtn) cancelRecording();
  });

  el.list.addEventListener("submit", (event) => {
    const form = event.target.closest("[data-revision-form]");
    if (!form) return;
    event.preventDefault();
    saveRevision(form).catch(() => {});
  });

  el.list.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!event.target.closest?.("[data-revision-form]")) return;
    event.preventDefault();
    cancelRecording();
  });

  const [subjects, topics] = await Promise.all([
    (async () => { try { return [...await getSubjects()].sort(compareSubjectRecords); } catch { return []; } })(),
    (async () => { try { return await getAllTopics(); } catch { return []; } })()
  ]);
  state.subjects = subjects;
  state.topics = topics;
  if (el.quickSubject) el.quickSubject.innerHTML = subjectOptions(preferredSubjectKey());
  render();
}
