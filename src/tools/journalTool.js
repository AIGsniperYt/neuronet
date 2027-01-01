import { createEditor } from "../vendor/md-format/mdeditor.js";
import { journalWordCount, pickJournalPrompt, toDateKey } from "./journalModel.js";
import {
  HOME_ONBOARDING_COPY,
  deriveDisplayLabel,
  normalizeSafeRelativePath,
  parseRepoStructure,
  shouldSkipWrite,
  toDailyEntryPath
} from "./journalRepo.js";
import {
  JOURNAL_MODES,
  callBridge,
  resolveJournalMode,
  waitForNativeFilesystemBridge
} from "./journalDesktopClient.js";

const SCRATCHPAD_ID = "scratchpad";
const SAVE_DEBOUNCE_MS = 450;

export async function initJournalTool(deps = {}) {
  const { getJournal, addJournal, escapeHtml, dialog, toast } = deps;
  const $ = (id) => document.getElementById(id);
  const toolRoot = $("journalTool");
  if (!toolRoot) return;

  const el = {
    subtitle: $("journalSubtitle"),
    modeBadge: $("journalModeBadge"),
    homeBtn: $("journalHomeBtn"),
    newBtn: $("journalNewBtn"),
    onboarding: $("journalOnboarding"),
    onboardingTitle: $("journalOnboardingTitle"),
    onboardingSummary: $("journalOnboardingSummary"),
    onboardingBullets: $("journalOnboardingBullets"),
    onboardingChooseBtn: $("journalOnboardingChooseBtn"),
    onboardingScratchpadBtn: $("journalOnboardingScratchpadBtn"),
    body: $("journalBody"),
    listPane: $("journalListPane"),
    search: $("journalSearch"),
    refreshBtn: $("journalRefreshBtn"),
    newNoteBtn: $("journalNewNoteBtn"),
    newFolderBtn: $("journalNewFolderBtn"),
    listMeta: $("journalListMeta"),
    list: $("journalList"),
    when: $("journalWhen"),
    stats: $("journalStats"),
    renameBtn: $("journalRenameBtn"),
    clearScratchpadBtn: $("journalClearScratchpadBtn"),
    disconnectBtn: $("journalDisconnectBtn"),
    conflict: $("journalConflict"),
    conflictReloadBtn: $("journalConflictReloadBtn"),
    conflictOverwriteBtn: $("journalConflictOverwriteBtn"),
    prompt: $("journalPrompt"),
    promptText: $("journalPromptText"),
    promptUse: $("journalPromptUse"),
    promptShuffle: $("journalPromptShuffle"),
    promptDismiss: $("journalPromptDismiss"),
    promptToggle: $("journalPromptToggle"),
    editorHost: $("journalEditorHost"),
    status: $("journalStatus"),
    modeNote: $("journalModeNote")
  };

  let bridge = null;
  let homeInfo = null;
  let mode = JOURNAL_MODES.BROWSER_SCRATCHPAD;
  let repoFiles = [];
  let currentPath = null;
  let currentBaseline = null; // { path, content, hash, size, mtimeMs }
  let conflictPending = false;
  let editor = null;
  let saveTimer = null;
  let statusTimer = null;
  let disposed = false;
  let dirty = false;
  let saving = false;
  let saveQueued = false;
  let query = "";
  let promptSeed = Date.now();
  let promptDismissed = false;
  let scratchpadRecord = null;
  let suppressEditorChange = false;

  function esc(value) {
    if (typeof escapeHtml === "function") return escapeHtml(value);
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setStatus(text, { sticky = false } = {}) {
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = null;
    if (el.status) el.status.textContent = text || "";
    if (!sticky && text) {
      statusTimer = setTimeout(() => {
        if (el.status && el.status.textContent === text) el.status.textContent = "";
      }, 2400);
    }
  }

  function showConflict(show) {
    conflictPending = !!show;
    if (el.conflict) el.conflict.hidden = !conflictPending;
  }

  function promptTextInput(title, message, defaultValue = "") {
    if (dialog && typeof dialog.prompt === "function") {
      return dialog.prompt(message, defaultValue, title);
    }
    if (typeof window !== "undefined" && typeof window.prompt === "function") {
      return Promise.resolve(window.prompt(message, defaultValue));
    }
    return Promise.resolve(null);
  }

  function setEditorValue(markdown) {
    suppressEditorChange = true;
    try { editor?.setMarkdown(String(markdown ?? "")); }
    catch { /* editor unavailable */ }
    finally { suppressEditorChange = false; }
  }

  function readEditorValue() {
    if (!editor) return "";
    try {
      return typeof editor.getMarkdown === "function" ? editor.getMarkdown() : (editor.flush?.() || "");
    } catch {
      return "";
    }
  }

  function renderStats(bodyText = "") {
    if (!el.stats) return;
    const words = journalWordCount({ title: "", body: bodyText });
    const bits = [];
    if (words > 0) bits.push(`${words} ${words === 1 ? "word" : "words"}`);
    if (dirty) bits.push("Unsaved");
    el.stats.textContent = bits.join(" · ");
  }

  function renderPrompt() {
    if (!el.prompt || !el.promptText) return;
    el.promptText.textContent = pickJournalPrompt(promptSeed);
    el.prompt.hidden = !promptDismissed ? true : false;
  }

  function applyModeChrome() {
    toolRoot.dataset.mode = mode;
    const isDesktopFs = mode === JOURNAL_MODES.DESKTOP_FILESYSTEM;
    const isOnboarding = mode === JOURNAL_MODES.DESKTOP_ONBOARDING;
    const isScratchpad = mode === JOURNAL_MODES.BROWSER_SCRATCHPAD;

    if (el.onboarding) el.onboarding.hidden = !isOnboarding;
    if (el.body) el.body.hidden = isOnboarding;
    if (el.listPane) el.listPane.hidden = !isDesktopFs;

    if (el.homeBtn) el.homeBtn.hidden = !bridge || isOnboarding;
    if (el.newBtn) el.newBtn.hidden = !isDesktopFs;
    if (el.renameBtn) el.renameBtn.hidden = !isDesktopFs || !currentPath;
    if (el.disconnectBtn) el.disconnectBtn.hidden = !isDesktopFs;
    if (el.clearScratchpadBtn) el.clearScratchpadBtn.hidden = !isScratchpad;

    if (el.modeBadge) {
      el.modeBadge.textContent = isDesktopFs
        ? "Desktop · Local folder"
        : isOnboarding
          ? "Desktop · Setup"
          : "Browser · Scratchpad";
    }
    if (el.subtitle) {
      el.subtitle.textContent = isDesktopFs
        ? "Writing directly to Markdown files in your chosen home folder. Nothing in this folder is uploaded to the cloud."
        : isOnboarding
          ? "Choose a local home folder to manage your Markdown journal, or start writing in the scratchpad."
          : "One portable scratchpad note for quick writing on the go.";
    }
    if (el.modeNote) {
      if (isDesktopFs) {
        const homePath = homeInfo?.homePath || "";
        el.modeNote.textContent = homePath
          ? `Local home: ${homePath} · .git/ untouched · never synced to cloud.`
          : "Local home folder · .git/ untouched · never synced to cloud.";
      } else {
        el.modeNote.textContent = bridge
          ? "Scratchpad mode (no home folder selected). Choose a home folder anytime to switch to local Markdown files."
          : "Browser scratchpad · one note stored locally (copy to your desktop journal when home). Full filesystem journals require the desktop app.";
      }
    }
  }

  function populateOnboarding() {
    if (el.onboardingTitle) el.onboardingTitle.textContent = HOME_ONBOARDING_COPY.title;
    if (el.onboardingSummary) el.onboardingSummary.textContent = HOME_ONBOARDING_COPY.summary;
    if (el.onboardingBullets) {
      el.onboardingBullets.innerHTML = HOME_ONBOARDING_COPY.bullets
        .map((line) => `<li>${esc(line)}</li>`)
        .join("");
    }
  }

  // ---------- Desktop filesystem helpers ----------

  function renderFileList() {
    if (!el.list) return;
    const paths = repoFiles.map((f) => f.path);
    const structure = parseRepoStructure(paths);
    const q = query.trim().toLowerCase();
    const match = (item) => !q || item.path.toLowerCase().includes(q);

    const sections = [];
    const daily = structure.dailyEntries.filter(match);
    if (daily.length) sections.push({ label: "Daily entries", items: daily });

    const inbox = structure.inboxCaptures.filter(match);
    if (inbox.length) sections.push({ label: "Inbox / captures", items: inbox });

    const rootNotes = structure.rootNotes.filter(match);
    if (rootNotes.length) sections.push({ label: "Root notes", items: rootNotes });

    for (const folder of Object.keys(structure.folderNotes).sort()) {
      const items = structure.folderNotes[folder].filter(match);
      if (items.length) sections.push({ label: folder, items });
    }

    const total = paths.length;
    if (el.listMeta) {
      const shown = sections.reduce((n, s) => n + s.items.length, 0);
      el.listMeta.textContent = total
        ? (q ? `${shown} of ${total} files` : `${total} Markdown ${total === 1 ? "file" : "files"}`)
        : "No Markdown files yet. Click New entry to start today's file.";
    }

    if (!sections.length) {
      el.list.innerHTML = `<div class="journal-empty-list">${esc(
        total ? "No files match your search." : "Press New entry to create today's dated file."
      )}</div>`;
      return;
    }

    el.list.innerHTML = sections.map((section) => `
      <div class="journal-group">
        <div class="journal-month">${esc(section.label)}</div>
        ${section.items.map((item) => {
          const active = item.path === currentPath;
          const label = deriveDisplayLabel(item.path, "");
          return `
            <button type="button" class="journal-item${active ? " active" : ""}" data-path="${esc(item.path)}">
              <div class="journal-item-title">${esc(label)}</div>
              <div class="journal-item-meta">${esc(item.path)}</div>
            </button>
          `;
        }).join("")}
      </div>
    `).join("");

    el.list.querySelectorAll(".journal-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const path = btn.dataset.path;
        if (path && path !== currentPath) {
          openDesktopFile(path).catch(() => {});
        }
      });
    });
  }

  async function refreshFileList() {
    if (!bridge || mode !== JOURNAL_MODES.DESKTOP_FILESYSTEM) return;
    const res = await callBridge(bridge, "listMarkdownFiles");
    if (!res?.ok) {
      setStatus(res?.error || "Could not list home folder.", { sticky: true });
      return;
    }
    repoFiles = Array.isArray(res.files) ? res.files : [];
    renderFileList();
  }

  async function flushDesktopSave({ force = false } = {}) {
    if (!bridge || mode !== JOURNAL_MODES.DESKTOP_FILESYSTEM || !currentPath) return true;
    if (conflictPending && !force) return false;
    const next = readEditorValue();
    if (!force && currentBaseline && shouldSkipWrite(currentBaseline.content, next)) {
      dirty = false;
      renderStats(next);
      return true;
    }
    if (saving) {
      saveQueued = true;
      return false;
    }
    saving = true;
    try {
      let expectedHash = currentBaseline?.hash || "";
      if (force) {
        const latest = await callBridge(bridge, "readFile", currentPath);
        if (latest?.ok && latest.hash) expectedHash = latest.hash;
      }
      const res = await callBridge(bridge, "writeFileAtomic", currentPath, next, expectedHash, false);
      if (!res?.ok) {
        if (res?.conflict) {
          showConflict(true);
          setStatus("External edit detected — choose Reload or Keep mine.", { sticky: true });
          return false;
        }
        setStatus(res?.error || "Save failed. Your text is safe in the editor.", { sticky: true });
        return false;
      }
      currentBaseline = {
        path: currentPath,
        content: next,
        hash: res.hash,
        size: res.size,
        mtimeMs: res.mtimeMs
      };
      dirty = readEditorValue() !== next;
      showConflict(false);
      renderStats(readEditorValue());
      setStatus("Saved");
      await refreshFileList();
      return true;
    } finally {
      saving = false;
      if (saveQueued && !disposed && !conflictPending) {
        saveQueued = false;
        flushDesktopSave().catch(() => {});
      }
    }
  }

  async function openDesktopFile(relPath, { forceDiscard = false } = {}) {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (!forceDiscard && currentPath && (dirty || conflictPending)) {
      const ok = await flushDesktopSave();
      if (!ok) {
        setStatus("Save or resolve the conflict before switching files.", { sticky: true });
        return false;
      }
    }
    const res = await callBridge(bridge, "readFile", relPath);
    if (!res?.ok) {
      setStatus(res?.error || `Could not open ${relPath}.`, { sticky: true });
      return false;
    }
    currentPath = res.path;
    currentBaseline = {
      path: res.path,
      content: res.content,
      hash: res.hash,
      size: res.size,
      mtimeMs: res.mtimeMs
    };
    dirty = false;
    showConflict(false);
    setEditorValue(res.content);
    if (el.when) el.when.textContent = res.path;
    renderStats(res.content);
    applyModeChrome();
    renderFileList();
    return true;
  }

  async function openOrCreateTodayEntry() {
    if (currentPath && (dirty || conflictPending)) {
      const saved = await flushDesktopSave();
      if (!saved) {
        setStatus("Save or resolve the conflict before opening today's entry.", { sticky: true });
        return;
      }
    }
    const todayPath = toDailyEntryPath(toDateKey(Date.now()));
    const readRes = await callBridge(bridge, "readFile", todayPath);
    if (readRes?.ok) {
      const opened = await openDesktopFile(todayPath);
      if (opened) setStatus("Opened today's entry");
      return;
    }
    const writeRes = await callBridge(bridge, "writeFileAtomic", todayPath, "", "", true);
    if (!writeRes?.ok) {
      if (writeRes?.exists) {
        const opened = await openDesktopFile(todayPath);
        if (opened) setStatus("Opened today's entry");
        return;
      }
      setStatus(writeRes?.error || "Could not create today's entry.", { sticky: true });
      return;
    }
    await refreshFileList();
    const opened = await openDesktopFile(todayPath);
    if (opened) setStatus("Created today's entry");
  }

  async function createNewNote() {
    const raw = await promptTextInput("New note", "Relative Markdown path (e.g. vms/02-01-2027-cardiology.md):", "notes/untitled.md");
    if (!raw) return;
    const withExt = raw.trim().toLowerCase().endsWith(".md") ? raw.trim() : `${raw.trim()}.md`;
    const norm = normalizeSafeRelativePath(withExt);
    if (!norm) {
      setStatus("Invalid path. Use a relative path inside your home folder.", { sticky: true });
      return;
    }
    const existing = await callBridge(bridge, "readFile", norm);
    if (existing?.ok) {
      await openDesktopFile(norm);
      return;
    }
    const res = await callBridge(bridge, "writeFileAtomic", norm, "", "", true);
    if (!res?.ok) {
      if (res?.exists) {
        await openDesktopFile(norm);
        return;
      }
      setStatus(res?.error || "Could not create note.", { sticky: true });
      return;
    }
    await refreshFileList();
    await openDesktopFile(norm);
  }

  async function createNewFolder() {
    const raw = await promptTextInput("New folder", "Folder path inside your home folder:", "");
    if (!raw) return;
    const norm = normalizeSafeRelativePath(raw.trim());
    if (!norm) {
      setStatus("Invalid folder path.", { sticky: true });
      return;
    }
    const res = await callBridge(bridge, "createFolder", norm);
    if (!res?.ok) {
      setStatus(res?.error || "Could not create folder.", { sticky: true });
      return;
    }
    setStatus(`Created folder ${norm}`);
    toast?.(`Created folder ${norm}`);
  }

  async function renameCurrentFile() {
    if (!currentPath) return;
    const raw = await promptTextInput("Rename file", "New relative path:", currentPath);
    if (!raw) return;
    const withExt = raw.trim().toLowerCase().endsWith(".md") ? raw.trim() : `${raw.trim()}.md`;
    const norm = normalizeSafeRelativePath(withExt);
    if (!norm || norm === currentPath) return;
    if (dirty || conflictPending) {
      const saved = await flushDesktopSave();
      if (!saved) {
        setStatus("Save or resolve the conflict before renaming.", { sticky: true });
        return;
      }
    }
    const res = await callBridge(bridge, "renameEntry", currentPath, norm);
    if (!res?.ok) {
      setStatus(res?.error || "Could not rename file.", { sticky: true });
      return;
    }
    currentPath = res.newPath;
    if (currentBaseline) currentBaseline.path = currentPath;
    if (el.when) el.when.textContent = currentPath;
    await refreshFileList();
    setStatus(`Renamed to ${currentPath}`);
  }

  // ---------- Browser / Scratchpad helpers ----------

  async function loadScratchpad() {
    let record = null;
    if (typeof getJournal === "function") {
      try { record = await getJournal(SCRATCHPAD_ID); } catch { record = null; }
    }
    const now = Date.now();
    scratchpadRecord = record || {
      id: SCRATCHPAD_ID,
      type: "journal",
      title: "Scratchpad",
      body: "",
      insight: false,
      createdAt: now,
      updatedAt: now,
      dateKey: toDateKey(now)
    };
    dirty = false;
    showConflict(false);
    setEditorValue(scratchpadRecord.body || "");
    if (el.when) el.when.textContent = "Scratchpad";
    renderStats(scratchpadRecord.body || "");
  }

  async function flushScratchpadSave() {
    if (mode !== JOURNAL_MODES.BROWSER_SCRATCHPAD) return true;
    const body = readEditorValue();
    if (scratchpadRecord && scratchpadRecord.body === body) {
      dirty = false;
      renderStats(body);
      return true;
    }
    const now = Date.now();
    const next = {
      ...(scratchpadRecord || { id: SCRATCHPAD_ID, type: "journal", title: "Scratchpad", insight: false, createdAt: now }),
      body,
      updatedAt: now,
      dateKey: toDateKey(now)
    };
    if (typeof addJournal === "function") {
      try {
        await addJournal(next);
        scratchpadRecord = next;
        dirty = readEditorValue() !== body;
        renderStats(readEditorValue());
        setStatus("Saved locally");
        return true;
      } catch {
        dirty = true;
        setStatus("Could not save scratchpad.", { sticky: true });
        return false;
      }
    }
    scratchpadRecord = next;
    dirty = false;
    renderStats(body);
    setStatus("Session only (no storage)");
    return true;
  }

  function scheduleSave() {
    dirty = true;
    renderStats(readEditorValue());
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      if (mode === JOURNAL_MODES.DESKTOP_FILESYSTEM) flushDesktopSave().catch(() => {});
      else if (mode === JOURNAL_MODES.BROWSER_SCRATCHPAD) flushScratchpadSave().catch(() => {});
    }, SAVE_DEBOUNCE_MS);
  }

  async function chooseHomeFolder() {
    if (!bridge) return;
    if (mode === JOURNAL_MODES.DESKTOP_FILESYSTEM && currentPath && (dirty || conflictPending)) {
      const saved = await flushDesktopSave();
      if (!saved) {
        setStatus("Save or resolve the conflict before changing home folders.", { sticky: true });
        return;
      }
    }
    const res = await callBridge(bridge, "chooseHomeFolder");
    if (!res?.ok) {
      setStatus(res?.error || "Could not select folder.", { sticky: true });
      return;
    }
    if (res.cancelled) return;
    homeInfo = await callBridge(bridge, "getHomeInfo");
    mode = resolveJournalMode({ bridge, homeInfo });
    applyModeChrome();
    if (mode === JOURNAL_MODES.DESKTOP_FILESYSTEM) {
      await refreshFileList();
      if (repoFiles.length) {
        const structure = parseRepoStructure(repoFiles.map((f) => f.path));
        const first = structure.dailyEntries[0]?.path || repoFiles[0].path;
        await openDesktopFile(first);
      } else {
        await openOrCreateTodayEntry();
      }
    }
  }

  // ---------- Wire editor & controls ----------

  editor = createEditor(el.editorHost, {
    value: "",
    storage: "nn-journal-editor",
    softBreaks: true,
    placeholder: "Write what's on your mind."
  });
  editor.onChange(() => {
    if (suppressEditorChange) return;
    scheduleSave();
  });

  populateOnboarding();

  el.onboardingChooseBtn?.addEventListener("click", () => chooseHomeFolder().catch(() => {}));
  el.onboardingScratchpadBtn?.addEventListener("click", async () => {
    mode = JOURNAL_MODES.BROWSER_SCRATCHPAD;
    applyModeChrome();
    await loadScratchpad();
  });
  el.homeBtn?.addEventListener("click", () => chooseHomeFolder().catch(() => {}));
  el.disconnectBtn?.addEventListener("click", async () => {
    if (!bridge) return;
    if (currentPath && (dirty || conflictPending)) {
      const saved = await flushDesktopSave();
      if (!saved) {
        setStatus("Save or resolve the conflict before disconnecting.", { sticky: true });
        return;
      }
    }
    await callBridge(bridge, "clearHomeFolder");
    homeInfo = await callBridge(bridge, "getHomeInfo");
    repoFiles = [];
    currentPath = null;
    currentBaseline = null;
    mode = JOURNAL_MODES.DESKTOP_ONBOARDING;
    applyModeChrome();
  });
  el.newBtn?.addEventListener("click", () => openOrCreateTodayEntry().catch(() => {}));
  el.newNoteBtn?.addEventListener("click", () => createNewNote().catch(() => {}));
  el.newFolderBtn?.addEventListener("click", () => createNewFolder().catch(() => {}));
  el.refreshBtn?.addEventListener("click", () => refreshFileList().catch(() => {}));
  el.renameBtn?.addEventListener("click", () => renameCurrentFile().catch(() => {}));
  el.search?.addEventListener("input", () => {
    query = el.search.value || "";
    renderFileList();
  });
  el.conflictReloadBtn?.addEventListener("click", () => {
    if (currentPath) openDesktopFile(currentPath, { forceDiscard: true }).catch(() => {});
  });
  el.conflictOverwriteBtn?.addEventListener("click", () => {
    flushDesktopSave({ force: true }).catch(() => {});
  });
  el.clearScratchpadBtn?.addEventListener("click", async () => {
    const current = readEditorValue();
    if (current.trim()) {
      const ok = dialog && typeof dialog.confirm === "function"
        ? await dialog.confirm("Clear all text in the scratchpad?", "Clear scratchpad")
        : (typeof window !== "undefined" && typeof window.confirm === "function"
          ? window.confirm("Clear all text in the scratchpad?")
          : true);
      if (!ok) return;
    }
    setEditorValue("");
    await flushScratchpadSave();
    setStatus("Scratchpad cleared");
  });
  el.promptToggle?.addEventListener("click", () => {
    promptDismissed = !promptDismissed;
    renderPrompt();
  });
  el.promptShuffle?.addEventListener("click", () => {
    promptSeed += 1;
    renderPrompt();
  });
  el.promptDismiss?.addEventListener("click", () => {
    promptDismissed = false;
    renderPrompt();
  });
  el.promptUse?.addEventListener("click", () => {
    const prompt = el.promptText?.textContent || "";
    if (!prompt) return;
    const body = readEditorValue();
    const prefix = body.trim() ? `${body.replace(/\s*$/, "")}\n\n` : "";
    setEditorValue(`${prefix}${prompt}\n\n`);
    scheduleSave();
  });

  // Cleanup hook called by main.js when switching tools.
  window.__neuronetJournalCleanup = async () => {
    const needsFlush = !!saveTimer || dirty || saving;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (needsFlush) {
      if (mode === JOURNAL_MODES.DESKTOP_FILESYSTEM) await flushDesktopSave();
      else if (mode === JOURNAL_MODES.BROWSER_SCRATCHPAD) await flushScratchpadSave();
    }
    disposed = true;
    if (statusTimer) clearTimeout(statusTimer);
    try { editor?.destroy?.(); } catch { /* ignore */ }
  };

  // ---------- Auto-detect browser vs desktop host ----------

  bridge = await waitForNativeFilesystemBridge();
  if (disposed) return;

  if (bridge) {
    try { homeInfo = await callBridge(bridge, "getHomeInfo"); }
    catch { homeInfo = null; }
  }
  if (disposed) return;

  mode = resolveJournalMode({ bridge, homeInfo });
  applyModeChrome();

  if (mode === JOURNAL_MODES.DESKTOP_FILESYSTEM) {
    await refreshFileList();
    if (repoFiles.length) {
      const structure = parseRepoStructure(repoFiles.map((f) => f.path));
      const first = structure.dailyEntries[0]?.path || repoFiles[0].path;
      await openDesktopFile(first);
    } else {
      await openOrCreateTodayEntry();
    }
  } else if (mode === JOURNAL_MODES.BROWSER_SCRATCHPAD) {
    await loadScratchpad();
  }
}
