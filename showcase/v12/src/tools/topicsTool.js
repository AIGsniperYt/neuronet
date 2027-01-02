import { compareSubjectRecords, subjectOptionLabel } from "../subjectModel.js";
import {
  countNeverRevised,
  formatRevisionDateLabel,
  getTopicsView,
  latestRevision,
  normalizeLocalDateKey,
  normalizeTopicTitle,
  recordTopicRevision,
  removeTopicMaintenanceActivity,
  revisionCount,
  summarizeTopicEvidence,
  toDateKey,
  topicRevisionHistory,
  topicSubjectLabel,
  resolveTopicSubjectRecord
} from "./topicsModel.js";

// Local-first topic list. A topic is a canonical record tied to a Subject (or
// unassigned). Its history holds manual revisions plus auto-logged maintenance
// entries written from linked tasks/exams. This tool itself only writes topic
// records; neither manual nor auto entries imply mastery or recall.
export async function initTopicsTool(deps, context = {}) {
  const { getAllTopics, addTopic, getSubjects, deleteTopic, dialog, escapeHtml } = deps;
  const $ = (id) => document.getElementById(id);

  const el = {
    meta: $("topicsMeta"),
    quickAdd: $("topicsQuickAdd"),
    quickTitle: $("topicsQuickTitle"),
    quickSubject: $("topicsQuickSubject"),
    status: $("topicsStatus"),
    list: $("topicsList"),
    view: $("topicsView"),
    subjectFilter: $("topicsSubjectFilter")
  };
  if (!el.list) return;

  const esc = (value) => (typeof escapeHtml === "function"
    ? escapeHtml(value)
    : String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"));

  const state = {
    topics: [],
    subjects: [],
    activeForm: null, // { kind: 'revision'|'edit', id }
    view: "all",
    subjectSelection: "all"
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

  function subjectFilterOptions(selected = "all") {
    const options = [`<option value="all"${selected === "all" ? " selected" : ""}>All subjects</option>`];
    for (const record of state.subjects) {
      const value = `subject:${String(record.id || "")}`;
      options.push(`<option value="${esc(value)}"${value === selected ? " selected" : ""}>${esc(subjectOptionLabel(record))}</option>`);
    }
    options.push(`<option value="unassigned"${selected === "unassigned" ? " selected" : ""}>No subject</option>`);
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

  function removeTopic(id) {
    state.topics = state.topics.filter((topic) => topic.id !== id);
  }

  function revisionMetaLine(topic, todayKey) {
    const latest = latestRevision(topic);
    if (!latest) return "Never recorded";
    const count = revisionCount(topic);
    return [
      `Last activity ${formatRevisionDateLabel(latest.dateKey, todayKey)}`,
      `${count} entr${count === 1 ? "y" : "ies"}`
    ].join(" · ");
  }

  function revisionOriginLabel(revision) {
    const origin = revision?.origin;
    if (!origin || typeof origin !== "object") return "Manual";
    if (origin.kind === "task") return "Auto · Task";
    if (origin.kind === "exam") return "Auto · Exam";
    if (origin.kind === "memory") return "Auto · Memory";
    return "Manual";
  }

  function revisionOutcomeLabel(revision) {
    const origin = revision?.origin;
    if (!origin || typeof origin !== "object") return "";
    const ev = origin.evidence || {};
    if (origin.kind === "exam") {
      // Custom-test session evidence (Slice 2)
      if (ev.sessionId && (ev.sessionType === "test" || ev.sessionType === "practice" || Number(ev.attempts) > 0)) {
        const attempts = Math.max(0, Number(ev.attempts) || 0);
        const marked = Math.max(0, Number(ev.marked) || 0);
        const unmarked = Math.max(0, Number(ev.unmarked) || 0);
        if (marked === 0) return `${attempts} unmarked`;
        const parts = [`${attempts} attempt${attempts === 1 ? "" : "s"}`];
        const hasMarks = Number.isFinite(Number(ev.awardedMarks)) && Number.isFinite(Number(ev.availableMarks)) && Number(ev.availableMarks) > 0;
        parts.push(hasMarks ? `${marked} marked (${Number(ev.awardedMarks)}/${Number(ev.availableMarks)})` : `${marked} marked`);
        if (unmarked > 0) parts.push(`${unmarked} unmarked`);
        return parts.join(" · ");
      }
      // Standalone attempt evidence (Slice 1)
      if (ev.marked === true && Number.isFinite(Number(ev.awardedMarks)) && Number.isFinite(Number(ev.availableMarks)) && Number(ev.availableMarks) > 0) {
        return `${Number(ev.awardedMarks)}/${Number(ev.availableMarks)} marks`;
      }
      return "Unmarked";
    }
    if (origin.kind === "memory") {
      const cards = Math.max(0, Number(ev.cards) || 0);
      const grades = ev.grades && typeof ev.grades === "object" ? ev.grades : {};
      const bits = [];
      const easy = Math.max(0, Number(grades.easy) || 0);
      const kinda = Math.max(0, Number(grades.kinda) || 0);
      const didntKnow = Math.max(0, Number(grades.didnt_know) || 0);
      if (easy > 0) bits.push(`${easy} easy`);
      if (kinda > 0) bits.push(`${kinda} kinda`);
      if (didntKnow > 0) bits.push(`${didntKnow} didn't know`);
      const base = `${cards} card${cards === 1 ? "" : "s"}`;
      return bits.length ? `${base} · ${bits.join(", ")}` : base;
    }
    return "";
  }

  function pluralize(count, singular, plural = `${singular}s`) {
    return `${count} ${count === 1 ? singular : plural}`;
  }

  function evidenceSummaryMarkup(topic) {
    const summary = summarizeTopicEvidence(topic);
    const loggedParts = [];
    if (summary.manual > 0) loggedParts.push(pluralize(summary.manual, "manual entry", "manual entries"));
    if (summary.task > 0) loggedParts.push(pluralize(summary.task, "task"));
    if (summary.exam > 0) loggedParts.push(pluralize(summary.exam, "exam entry", "exam entries"));
    if (summary.memory > 0) {
      const sessionLabel = pluralize(summary.memory, "Memory session", "Memory sessions");
      loggedParts.push(summary.memoryCards > 0 ? `${sessionLabel} (${pluralize(summary.memoryCards, "card")})` : sessionLabel);
    }

    const kindLabel = (kind) => ({ task: "Task", exam: "Exam", memory: "Memory" }[kind] || kind);
    const missingParts = (summary.missing || []).map(kindLabel);

    const loggedLine = summary.total === 0
      ? "No activity logged here yet."
      : `Logged here: ${loggedParts.join(" · ")}.`;
    const missingLine = summary.total > 0 && missingParts.length > 0
      ? `Not logged here yet: ${missingParts.join(", ")}.`
      : "";

    return `<div class="topic-evidence-summary" aria-label="Logged activity summary">
      <p class="topic-evidence-line">${esc(loggedLine)}</p>
      ${missingLine ? `<p class="topic-evidence-line topic-evidence-missing">${esc(missingLine)}</p>` : ""}
    </div>`;
  }

  function revisionHistoryMarkup(topic) {
    const history = topicRevisionHistory(topic);
    if (!history.length) {
      return `<p class="topic-history-empty">No entries recorded yet.</p>`;
    }
    return `<ul class="topic-history-list">
      ${history.map((revision) => {
        const origin = revision?.origin;
        const isAuto = !!(origin && origin.activityId);
        const source = isAuto ? esc(String(origin.label || "")) : "";
        const outcome = esc(revisionOutcomeLabel(revision));
        return `<li class="topic-history-item${isAuto ? " is-auto" : ""}">
          <span class="topic-history-date">${esc(revision.dateKey)}</span>
          <span class="topic-history-kind">${esc(revisionOriginLabel(revision))}</span>
          ${source ? `<span class="topic-history-source" title="${source}">${source}</span>` : ""}
          ${outcome ? `<span class="topic-history-outcome">${outcome}</span>` : ""}
          ${isAuto ? `<button type="button" class="topics-ghost-btn topics-record-btn topic-history-undo" data-action="undo-auto-revision" data-activity-id="${esc(String(origin.activityId))}">Undo</button>` : ""}
        </li>`;
      }).join("")}
    </ul>`;
  }

  function revisionFormMarkup(topic, todayKey) {
    return `<form class="topic-revision-form" data-revision-form="${esc(topic.id)}" autocomplete="off">
      <label class="topic-revision-field">
        <span class="topics-field-label">Revision date</span>
        <input class="topics-field" name="dateKey" type="date" value="${esc(todayKey)}" max="${esc(todayKey)}" aria-label="Revision date for ${esc(topic.title)}">
      </label>
      <div class="topic-revision-actions">
        <button type="submit" class="topics-add-btn topics-record-btn">Save</button>
        <button type="button" class="topics-ghost-btn topics-record-btn" data-action="cancel-revision">Cancel</button>
      </div>
    </form>`;
  }

  function editFormMarkup(topic) {
    const resolvedSubject = resolveTopicSubjectRecord(topic, state.subjects);
    const subjectKey = resolvedSubject ? String(resolvedSubject.key || "") : String(topic.subject || "");
    return `<form class="topic-edit-form" data-edit-form="${esc(topic.id)}" autocomplete="off">
      <label class="topic-revision-field topic-edit-title">
        <span class="topics-field-label">Topic title</span>
        <input class="topics-field" name="title" type="text" maxlength="200" value="${esc(topic.title)}" aria-label="Title for ${esc(topic.title)}">
      </label>
      <label class="topic-revision-field">
        <span class="topics-field-label">Subject</span>
        <select class="topics-field" name="subject" aria-label="Subject for ${esc(topic.title)}">
          ${subjectOptions(subjectKey)}
        </select>
      </label>
      <div class="topic-revision-actions">
        <button type="submit" class="topics-add-btn topics-record-btn">Save</button>
        <button type="button" class="topics-ghost-btn topics-record-btn" data-action="cancel-edit">Cancel</button>
      </div>
      <div class="topic-edit-secondary">
        <div class="topic-edit-secondary-left">
          <button type="button" class="topics-ghost-btn topics-record-btn topics-danger-btn" data-action="delete-topic">Delete</button>
        </div>
      </div>
      <div class="topic-history">
        <div class="topic-history-head">
          <span class="topics-field-label">History</span>
          <span class="topic-history-note">Manual and auto-logged activity are recorded here. The summary counts only entries recorded in this Topic. It does not measure mastery or prove recall.</span>
        </div>
        ${evidenceSummaryMarkup(topic)}
        ${revisionHistoryMarkup(topic)}
      </div>
    </form>`;
  }

  function renderTopicRow(topic, todayKey, { showSubjectLabel = false } = {}) {
    const active = state.activeForm?.id === topic.id ? state.activeForm.kind : null;
    const subjectLabel = topicSubjectLabel(topic, state.subjects);
    const metaParts = [];
    if (showSubjectLabel) metaParts.push(subjectLabel);
    metaParts.push(revisionMetaLine(topic, todayKey));
    return `<article class="topic-row" data-topic-id="${esc(topic.id)}">
      <div class="topic-body">
        <div class="topic-title-row">
          <span class="topic-title-static">${esc(topic.title)}</span>
        </div>
        <div class="topic-meta">${esc(metaParts.join(" · "))}</div>
        ${active === "revision" ? revisionFormMarkup(topic, todayKey) : ""}
        ${active === "edit" ? editFormMarkup(topic) : ""}
      </div>
      ${active ? "" : `<div class="topic-row-actions">
        <button type="button" class="topics-ghost-btn topics-record-btn" data-action="record-revision" aria-label="Record revision for ${esc(topic.title)}">Record revision</button>
        <button type="button" class="topics-ghost-btn topics-record-btn" data-action="edit-topic" aria-label="Edit ${esc(topic.title)}">Edit</button>
      </div>`}
    </article>`;
  }

  function renderGroups(groups, todayKey, { showSubjectLabel = false } = {}) {
    return groups.map((group) => `<section class="topics-group">
      <h2 class="topics-group-title">${esc(group.label)}<span class="topics-group-count">${group.topics.length}</span></h2>
      <div class="topics-group-list">${group.topics.map((topic) => renderTopicRow(topic, todayKey, { showSubjectLabel })).join("")}</div>
    </section>`).join("");
  }

  function emptyMessage(view) {
    const storeCount = view?.storeCount ?? state.topics.length;
    if (storeCount === 0) {
      return {
        title: "No topics yet.",
        detail: "Add one above — you can leave the subject blank and record revisions as you go."
      };
    }
    if (state.view === "recent") {
      return {
        title: "No recently active topics.",
        detail: "No topics with recorded activity match this view. Record a revision or complete linked work, or adjust filters."
      };
    }
    if (state.view === "never") {
      return {
        title: "No unrecorded topics.",
        detail: "No topics without recorded activity match this view. Try a different subject or filter."
      };
    }
    return {
      title: "No topics match this view.",
      detail: "Try a different subject or view."
    };
  }

  function render() {
    if (!el.list) return;
    const todayKey = toDateKey();
    const view = getTopicsView(state.topics, state.subjects, {
      view: state.view,
      subjectSelection: state.subjectSelection
    });

    if (el.meta) {
      const storeCount = view.storeCount ?? state.topics.length;
      const shownCount = view.shownCount ?? view.totalVisible ?? 0;
      const shownNever = view.shownNeverRevised ?? 0;
      if (storeCount === 0) {
        el.meta.textContent = "No topics yet";
      } else if (state.view === "recent") {
        el.meta.textContent = shownCount > 0
          ? `${shownCount} recently active topic${shownCount === 1 ? "" : "s"}`
          : "No recently active topics";
      } else if (state.view === "never") {
        el.meta.textContent = shownCount > 0
          ? `${shownCount} unrecorded topic${shownCount === 1 ? "" : "s"}`
          : "No unrecorded topics";
      } else {
        el.meta.textContent = `${shownCount} topic${shownCount === 1 ? "" : "s"} · ${shownNever} never recorded`;
      }
    }

    const hasRows = view.kind === "grouped" ? view.groups.length > 0 : view.topics.length > 0;
    if (!hasRows) {
      const empty = emptyMessage(view);
      el.list.innerHTML = `<div class="topics-empty">
        <i class="fa-solid fa-layer-group" aria-hidden="true"></i>
        <p>${esc(empty.title)}</p>
        <span>${esc(empty.detail)}</span>
      </div>`;
    } else if (view.kind === "grouped") {
      el.list.innerHTML = renderGroups(view.groups, todayKey, { showSubjectLabel: false });
    } else {
      el.list.innerHTML = `<section class="topics-group">
        <div class="topics-group-list">${view.topics.map((topic) => renderTopicRow(topic, todayKey, { showSubjectLabel: true })).join("")}</div>
      </section>`;
    }

    // Restore focus to an active form control when rerendering.
    if (state.activeForm?.kind === "revision") {
      const input = el.list.querySelector(`[data-topic-id="${CSS.escape(state.activeForm.id)}"] input[name="dateKey"]`);
      input?.focus();
    } else if (state.activeForm?.kind === "edit") {
      const input = el.list.querySelector(`[data-topic-id="${CSS.escape(state.activeForm.id)}"] input[name="title"]`);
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
      if (el.quickTitle) el.quickTitle.value = "";
      render();
      setStatus("Topic added.");
      el.quickTitle?.focus();
    } catch (error) {
      console.error("[Topics] Could not add topic:", error);
      setStatus("Could not add the topic. Try again, or reload the page if it keeps happening.", true);
    }
  }

  function focusRowAction(topicId, action) {
    if (!topicId) return;
    el.list?.querySelector(`[data-topic-id="${CSS.escape(topicId)}"] [data-action="${action}"]`)?.focus();
  }

  function cancelActiveForm({ refocus = true } = {}) {
    const active = state.activeForm;
    state.activeForm = null;
    render();
    if (refocus && active?.id) {
      focusRowAction(active.id, active.kind === "edit" ? "edit-topic" : "record-revision");
    }
  }

  async function saveRevision(form) {
    const topicId = form.dataset.revisionForm;
    const topic = state.topics.find((item) => item.id === topicId);
    if (!topic) {
      state.activeForm = null;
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
    try {
      const updated = await addTopic(recordTopicRevision(topic, { dateKey }, { now: Date.now(), todayKey }));
      replaceTopic(updated);
      state.activeForm = null;
      render();
      setStatus("Revision recorded.");
    } catch (error) {
      console.error("[Topics] Could not record revision:", error);
      setStatus("Could not record the revision. Try again, or reload the page if it keeps happening.", true);
    }
  }

  async function saveEdit(form) {
    const topicId = form.dataset.editForm;
    const topic = state.topics.find((item) => item.id === topicId);
    if (!topic) {
      state.activeForm = null;
      render();
      return;
    }
    const title = normalizeTopicTitle(form.elements.title?.value || "");
    if (!title) {
      setStatus("Give the topic a name first.", true);
      form.elements.title?.focus();
      return;
    }
    const subject = String(form.elements.subject?.value || "");
    const record = state.subjects.find((item) => String(item.key || "") === subject);
    try {
      const updated = await addTopic({
        ...topic,
        title,
        subject,
        subjectId: record?.id || "",
        updatedAt: Date.now()
      });
      replaceTopic(updated);
      state.activeForm = null;
      render();
      setStatus("Topic updated.");
      focusRowAction(topicId, "edit-topic");
    } catch (error) {
      console.error("[Topics] Could not update topic:", error);
      setStatus("Could not update the topic. Try again, or reload the page if it keeps happening.", true);
    }
  }

  async function deleteTopicWithConfirm(topicId) {
    const topic = state.topics.find((item) => item.id === topicId);
    if (!topic) return;
    const label = topic.title || "this topic";
    const confirmed = dialog?.confirm
      ? await dialog.confirm(`Delete "${label}"? This removes the topic and its history. This can't be undone.`, "Delete", "danger")
      : window.confirm(`Delete "${label}"? This removes the topic and its history.`);
    if (!confirmed) return;
    try {
      if (typeof deleteTopic === "function") await deleteTopic(topicId);
      else throw new Error("deleteTopic unavailable");
      removeTopic(topicId);
      state.activeForm = null;
      render();
      setStatus("Topic deleted.");
    } catch (error) {
      console.error("[Topics] Could not delete topic:", error);
      setStatus("Could not delete the topic. Try again, or reload the page if it keeps happening.", true);
    }
  }

  async function undoAutoRevision(topicId, activityId) {
    const wanted = String(activityId || "").trim();
    if (!topicId || !wanted) return;
    try {
      const freshTopics = await getAllTopics();
      const fresh = (Array.isArray(freshTopics) ? freshTopics : []).find((item) => item.id === topicId);
      if (!fresh) {
        removeTopic(topicId);
        render();
        setStatus("That topic is no longer available.");
        return;
      }
      const result = removeTopicMaintenanceActivity(fresh, wanted, { now: Date.now() });
      if (!result.removed) {
        replaceTopic(fresh);
        render();
        setStatus("That auto entry was already removed.");
        return;
      }
      const saved = await addTopic(result.topic);
      replaceTopic(saved);
      render();
      setStatus("Auto entry undone.");
    } catch (error) {
      console.error("[Topics] Could not undo auto entry:", error);
      setStatus("Could not undo that auto entry.", true);
    }
  }

  el.quickAdd?.addEventListener("submit", (event) => {
    addFromQuickForm(event).catch(() => {});
  });

  el.view?.addEventListener("change", () => {
    state.view = String(el.view.value || "all");
    state.activeForm = null;
    render();
  });

  el.subjectFilter?.addEventListener("change", () => {
    state.subjectSelection = String(el.subjectFilter.value || "all");
    state.activeForm = null;
    render();
  });


  el.list.addEventListener("click", (event) => {
    const actionEl = event.target.closest("[data-action]");
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const row = actionEl.closest("[data-topic-id]");
    const topicId = row?.dataset.topicId || null;

    if (action === "record-revision") {
      state.activeForm = topicId ? { kind: "revision", id: topicId } : null;
      render();
      return;
    }
    if (action === "edit-topic") {
      state.activeForm = topicId ? { kind: "edit", id: topicId } : null;
      render();
      return;
    }
    if (action === "cancel-revision" || action === "cancel-edit") {
      cancelActiveForm();
      return;
    }
    if (action === "undo-auto-revision" && topicId) {
      undoAutoRevision(topicId, actionEl.dataset.activityId || "").catch(() => {});
      return;
    }
    if (action === "delete-topic" && topicId) {
      deleteTopicWithConfirm(topicId).catch(() => {});
    }
  });

  el.list.addEventListener("submit", (event) => {
    const revisionForm = event.target.closest("[data-revision-form]");
    if (revisionForm) {
      event.preventDefault();
      saveRevision(revisionForm).catch(() => {});
      return;
    }
    const editForm = event.target.closest("[data-edit-form]");
    if (editForm) {
      event.preventDefault();
      saveEdit(editForm).catch(() => {});
    }
  });

  el.list.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const inRevision = event.target.closest?.("[data-revision-form]");
    const inEdit = event.target.closest?.("[data-edit-form]");
    if (!inRevision && !inEdit) return;
    event.preventDefault();
    cancelActiveForm();
  });

  async function refreshFromDb() {
    const [subjects, topics] = await Promise.all([
      (async () => { try { return [...await getSubjects()].sort(compareSubjectRecords); } catch { return []; } })(),
      (async () => { try { return await getAllTopics(); } catch { return []; } })()
    ]);
    state.subjects = subjects;
    state.topics = topics;
    if (state.activeForm?.id && !state.topics.some((topic) => topic.id === state.activeForm.id)) {
      state.activeForm = null;
    }
    if (el.quickSubject) el.quickSubject.innerHTML = subjectOptions(preferredSubjectKey());
    if (el.subjectFilter) el.subjectFilter.innerHTML = subjectFilterOptions(state.subjectSelection);
    if (el.view) el.view.value = state.view;
    render();
  }

  const onDbChange = (event) => {
    const detail = event?.detail || {};
    const t = detail.type;
    if (t === "upsert-topic" || t === "bulk-upsert-topic" || t === "delete-topic" || (t === "clear" && detail.store === "topics")) {
      refreshFromDb().catch(() => {});
    }
  };
  document.addEventListener("db-change", onDbChange);
  const cleanup = () => {
    document.removeEventListener("db-change", onDbChange);
    if (window.__neuronetTopicsCleanup === cleanup) window.__neuronetTopicsCleanup = null;
  };
  const previousCleanup = window.__neuronetTopicsCleanup;
  if (typeof previousCleanup === "function") {
    try { previousCleanup(); } catch {}
  }
  window.__neuronetTopicsCleanup = cleanup;

  await refreshFromDb();
}
