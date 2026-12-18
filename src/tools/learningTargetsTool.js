import {
  buildExamQuestionTargetMappingCandidates,
  buildMemoryPracticeMappingContext
} from "./learningTargetModel.js";

const DIMENSIONS = [
  ["", "Not assigned"],
  ["understanding", "Understanding"],
  ["retrieval", "Independent retrieval"],
  ["application", "Application"],
  ["analysis-evaluation", "Analysis and evaluation"],
  ["transfer", "Transfer"],
  ["retention", "Retention"],
  ["fluency", "Fluency"]
];

const PREREQUISITE_PHASES = [
  ["consolidation", "Consolidation"],
  ["maintenance", "Maintenance"]
];

const RELATIONSHIPS = [
  ["practises", "Practises"],
  ["assesses", "Assesses"],
  ["supports", "Supports"]
];

const SOURCES = [
  ["exam-question", "Exam question"],
  ["memory-card", "Memory card"],
  ["memory-quote", "Memory quote"],
  ["memory-analysis", "Memory analysis"]
];

const EVIDENCE_DIMENSIONS = DIMENSIONS.filter((item) => item[0]);

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function shortText(value, limit = 110) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length > limit ? text.slice(0, limit - 1) + "…" : text;
}

function itemLabel(kind, record) {
  const id = String(record?.id || "");
  let title = "";
  let context = "";
  if (kind === "exam-question") {
    title = record?.prompt || record?.title || record?.question || "";
    context = record?.context?.paperId || record?.context?.subjectId || "";
  } else if (kind === "memory-card") {
    title = record?.front || record?.question || record?.prompt || record?.title || "";
    context = record?.deck || record?.subject || "";
  } else if (kind === "memory-quote") {
    title = record?.text || record?.quote || record?.content || record?.title || "";
    context = record?.subject || "";
  } else {
    title = record?.title || record?.heading || record?.text || "";
    context = record?.subject || "";
  }
  const cleanTitle = shortText(title) || "Untitled item";
  return cleanTitle + (context ? " · " + shortText(context, 36) : "") + " · " + id;
}

function sourceKindLabel(kind) {
  return SOURCES.find((entry) => entry[0] === kind)?.[1] || kind;
}

function targetId() {
  const uuid = globalThis.crypto?.randomUUID?.();
  return "lt_" + (uuid || (Date.now().toString(36) + "_" + Math.random().toString(36).slice(2)));
}

