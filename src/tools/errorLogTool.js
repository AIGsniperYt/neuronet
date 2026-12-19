import { LOST_MARK_REASON_CODES } from "./examQuestionEvidence.js";
import { createErrorLogEntry } from "./errorLogModel.js";

export async function initErrorLogTool(deps = {}) {
  const {
    getAllErrorLogEntries, saveErrorLogEntry, deleteErrorLogEntry,
    getAllSubjects, getAllTopics, dialog
  } = deps;
  const root = document.getElementById("errorLogTool");
  if (!root) return;

  const $ = (id) => root.querySelector("#" + id);
  const el = {
    subject: $("errorLogSubjectFilter"),
    topic: $("errorLogTopicFilter"),
    category: $("errorLogCategoryFilter"),
    source: $("errorLogSourceFilter"),
    list: $("errorLogList"),
    editor: $("errorLogEditor"),
    status: $("errorLogStatus")
  };
  const state = { entries: [], subjects: [], topics: [], selectedId: null };

  const esc = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const dateLabel = (value) => {
    const date = new Date(Number(value));
    return Number.isNaN(date.getTime()) ? "Date unavailable" :
      date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  };
  const subjectName = (id) => {
    const subject = state.subjects.find((row) => row.id === id);
    return subject?.name || subject?.key || "";
  };
  const topicNames = (ids) => (ids || []).map((id) => {
    const topic = state.topics.find((row) => row.id === id);
    return topic?.title || id;
  });

  function filteredEntries() {
    const subjectId = el.subject.value;
    const topicId = el.topic.value;
    const category = el.category.value;
    const source = el.source.value;
    return state.entries.filter((entry) =>
      (!subjectId || entry.subjectId === subjectId) &&
      (!topicId || (entry.topicIds || []).includes(topicId)) &&
      (!category || (category === "none" ? !entry.categoryCode : entry.categoryCode === category)) &&
      (!source || entry.sourceKind === source)
    ).sort((a, b) => Number(b.occurredAt) - Number(a.occurredAt) ||
      Number(b.updatedAt) - Number(a.updatedAt));
  }

  function renderFilters() {
    const subjectValue = el.subject.value;
    const topicValue = el.topic.value;
    const categoryValue = el.category.value;
    el.subject.innerHTML = '<option value="">All subjects</option>' + state.subjects
      .map((row) => '<option value="' + esc(row.id) + '">' + esc(row.name || row.key) + "</option>").join("");
    el.subject.value = subjectValue;
    const topicIds = [...new Set(state.entries.flatMap((entry) => entry.topicIds || []))];
    el.topic.innerHTML = '<option value="">All Topics</option>' + topicIds.map((id) => {
      const topic = state.topics.find((row) => row.id === id);
      return '<option value="' + esc(id) + '">' + esc(topic?.title || id) + "</option>";
    }).join("");
    el.topic.value = topicValue;
    const codes = Object.entries(LOST_MARK_REASON_CODES)
      .map(([code, label]) => '<option value="' + code + '">' + code + " — " + esc(label) + "</option>");
    el.category.innerHTML = '<option value="">All categories</option><option value="none">Uncategorised</option>' + codes.join("");
    el.category.value = categoryValue;
  }

  function render() { renderList(); }

  function renderList() {
    const entries = filteredEntries();
    if (state.selectedId && !entries.some((entry) => entry.id === state.selectedId)) state.selectedId = null;
    if (!state.selectedId && entries.length) state.selectedId = entries[0].id;
    if (!entries.length) {
      el.list.innerHTML = '<p class="error-log-empty">No mistakes match these filters. Mistakes you record during Memory and exam practice will appear here.</p>';
      renderEditor();
      return;
    }
    el.list.innerHTML = entries.map((entry) => {
      const active = entry.id === state.selectedId ? " selected" : "";
      const category = entry.categoryCode
        ? entry.categoryCode + " — " + LOST_MARK_REASON_CODES[entry.categoryCode]
        : "Uncategorised";
      const source = entry.sourceKind === "exam-question" ? "Exam question" : "Memory";
      const summary = entry.description || entry.notes || category;
      const subject = entry.subjectLabel || subjectName(entry.subjectId) || "No subject linked";
      return '<button type="button" class="error-log-row' + active + '" data-entry-id="' + esc(entry.id) + '">' +
        '<span class="error-log-row-top"><strong>' + esc(subject) + '</strong><time>' + esc(dateLabel(entry.occurredAt)) + '</time></span>' +
        '<span class="error-log-row-main">' + esc(summary) + '</span>' +
        '<span class="error-log-row-meta">' + esc(source) + " · " + esc(category) + "</span></button>";
    }).join("");
    renderEditor();
  }

  function renderEditor() {
    const entry = state.entries.find((row) => row.id === state.selectedId);
    if (!entry) {
      el.editor.innerHTML = '<p class="error-log-empty">Select a mistake to view or edit it.</p>';
      return;
    }
    const categoryOptions = Object.entries(LOST_MARK_REASON_CODES).map(([code, label]) =>
      '<option value="' + code + '"' + (entry.categoryCode === code ? " selected" : "") +
      ">" + code + " — " + esc(label) + "</option>").join("");
    const topics = topicNames(entry.topicIds);
    const subject = entry.subjectLabel || subjectName(entry.subjectId) || "No subject linked";
    const source = entry.sourceKind === "exam-question" ? "Exam question" : "Memory";
    el.editor.innerHTML =
      '<div class="error-log-detail-head"><div><p class="error-log-eyebrow">' + esc(source) + " · " + esc(dateLabel(entry.occurredAt)) + "</p>" +
      "<h2>" + esc(entry.targetLabel || "Learning item") + "</h2>" +
      "<p>" + esc(subject) + (topics.length ? " · " + esc(topics.join(", ")) : " · No Topic linked") + "</p></div>" +
      '<button type="button" class="error-log-btn subtle" data-open-source>Open source</button></div>' +
      (entry.partLabel ? '<p class="error-log-part">Part ' + esc(entry.partLabel) + "</p>" : "") +
      '<form id="errorLogEditForm">' +
      '<label>Reason category<select name="categoryCode"><option value="">Uncategorised</option>' + categoryOptions + "</select></label>" +
      '<label>What went wrong?<textarea name="description" rows="4">' + esc(entry.description) + "</textarea></label>" +
      '<label>Notes<textarea name="notes" rows="3">' + esc(entry.notes) + "</textarea></label>" +
      '<div class="error-log-actions"><button class="error-log-btn primary" type="submit">Save changes</button>' +
      '<button class="error-log-btn danger" type="button" data-delete-entry>Delete entry</button></div></form>';

    const form = $("errorLogEditForm");
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      try {
        const updated = createErrorLogEntry({
          ...entry, categoryCode: data.get("categoryCode") || null,
          description: data.get("description"), notes: data.get("notes"), updatedAt: Date.now()
        });
        await saveErrorLogEntry(updated);
        await reload();
        state.selectedId = updated.id;
        render();
        setStatus("Changes saved.");
      } catch (error) { setStatus(error.message || "Could not save this entry.", true); }
    });
    el.editor.querySelector("[data-delete-entry]").addEventListener("click", async () => {
      const confirmed = await dialog.confirm("Delete this Error Log entry?", "Delete", "danger");
      if (!confirmed) return;
      try {
        await deleteErrorLogEntry(entry.id);
        await reload();
        state.selectedId = null;
        render();
        setStatus("Entry deleted.");
      } catch (error) { setStatus(error.message || "Could not delete this entry.", true); }
    });
    el.editor.querySelector("[data-open-source]").addEventListener("click", () => {
      const detail = entry.sourceKind === "exam-question"
        ? { tool: "exam", questionId: entry.targetId, subjectId: entry.subjectId, sessionId: entry.sessionId }
        : {
            tool: "memory",
            ...(entry.targetKind === "card" ? { cardId: entry.targetId } : {}),
            ...(entry.targetKind === "analysis" ? { analysisId: entry.targetId } : {}),
            ...(entry.targetKind === "quote" ? { quoteId: entry.targetId } : {}),
            subject: entry.subjectLabel,
            sessionId: entry.sessionId
          };
      window.dispatchEvent(new CustomEvent("neuronet-open-tool", { detail }));
    });
  }

  function setStatus(message, isError = false) {
    el.status.textContent = message || "";
    el.status.classList.toggle("error", isError);
  }
  async function reload() {
    const [entries, subjects, topics] = await Promise.all([
      getAllErrorLogEntries(), getAllSubjects(), getAllTopics()
    ]);
    state.entries = entries || [];
    state.subjects = subjects || [];
    state.topics = topics || [];
    renderFilters();
  }
  for (const filter of [el.subject, el.topic, el.category, el.source]) {
    filter.addEventListener("change", renderList);
  }
  el.list.addEventListener("click", (event) => {
    const row = event.target.closest("[data-entry-id]");
    if (!row) return;
    state.selectedId = row.dataset.entryId;
    renderList();
  });
  await reload();
  renderList();
}
