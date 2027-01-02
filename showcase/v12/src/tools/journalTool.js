import { createEditor } from "../vendor/md-format/mdeditor.js";
import { journalWordCount, pickJournalPrompt, toDateKey } from "./journalModel.js";
import {
  HOME_ONBOARDING_COPY,
  buildRepoTree,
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
    collapseBtn: $("journalCollapseBtn"),
    newNoteBtn: $("journalNewNoteBtn"),
    newFolderBtn: $("journalNewFolderBtn"),
    quickCaptureBtn: $("journalQuickCaptureBtn"),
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
  let repoFolders = [];
  const expandedFolders = new Set();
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
  let closing = false;
  let activeSavePromise = null;
  let query = "";
  let promptSeed = Date.now();
  let promptDismissed = false;
  let scratchpadRecord = null;
  let scratchpadReadFailed = false;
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
          : "Scratchpad · Cloud-synced";
    }
    if (el.subtitle) {
      el.subtitle.textContent = isDesktopFs
        ? "Writing directly to Markdown files in your chosen home folder. Nothing in this folder is uploaded to the cloud."
        : isOnboarding
          ? "Choose a local home folder to manage your Markdown journal, or start writing in the scratchpad."
          : "This is your single fixed scratchpad file. Write anywhere, copy it wherever you like, or clear it to reuse.";
    }
    if (el.modeNote) {
      if (isDesktopFs) {
        const homePath = homeInfo?.homePath || "";
        el.modeNote.textContent = homePath
          ? `Local home: ${homePath} · .git/ untouched · never synced to cloud.`
          : "Local home folder · .git/ untouched · never synced to cloud.";
      } else {
        el.modeNote.textContent = bridge
          ? "Scratchpad (id: scratchpad) — the only cloud-synced journal note. Choose a home folder anytime to switch to your local Markdown files."
          : "Scratchpad (id: scratchpad) — one cloud-synced note you can copy anywhere and clear to reuse. Full local Markdown folders require the desktop app.";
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

  function expandPathAncestors(path, { includeSelf = false } = {}) {
    const parts = String(path || "").split("/").filter(Boolean);
    if (!includeSelf) parts.pop();
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      expandedFolders.add(current);
    }
  }

  function renderFileList() {
    if (!el.list) return;
    const allPaths = repoFiles.map((f) => f.path);
    const tree = buildRepoTree(allPaths, repoFolders);
    const q = query.trim().toLowerCase();
    const previousScroll = el.list.scrollTop;

    function filterNode(node) {
      if (node.type === "file") {
        return !q || node.path.toLowerCase().includes(q) ? node : null;
      }
      const children = node.children.map(filterNode).filter(Boolean);
      if (q && node.path && node.path.toLowerCase().includes(q)) {
        return { ...node, children };
      }
      if (!children.length) {
        if (!q && (node.type === "folder" || node.type === "root")) return { ...node, children };
        return null;
      }
      return { ...node, children };
    }

    const visibleTree = filterNode(tree);

    function countFiles(node) {
      return node.children.reduce(
        (total, child) => total + (child.type === "file" ? 1 : countFiles(child)),
        0
      );
    }

    function renderNode(node, depth) {
      if (node.type === "file") {
        const active = node.path === currentPath;
        const baseName = node.name.replace(/\.md$/i, "");
        const hasExt = /\.md$/i.test(node.name);
        return `
          <div class="journal-tree-row journal-tree-file${active ? " active" : ""}" style="--depth:${depth}">
            <button type="button" class="journal-tree-main journal-item${active ? " active" : ""}" data-path="${esc(node.path)}" title="${esc(node.path)}">
              <span class="journal-tree-chevron journal-tree-spacer" aria-hidden="true"></span>
              <i class="fa-solid fa-file-lines journal-file-icon" aria-hidden="true"></i>
              <span class="journal-tree-name">${esc(baseName)}${hasExt ? '<span class="journal-tree-ext">.md</span>' : ""}</span>
            </button>
          </div>
        `;
      }

      const hasChildren = node.children.length > 0;
      const expanded = q ? hasChildren : expandedFolders.has(node.path);
      const renameButton = node.type === "folder"
        ? `<button type="button" class="journal-folder-rename" data-rename-folder="${esc(node.path)}" title="Rename folder ${esc(node.path)}" aria-label="Rename folder ${esc(node.path)}"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>`
        : "";
      const row = node.type === "folder"
        ? `
          <div class="journal-tree-row journal-tree-folder" style="--depth:${depth}" data-folder-row="${esc(node.path)}">
            <button type="button" class="journal-tree-main" data-folder="${esc(node.path)}" title="${esc(node.path)}" aria-expanded="${expanded ? "true" : "false"}">
              <span class="journal-tree-chevron${expanded ? " open" : ""}${hasChildren ? "" : " empty"}" aria-hidden="true"><i class="fa-solid fa-chevron-right"></i></span>
              <i class="fa-solid ${expanded && hasChildren ? "fa-folder-open" : "fa-folder"} journal-folder-icon" aria-hidden="true"></i>
              <span class="journal-tree-name">${esc(node.name)}</span>
              ${node.fileCount ? `<span class="journal-folder-count">${node.fileCount}</span>` : ""}
            </button>
            ${renameButton}
          </div>
        `
        : "";
      if (!expanded) return row;
      const children = node.children.map((child) => renderNode(child, depth + 1)).join("");
      return row + children;
    }

    const totalFiles = tree.fileCount;
    const shownFiles = visibleTree ? countFiles(visibleTree) : 0;
    const totalFolders = repoFolders.length;
    if (el.listMeta) {
      if (q) {
        el.listMeta.textContent = `${shownFiles} of ${totalFiles} ${totalFiles === 1 ? "file" : "files"}`;
      } else if (totalFiles || totalFolders) {
        const filePart = `${totalFiles} Markdown ${totalFiles === 1 ? "file" : "files"}`;
        const folderPart = totalFolders ? ` · ${totalFolders} ${totalFolders === 1 ? "folder" : "folders"}` : "";
        el.listMeta.textContent = filePart + folderPart;
      } else {
        el.listMeta.textContent = "No Markdown files yet. Click New entry to start today's file.";
      }
    }

    const treeHtml = visibleTree ? visibleTree.children.map((child) => renderNode(child, 0)).join("") : "";
    if (!treeHtml) {
      el.list.innerHTML = `<div class="journal-empty-list">${esc(
        totalFiles || totalFolders ? "No files or folders match your search." : "Press New entry to create today's dated file."
      )}</div>`;
      return;
    }

    el.list.innerHTML = `<div class="journal-tree" role="tree" aria-label="Journal files">${treeHtml}</div>`;
    el.list.scrollTop = previousScroll;

    el.list.querySelectorAll(".journal-item[data-path]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const path = btn.dataset.path;
        if (path && path !== currentPath) {
          openDesktopFile(path).catch(() => {});
        }
      });
    });
    el.list.querySelectorAll(".journal-tree-main[data-folder]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const folder = btn.dataset.folder;
        if (!folder || q) return;
        if (expandedFolders.has(folder)) expandedFolders.delete(folder);
        else expandedFolders.add(folder);
        renderFileList();
      });
    });
    el.list.querySelectorAll(".journal-folder-rename[data-rename-folder]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const folder = btn.dataset.renameFolder;
        if (folder) renameFolder(folder).catch(() => {});
      });
    });
  }

  async function refreshFileList() {
    if (!bridge || mode !== JOURNAL_MODES.DESKTOP_FILESYSTEM) return;
    const [filesRes, foldersRes] = await Promise.all([
      callBridge(bridge, "listMarkdownFiles"),
      callBridge(bridge, "listFolders")
    ]);
    if (!filesRes?.ok) {
      setStatus(filesRes?.error || "Could not list home folder.", { sticky: true });
      return;
    }
    repoFiles = Array.isArray(filesRes.files) ? filesRes.files : [];
    repoFolders = foldersRes?.ok && Array.isArray(foldersRes.folders) ? foldersRes.folders : [];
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
    const promise = (async () => {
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
        activeSavePromise = null;
        if (saveQueued && !disposed && !closing && !conflictPending) {
          saveQueued = false;
          flushDesktopSave().catch(() => {});
        }
      }
    })();
    activeSavePromise = promise;
    return promise;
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
    expandPathAncestors(res.path);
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
    if (currentPath && (dirty || conflictPending)) {
      const saved = await flushDesktopSave();
      if (!saved) {
        setStatus("Save or resolve the conflict before creating a new note.", { sticky: true });
        return;
      }
    }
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
    expandedFolders.add(norm);
    expandPathAncestors(norm);
    setStatus(`Created folder ${norm}`);
    toast?.(`Created folder ${norm}`);
    await refreshFileList();
  }

  async function renameFolder(oldFolder) {
    if (currentPath && currentPath.startsWith(oldFolder + "/") && (dirty || conflictPending)) {
      const saved = await flushDesktopSave();
      if (!saved) {
        setStatus("Save or resolve the conflict before renaming this folder.", { sticky: true });
        return;
      }
    }
    const raw = await promptTextInput("Rename folder", "New relative folder path:", oldFolder);
    if (!raw) return;
    const norm = normalizeSafeRelativePath(raw.trim());
    if (!norm || norm === oldFolder) return;
    const res = await callBridge(bridge, "renameEntry", oldFolder, norm);
    if (!res?.ok) {
      setStatus(res?.error || "Could not rename folder.", { sticky: true });
      return;
    }
    const oldPrefix = oldFolder + "/";
    if (currentPath && currentPath.startsWith(oldPrefix)) {
      const nextPath = res.newPath + "/" + currentPath.slice(oldPrefix.length);
      currentPath = nextPath;
      if (currentBaseline) currentBaseline.path = nextPath;
      if (el.when) el.when.textContent = nextPath;
    }
    for (const folder of [...expandedFolders]) {
      if (folder === oldFolder) {
        expandedFolders.delete(folder);
        expandedFolders.add(res.newPath);
      } else if (folder.startsWith(oldPrefix)) {
        expandedFolders.delete(folder);
        expandedFolders.add(res.newPath + "/" + folder.slice(oldPrefix.length));
      }
    }
    expandedFolders.add(res.newPath);
    expandPathAncestors(res.newPath);
    if (currentPath && currentPath.startsWith(res.newPath + "/")) {
      expandPathAncestors(currentPath);
    }
    setStatus(`Renamed folder to ${res.newPath}`);
    await refreshFileList();
  }

  async function createQuickCaptureNote() {
    if (currentPath && (dirty || conflictPending)) {
      const saved = await flushDesktopSave();
      if (!saved) {
        setStatus("Save or resolve the conflict before creating a capture.", { sticky: true });
        return;
      }
    }
    const title = await promptTextInput("Quick capture", "Capture title (saved under inbox/YYYY/MM/DD/):", "");
    if (title === null) return;
    const body = await promptTextInput("Quick capture", "Capture text:", "");
    if (body === null) return;
    const res = await callBridge(bridge, "createQuickCapture", title.trim(), body, toDateKey(Date.now()));
    if (!res?.ok) {
      setStatus(res?.error || "Could not create quick capture.", { sticky: true });
      return;
    }
    await refreshFileList();
    const opened = await openDesktopFile(res.path);
    if (opened) setStatus(`Saved capture ${res.path}`);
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
    expandPathAncestors(currentPath);
    await refreshFileList();
    setStatus(`Renamed to ${currentPath}`);
  }

  // ---------- Browser / Scratchpad helpers ----------

  async function loadScratchpad() {
    scratchpadReadFailed = false;
    let record = null;
    if (typeof getJournal === "function") {
      try {
        record = await getJournal(SCRATCHPAD_ID);
      } catch {
        scratchpadReadFailed = true;
        setStatus("Could not read scratchpad storage — writes paused to avoid overwriting.", { sticky: true });
      }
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
    if (scratchpadReadFailed) {
      setStatus("Could not read existing scratchpad earlier — reload before saving.", { sticky: true });
      return false;
    }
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
        setStatus("Saved scratchpad");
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
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (mode === JOURNAL_MODES.DESKTOP_FILESYSTEM && currentPath && (dirty || conflictPending)) {
      const saved = await flushDesktopSave();
      if (!saved) {
        setStatus("Save or resolve the conflict before changing home folders.", { sticky: true });
        return;
      }
    } else if (mode === JOURNAL_MODES.BROWSER_SCRATCHPAD && dirty) {
      const saved = await flushScratchpadSave();
      if (!saved) {
        setStatus("Could not save scratchpad before switching to a home folder.", { sticky: true });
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
      expandedFolders.clear();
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
    repoFolders = [];
    expandedFolders.clear();
    currentPath = null;
    currentBaseline = null;
    mode = JOURNAL_MODES.DESKTOP_ONBOARDING;
    applyModeChrome();
  });
  el.newBtn?.addEventListener("click", () => openOrCreateTodayEntry().catch(() => {}));
  el.newNoteBtn?.addEventListener("click", () => createNewNote().catch(() => {}));
  el.newFolderBtn?.addEventListener("click", () => createNewFolder().catch(() => {}));
  el.quickCaptureBtn?.addEventListener("click", () => createQuickCaptureNote().catch(() => {}));
  el.refreshBtn?.addEventListener("click", () => refreshFileList().catch(() => {}));
  el.collapseBtn?.addEventListener("click", () => {
    expandedFolders.clear();
    renderFileList();
  });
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
    const cleared = await flushScratchpadSave();
    if (cleared) setStatus("Scratchpad cleared");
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

  const onDbChange = (ev) => {
    if (disposed || mode !== JOURNAL_MODES.BROWSER_SCRATCHPAD || dirty || saving) return;
    const detail = ev?.detail || {};
    if (detail.type === "sync-pull-applied" || detail.type === "sync-snapshot-applied" ||
        (detail.type === "clear" && detail.store === "journals") ||
        (detail.store === "journals" && Array.isArray(detail.ids) && detail.ids.includes(SCRATCHPAD_ID))) {
      loadScratchpad().catch(() => {});
    }
  };
  if (typeof document !== "undefined") {
    document.addEventListener("db-change", onDbChange);
  }

  async function confirmDiscardUnsaved(message) {
    if (dialog && typeof dialog.confirm === "function") {
      return dialog.confirm(message, "Unsaved Journal changes");
    }
    if (typeof window !== "undefined" && typeof window.confirm === "function") {
      return window.confirm(message);
    }
    return false;
  }

  // Cleanup hook called by main.js when switching tools.
  // Returns false to cancel a tool switch if unsaved text cannot be persisted
  // and the user chooses to keep the draft open.
  window.__neuronetJournalCleanup = async () => {
    closing = true;
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    while (activeSavePromise) {
      try { await activeSavePromise; } catch { /* ignore */ }
    }
    let saveFailed = false;
    if (dirty || saveQueued || conflictPending) {
      saveQueued = false;
      if (mode === JOURNAL_MODES.DESKTOP_FILESYSTEM) {
        if (!(await flushDesktopSave())) saveFailed = true;
      } else if (mode === JOURNAL_MODES.BROWSER_SCRATCHPAD) {
        if (!(await flushScratchpadSave())) saveFailed = true;
      }
    }
    if (saveFailed || dirty || conflictPending) {
      const discard = await confirmDiscardUnsaved(
        "Journal changes could not be saved. Leave Journal and discard this unsaved draft?"
      );
      if (!discard) {
        closing = false;
        setStatus(
          "Unsaved Journal changes kept open. Resolve the save or conflict before switching tools.",
          { sticky: true }
        );
        if (dirty && !conflictPending &&
            (mode === JOURNAL_MODES.DESKTOP_FILESYSTEM || mode === JOURNAL_MODES.BROWSER_SCRATCHPAD)) {
          scheduleSave();
        }
        return false;
      }
    }
    disposed = true;
    if (typeof document !== "undefined") {
      document.removeEventListener("db-change", onDbChange);
    }
    if (statusTimer) clearTimeout(statusTimer);
    try { editor?.destroy?.(); } catch { /* ignore */ }
    return true;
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
    expandedFolders.clear();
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