export async function initLearningTargetsTool(deps = {}) {
  const root = document.getElementById("learningTargetsTool");
  if (!root) return;

  const {
    getSubjects,
    getAllNodes,
    getAllQuotes,
    getAllCards,
    getAllExamQuestions,
    getAllLearningTargets,
    getAllPracticeTargetLinks,
    getAllLearningTargetPrerequisites,
    getLearningTargetEvidenceProjection,
    getLearningTargetLifecycleProjection,
    saveLearningTarget,
    savePracticeTargetLink,
    saveLearningTargetPrerequisite,
    deleteLearningTargetPrerequisite,
    deleteLearningTarget,
    deletePracticeTargetLink
  } = deps;

  const $ = (id) => root.querySelector("#" + id);
  const el = {
    targetSearch: $("ltTargetSearch"),
    targetList: $("ltTargetList"),
    targetCount: $("ltTargetCount"),
    createForm: $("ltCreateForm"),
    createSubject: $("ltCreateSubject"),
    createKind: $("ltCreateKind"),
    createTitle: $("ltCreateTitle"),
    createDescription: $("ltCreateDescription"),
    createImportance: $("ltCreateImportance"),
    createTags: $("ltCreateTags"),
    selectedImportance: $("ltSelectedImportance"),
    saveImportance: $("ltSaveImportance"),
    selectedPanel: $("ltSelectedPanel"),
    selectedTitle: $("ltSelectedTitle"),
    selectedMeta: $("ltSelectedMeta"),
    archive: $("ltArchiveTarget"),
    removeTarget: $("ltDeleteTarget"),
    evidenceSummary: $("ltEvidenceSummary"),
    lifecycleSummary: $("ltLifecycleSummary"),
    linksList: $("ltLinksList"),
    prerequisiteList: $("ltPrerequisiteList"),
    prerequisiteForm: $("ltPrerequisiteForm"),
    prerequisiteTarget: $("ltPrerequisiteTarget"),
    prerequisiteDimension: $("ltPrerequisiteDimension"),
    prerequisitePhase: $("ltPrerequisitePhase"),
    prerequisiteEnforcement: $("ltPrerequisiteEnforcement"),
    prerequisiteConfirm: $("ltPrerequisiteConfirm"),
    sourceKind: $("ltSourceKind"),
    sourceItem: $("ltSourceItem"),
    sourcePart: $("ltSourcePart"),
    partField: $("ltPartField"),
    relationship: $("ltRelationship"),
    dimension: $("ltDimension"),
    mappingClues: $("ltMappingClues"),
    linkForm: $("ltLinkForm"),
    status: $("ltStatus")
  };

  let subjects = [];
  let nodes = [];
  let quotes = [];
  let cards = [];
  let questions = [];
  let targets = [];
  let links = [];
  let prerequisites = [];
  let projection = null;
  let lifecycleProjection = null;
  let selectedTargetId = null;
  let sourceItems = [];

  const setStatus = (message, isError = false) => {
    if (!el.status) return;
    el.status.textContent = message;
    el.status.classList.toggle("is-error", !!isError);
  };

  const findSubject = (id) => subjects.find((subject) => subject.id === id) || null;

  function getSelectedTarget() {
    return targets.find((target) => target.id === selectedTargetId) || null;
  }

  function sourceRecords(kind) {
    if (kind === "exam-question") return questions;
    if (kind === "memory-card") return cards;
    if (kind === "memory-quote") return quotes;
    if (kind === "memory-analysis") return nodes.filter((node) => node?.type === "analysis");
    return [];
  }

  function findSourceRecord(kind, id) {
    return sourceRecords(kind).find((record) => String(record.id) === String(id)) || null;
  }

  function formatSubject(subjectId) {
    const subject = findSubject(subjectId);
    if (!subject) return subjectId || "Subject unknown";
    return subject.name + (subject.level ? " · " + subject.level : "");
  }

  function renderSubjectOptions() {
    const selected = el.createSubject.value;
    el.createSubject.innerHTML = '<option value="">Select a subject</option>' +
      subjects.map((subject) =>
        '<option value="' + escapeHtml(subject.id) + '">' +
        escapeHtml(formatSubject(subject.id)) + "</option>"
      ).join("");
    if (subjects.some((subject) => subject.id === selected)) el.createSubject.value = selected;
    el.createForm.querySelector("button[type='submit']").disabled = subjects.length === 0;
  }

  function renderTargets() {
    const query = String(el.targetSearch.value || "").trim().toLocaleLowerCase();
    const visible = targets.filter((target) => {
      const subject = formatSubject(target.subjectId).toLocaleLowerCase();
      return !query || [target.title, target.description, target.kind, subject, ...(target.tags || [])]
        .join(" ").toLocaleLowerCase().includes(query);
    });
    el.targetCount.textContent = targets.length + (targets.length === 1 ? " target" : " targets");
    if (!visible.length) {
      el.targetList.innerHTML = '<div class="lt-empty">' +
        (targets.length ? "No targets match this search." : "No learning targets yet. Create the first one to begin mapping knowledge across practice formats.") +
        "</div>";
      return;
    }
    el.targetList.innerHTML = visible.map((target) => {
      const count = links.filter((link) => link.targetId === target.id).length;
      const active = target.id === selectedTargetId;
      return '<button type="button" class="lt-target-row' + (active ? " is-active" : "") +
        '" data-target-id="' + escapeHtml(target.id) + '" aria-pressed="' + String(active) + '">' +
        '<span class="lt-target-row-main"><strong>' + escapeHtml(target.title) + "</strong>" +
        '<small>' + escapeHtml(formatSubject(target.subjectId)) + " · " + escapeHtml(target.kind) + "</small></span>" +
        '<span class="lt-target-count">' + count + "</span></button>";
    }).join("");
  }

  function renderEvidence() {
    const target = getSelectedTarget();
    if (!target || !projection) {
      el.evidenceSummary.innerHTML = '<div class="lt-muted">Evidence appears here after practice items have been explicitly linked.</div>';
      return;
    }
    const profile = projection.profilesByTargetId.get(target.id);
    if (!profile) {
      el.evidenceSummary.innerHTML = '<div class="lt-muted">No linked evidence yet.</div>';
      return;
    }
    const chips = EVIDENCE_DIMENSIONS.map(([dimension, label]) => {
      const count = profile.byDimension[dimension]?.length || 0;
      return '<span class="lt-evidence-chip"><strong>' + count + "</strong>" + escapeHtml(label) + "</span>";
    }).join("");
    const unassigned = profile.unassigned.length;
    el.evidenceSummary.innerHTML =
      '<div class="lt-evidence-grid">' + chips +
      '<span class="lt-evidence-chip lt-evidence-unknown"><strong>' + unassigned + "</strong>Dimension not assigned</span></div>" +
      '<p class="lt-note">' + profile.sourceEvidenceCount + " source event(s) contribute across " +
      profile.associationObservationCount + " explicit association(s). These are observations, not a combined mastery score.</p>";
  }

  function renderLifecycle() {
    const target = getSelectedTarget();
    if (!target) {
      el.lifecycleSummary.innerHTML = '<div class="lt-muted">Select a target to inspect its current diagnostic phase.</div>';
      return;
    }
    if (target.status !== "active") {
      el.lifecycleSummary.innerHTML = '<div class="lt-muted">Archived targets are excluded from the current lifecycle assessment.</div>';
      return;
    }
    const lifecycle = lifecycleProjection?.profilesByTargetId?.get(target.id);
    if (!lifecycle) {
      el.lifecycleSummary.innerHTML = '<div class="lt-muted">No lifecycle assessment is available yet.</div>';
      return;
    }

    const label = (phase) => ({
      acquisition: "Acquisition",
      consolidation: "Consolidation",
      maintenance: "Maintenance"
    })[phase] || "Acquisition";
    const dimensionLabels = new Map(EVIDENCE_DIMENSIONS);
    const dimensions = lifecycle.dimensions.map((dimension) => {
      const item = lifecycle.dimensionProfiles[dimension];
      return '<div class="lt-phase-row"><span>' +
        escapeHtml(dimensionLabels.get(dimension) || dimension) +
        '</span><strong>' + escapeHtml(label(item.phase)) + '</strong><small>' +
        item.successfulSessionCount + " successful session(s); " +
        item.attemptCount + " recorded attempt(s)</small></div>";
    }).join("");
    const triggers = lifecycle.reactivation.triggers.length
      ? '<div class="lt-reactivation"><strong>Temporary reactivation suggested</strong><ul>' +
        lifecycle.reactivation.triggers.map((trigger) =>
          '<li>' + escapeHtml(trigger.reason) + '</li>'
        ).join("") + '</ul><small>The previous phase is preserved: ' +
        escapeHtml(label(lifecycle.reactivation.returnPhase)) + '.</small></div>'
      : '<p class="lt-note">No current reactivation signal is present.</p>';
    const threshold = lifecycleProjection.thresholds || {};
    const thresholdNote =
      "Provisional rules: unseen marked exam result at or above " +
      Number(threshold.independentSuccessScoreRatio ?? 0.75).toFixed(2) +
      "; maintenance after " +
      Number(threshold.maintenanceMinimumSuccessfulSessions ?? 3) +
      " distinct successful sessions spanning at least " +
      Math.round(Number(threshold.maintenanceMinimumSpanMs ?? 0) / 3600000) +
      " hours.";

    el.lifecycleSummary.innerHTML =
      '<div class="lt-phase-overall"><span>Overall diagnostic stage</span><strong>' +
      escapeHtml(label(lifecycle.phase)) + '</strong></div>' +
      '<p class="lt-note">' + escapeHtml(lifecycle.phaseReason) + '</p>' +
      (dimensions || '<div class="lt-empty">No explicitly dimensioned practice links are available yet.</div>') +
      triggers +
      '<p class="lt-note">' + escapeHtml(thresholdNote) +
      ' These settings are provisional. This assessment does not change Scheduler order, due dates or Memory review intervals.</p>';
  }

  function sourceItemDisplay(kind, record) {
    const label = itemLabel(kind, record);
    return label;
  }

  function renderSourceItems() {
    const kind = el.sourceKind.value;
    sourceItems = sourceRecords(kind);
    const previous = el.sourceItem.value;
    el.sourceItem.innerHTML = '<option value="">Choose a canonical item</option>' +
      sourceItems.map((record) =>
        '<option value="' + escapeHtml(record.id) + '">' +
        escapeHtml(sourceItemDisplay(kind, record)) + "</option>"
      ).join("");
    if (sourceItems.some((record) => String(record.id) === previous)) el.sourceItem.value = previous;
    renderPartOptions();
    renderMappingClues();
  }

  function getCurrentSource() {
    return findSourceRecord(el.sourceKind.value, el.sourceItem.value);
  }

  function renderPartOptions() {
    const isExam = el.sourceKind.value === "exam-question";
    el.partField.hidden = !isExam;
    const record = isExam ? getCurrentSource() : null;
    const previous = el.sourcePart.value;
    const parts = Array.isArray(record?.parts) ? record.parts : [];
    el.sourcePart.innerHTML = '<option value="">Whole question</option>' + parts.map((part) =>
      '<option value="' + escapeHtml(part.id) + '">' +
      escapeHtml(part.label || ("Part " + part.id)) + " · " + Number(part.marks || 0) + " mark(s)</option>"
    ).join("");
    if (parts.some((part) => String(part.id) === previous)) el.sourcePart.value = previous;
  }

  function renderMappingClues() {
    const selectedTarget = getSelectedTarget();
    if (selectedTarget && selectedTarget.status !== "active") {
      el.mappingClues.textContent =
        "Archived targets cannot receive new practice links. Reactivate this target before adding another mapping; existing links and evidence remain available for inspection.";
      return;
    }
    const kind = el.sourceKind.value;
    const record = getCurrentSource();
    if (!record) {
      el.mappingClues.textContent = "Choose an existing item. Its metadata may help you identify the right target, but no association is created automatically.";
      return;
    }
    if (kind === "exam-question") {
      const candidates = buildExamQuestionTargetMappingCandidates(record);
      const partId = el.sourcePart.value;
      const selected = candidates.filter((candidate) =>
        candidate.sourceLocation === (partId ? "part:" + partId : "question")
      );
      const topics = selected.filter((candidate) => candidate.externalReference.kind === "topic")
        .map((candidate) => candidate.externalReference.id);
      const skills = selected.filter((candidate) => candidate.externalReference.kind === "skill")
        .map((candidate) => candidate.externalReference.id);
      const pieces = [];
      if (topics.length) pieces.push("Topic IDs: " + topics.join(", "));
      if (skills.length) pieces.push("Skill IDs: " + skills.join(", "));
      el.mappingClues.textContent = pieces.length
        ? "Unconfirmed mapping clues — " + pieces.join(" · ") + ". Review them; they are not target links."
        : "No explicit topic/skill IDs are recorded for this scope. You can still create a deliberate mapping.";
      return;
    }
    const context = buildMemoryPracticeMappingContext(record);
    const clues = context.metadataClues;
    const pieces = [];
    if (clues.subjectLabel) pieces.push("Subject/deck: " + clues.subjectLabel);
    if (clues.deckPath.length) pieces.push("Path: " + clues.deckPath.join(" / "));
    if (clues.tags.length) pieces.push("Tags: " + clues.tags.join(", "));
    if (clues.relatedQuoteIds.length) pieces.push("Related quotes: " + clues.relatedQuoteIds.join(", "));
    el.mappingClues.textContent = pieces.length
      ? "Memory metadata clues only — " + pieces.join(" · ") + ". They do not create a target association."
      : "No mapping metadata is available for this item. You can still create a deliberate mapping.";
  }

  function linkSourceLabel(link) {
    const record = findSourceRecord(link.practiceItem.kind, link.practiceItem.id);
    const label = record ? sourceItemDisplay(link.practiceItem.kind, record) : link.practiceItem.id;
    const part = link.practiceItem.partId ? " · Part " + link.practiceItem.partId : "";
    const version = link.practiceItem.contentVersion
      ? " · v" + link.practiceItem.contentVersion
      : "";
    return sourceKindLabel(link.practiceItem.kind) + " · " + shortText(label, 88) + part + version;
  }

  function renderLinks() {
    const target = getSelectedTarget();
    if (!target) {
      el.linksList.innerHTML = '<div class="lt-empty">Select a target to inspect its practice links.</div>';
      return;
    }
    const targetLinks = links.filter((link) => link.targetId === target.id)
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (!targetLinks.length) {
      el.linksList.innerHTML = '<div class="lt-empty">No practice items are linked to this target yet.</div>';
      return;
    }
    el.linksList.innerHTML = targetLinks.map((link) => {
      const dimension = DIMENSIONS.find((entry) => entry[0] === (link.dimension || ""));
      return '<div class="lt-link-row"><div class="lt-link-copy"><strong>' +
        escapeHtml(linkSourceLabel(link)) + "</strong><small>" +
        escapeHtml(RELATIONSHIPS.find((entry) => entry[0] === link.relationship)?.[1] || link.relationship) +
        " · " + escapeHtml(dimension?.[1] || "Not assigned") +
        " · " + escapeHtml(link.provenance?.kind || "manual") +
        "</small></div><button type=\"button\" class=\"lt-remove-link\" data-remove-link=\"" +
        escapeHtml(link.id) + '" aria-label="Remove practice link">Remove</button></div>';
    }).join("");
  }

  function prerequisiteTargetTitle(id) {
    return targets.find((target) => target.id === id)?.title || id;
  }

  function renderPrerequisiteOptions() {
    const target = getSelectedTarget();
    const previous = el.prerequisiteTarget.value;
    const candidates = target && target.status === "active"
      ? targets.filter((candidate) => candidate.status === "active" &&
          candidate.subjectId === target.subjectId && candidate.id !== target.id)
      : [];
    el.prerequisiteTarget.innerHTML = '<option value="">Choose a prerequisite target</option>' +
      candidates.map((candidate) => '<option value="' + escapeHtml(candidate.id) + '">' +
        escapeHtml(candidate.title) + '</option>').join("");
    if (candidates.some((candidate) => candidate.id === previous)) {
      el.prerequisiteTarget.value = previous;
    }
    el.prerequisiteForm.querySelectorAll("button, input, select").forEach((control) => {
      control.disabled = !target || target.status !== "active" || candidates.length === 0;
    });
    if (!target) {
      el.prerequisiteTarget.innerHTML = '<option value="">Select a target first</option>';
    } else if (target.status !== "active") {
      el.prerequisiteTarget.innerHTML = '<option value="">Reactivate this target to add prerequisites</option>';
    } else if (!candidates.length) {
      el.prerequisiteTarget.innerHTML = '<option value="">Create another active target in this subject first</option>';
    }
  }

  function renderPrerequisites() {
    const target = getSelectedTarget();
    if (!target) {
      el.prerequisiteList.innerHTML = '<div class="lt-empty">Select a target to inspect its prerequisites.</div>';
      return;
    }
    const related = prerequisites.filter((edge) =>
      edge.dependentTargetId === target.id || edge.prerequisiteTargetId === target.id
    ).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (!related.length) {
      el.prerequisiteList.innerHTML = '<div class="lt-empty">No prerequisite relationships are recorded for this target.</div>';
      return;
    }
    const phaseLabel = (phase) =>
      PREREQUISITE_PHASES.find((entry) => entry[0] === phase)?.[1] || phase;
    const dimensionLabel = (dimension) =>
      DIMENSIONS.find((entry) => entry[0] === dimension)?.[1] || dimension;
    el.prerequisiteList.innerHTML = related.map((edge) => {
      const incoming = edge.dependentTargetId === target.id;
      const counterpartId = incoming ? edge.prerequisiteTargetId : edge.dependentTargetId;
      const direction = incoming
        ? 'Requires <strong>' + escapeHtml(prerequisiteTargetTitle(counterpartId)) + '</strong> to demonstrate ' +
          escapeHtml(phaseLabel(edge.minimumPhase)) + ' in ' + escapeHtml(dimensionLabel(edge.dimension))
        : '<strong>' + escapeHtml(prerequisiteTargetTitle(counterpartId)) + '</strong> depends on this target reaching ' +
          escapeHtml(phaseLabel(edge.minimumPhase)) + ' in ' + escapeHtml(dimensionLabel(edge.dimension));
      const status = edge.status === "archived" ? "Archived" : "Active";
      return '<div class="lt-prerequisite-row"><div class="lt-prerequisite-copy"><strong>' +
        direction + '</strong><small>' + escapeHtml(edge.enforcement === "gate" ? "Gate" : "Advisory") +
        ' · ' + escapeHtml(status) + ' · Explicitly learner-confirmed</small></div>' +
        '<button type="button" class="lt-remove-link" data-remove-prerequisite="' +
        escapeHtml(edge.id) + '" aria-label="Remove prerequisite relationship">Remove</button></div>';
    }).join("");
  }

  function renderSelectedTarget() {
    const target = getSelectedTarget();
    el.selectedPanel.hidden = !target;
    if (!target) {
      renderEvidence();
      renderLifecycle();
      renderLinks();
      renderPrerequisiteOptions();
      renderPrerequisites();
      return;
    }
    el.selectedTitle.textContent = target.title;
    el.selectedMeta.textContent = formatSubject(target.subjectId) + " · " + target.kind +
      (target.tags?.length ? " · " + target.tags.join(", ") : "");
    el.selectedImportance.value = target.importance || "";
    el.archive.textContent = target.status === "archived" ? "Reactivate target" : "Archive target";
    el.archive.dataset.nextStatus = target.status === "archived" ? "active" : "archived";
    const canAddLinks = target.status === "active";
    el.linkForm.setAttribute("aria-disabled", String(!canAddLinks));
    el.linkForm.querySelectorAll("button, input, select, textarea").forEach((control) => {
      control.disabled = !canAddLinks;
    });
    renderEvidence();
    renderLifecycle();
    renderLinks();
    renderPrerequisiteOptions();
    renderPrerequisites();
    renderMappingClues();
  }

  function renderAll() {
    renderTargets();
    renderSelectedTarget();
  }

  async function reload({ keepTarget = true } = {}) {
    const previous = keepTarget ? selectedTargetId : null;
    const [nextSubjects, nextNodes, nextQuotes, nextCards, nextQuestions, nextTargets, nextLinks, nextPrerequisites, nextProjection, nextLifecycleProjection] =
      await Promise.all([
        getSubjects(),
        getAllNodes(),
        getAllQuotes(),
        getAllCards(),
        getAllExamQuestions(),
        getAllLearningTargets(),
        getAllPracticeTargetLinks(),
        getAllLearningTargetPrerequisites(),
        getLearningTargetEvidenceProjection(),
        getLearningTargetLifecycleProjection()
      ]);
    subjects = nextSubjects || [];
    nodes = nextNodes || [];
    quotes = nextQuotes || [];
    cards = nextCards || [];
    questions = nextQuestions || [];
    targets = nextTargets || [];
    links = nextLinks || [];
    prerequisites = nextPrerequisites || [];
    projection = nextProjection || null;
    lifecycleProjection = nextLifecycleProjection || null;
    selectedTargetId = targets.some((target) => target.id === previous)
      ? previous
      : (targets[0]?.id || null);
    renderSubjectOptions();
    renderSourceItems();
    renderAll();
  }

  el.targetSearch.addEventListener("input", renderTargets);
  el.targetList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-target-id]");
    if (!button) return;
    selectedTargetId = button.dataset.targetId;
    renderAll();
  });

  el.createForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const selectedSubjectId = el.createSubject.value;
    const title = String(el.createTitle.value || "").trim();
    if (!selectedSubjectId || !title) {
      setStatus("Choose a subject and enter a target title.", true);
      return;
    }
    try {
      const tags = String(el.createTags.value || "").split(",").map((tag) => tag.trim()).filter(Boolean);
      const target = await saveLearningTarget({
        id: targetId(),
        subjectId: selectedSubjectId,
        kind: el.createKind.value,
        title,
        description: String(el.createDescription.value || "").trim(),
        importance: el.createImportance.value || null,
        tags,
        status: "active"
      });
      selectedTargetId = target.id;
      el.createTitle.value = "";
      el.createDescription.value = "";
      el.createImportance.value = "";
      el.createTags.value = "";
      await reload();
      setStatus("Learning target created.");
    } catch (error) {
      setStatus(error?.message || "Unable to create the learning target.", true);
    }
  });

  el.saveImportance.addEventListener("click", async () => {
    const target = getSelectedTarget();
    if (!target) return;
    try {
      await saveLearningTarget({
        ...target,
        importance: el.selectedImportance.value || null
      });
      await reload();
      setStatus("Learning-target importance updated. This is a planning preference, not a mastery judgement or deadline.");
    } catch (error) {
      setStatus(error?.message || "Unable to update target importance.", true);
    }
  });

  el.sourceKind.addEventListener("change", renderSourceItems);
  el.sourceItem.addEventListener("change", () => {
    renderPartOptions();
    renderMappingClues();
  });
  el.sourcePart.addEventListener("change", renderMappingClues);

  el.linkForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const target = getSelectedTarget();
    const record = getCurrentSource();
    if (target && target.status !== "active") {
      setStatus("Archived targets cannot receive new practice links. Reactivate the target first.", true);
      return;
    }
    if (!target || !record) {
      setStatus("Select a target and an existing practice item.", true);
      return;
    }
    const kind = el.sourceKind.value;
    const practiceItem = { kind, id: String(record.id) };
    if (kind === "exam-question") {
      if (el.sourcePart.value) practiceItem.partId = el.sourcePart.value;
      practiceItem.contentVersion = Math.max(1, Number(record.contentVersion) || 1);
    }
    try {
      await savePracticeTargetLink({
        targetId: target.id,
        practiceItem,
        relationship: el.relationship.value,
        dimension: el.dimension.value || null,
        provenance: { kind: "manual", referenceId: "learning-targets-tool" }
      });
      await reload();
      setStatus("Practice item linked to " + target.title + ".");
    } catch (error) {
      setStatus(error?.message || "Unable to link this practice item.", true);
    }
  });

  el.prerequisiteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const target = getSelectedTarget();
    const prerequisiteTargetId = el.prerequisiteTarget.value;
    if (!target || target.status !== "active" || !prerequisiteTargetId ||
        !el.prerequisiteDimension.value || !el.prerequisiteConfirm.checked) {
      setStatus("Choose an active prerequisite, an evidence dimension and explicitly confirm the relationship.", true);
      return;
    }
    try {
      await saveLearningTargetPrerequisite({
        subjectId: target.subjectId,
        prerequisiteTargetId,
        dependentTargetId: target.id,
        dimension: el.prerequisiteDimension.value,
        minimumPhase: el.prerequisitePhase.value,
        enforcement: el.prerequisiteEnforcement.value,
        learnerConfirmed: true,
        provenance: { kind: "manual", referenceId: "learning-targets-tool" }
      });
      el.prerequisiteConfirm.checked = false;
      await reload();
      setStatus("Prerequisite relationship saved. Confirmed gates are enforced by Scheduler; advisory relationships never block scheduling.");
    } catch (error) {
      setStatus(error?.message || "Unable to save this prerequisite relationship.", true);
    }
  });

  el.prerequisiteList.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-remove-prerequisite]");
    if (!button) return;
    try {
      await deleteLearningTargetPrerequisite(button.dataset.removePrerequisite);
      await reload();
      setStatus("Prerequisite relationship removed. Learning targets and practice history were left untouched.");
    } catch (error) {
      setStatus(error?.message || "Unable to remove this prerequisite relationship.", true);
    }
  });

  el.linksList.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-remove-link]");
    if (!button) return;
    try {
      await deletePracticeTargetLink(button.dataset.removeLink);
      await reload();
      setStatus("Link removed; the original practice item and its history remain in the shared workspace.");
    } catch (error) {
      setStatus(error?.message || "Unable to remove the practice link.", true);
    }
  });

  el.archive.addEventListener("click", async () => {
    const target = getSelectedTarget();
    if (!target) return;
    try {
      await saveLearningTarget({ ...target, status: el.archive.dataset.nextStatus });
      await reload();
      setStatus(el.archive.dataset.nextStatus === "archived" ? "Target archived." : "Target reactivated.");
    } catch (error) {
      setStatus(error?.message || "Unable to update target status.", true);
    }
  });

  el.removeTarget.addEventListener("click", async () => {
    const target = getSelectedTarget();
    if (!target) return;
    const confirmed = window.confirm(
      "Delete this learning target and its explicit practice links? Canonical Memory items, exam questions and all attempt history will remain."
    );
    if (!confirmed) return;
    try {
      await deleteLearningTarget(target.id);
      selectedTargetId = null;
      await reload({ keepTarget: false });
      setStatus("Target and its links deleted. Canonical practice content and evidence were preserved.");
    } catch (error) {
      setStatus(error?.message || "Unable to delete the target.", true);
    }
  });

  el.dimension.innerHTML = DIMENSIONS.map((entry) =>
    '<option value="' + escapeHtml(entry[0]) + '">' + escapeHtml(entry[1]) + "</option>"
  ).join("");
  el.relationship.innerHTML = RELATIONSHIPS.map((entry) =>
    '<option value="' + escapeHtml(entry[0]) + '">' + escapeHtml(entry[1]) + "</option>"
  ).join("");
  el.sourceKind.innerHTML = SOURCES.map((entry) =>
    '<option value="' + escapeHtml(entry[0]) + '">' + escapeHtml(entry[1]) + "</option>"
  ).join("");

  setStatus("Loading learning targets and canonical practice items…");
  try {
    await reload({ keepTarget: false });
    if (!subjects.length) {
      setStatus("Create a subject in NeuroNet before creating learning targets.", true);
    } else {
      setStatus("Learning targets are ready. Metadata is shown as mapping context, never as an automatic link.");
    }
  } catch (error) {
    setStatus(error?.message || "Unable to load learning targets.", true);
  }
}
