import { createEditor } from "../vendor/md-format/mdeditor.js";
import {
  createJournalEntry,
  filterJournals,
  formatJournalDayLabel,
  formatJournalTime,
  groupJournalsByMonth,
  journalDisplayTitle,
  journalSnippet,
  journalWordCount,
  pickJournalPrompt,
  toDateKey,
  touchJournalEntry
} from "./journalModel.js";

const EDITOR_TOOLBAR = [
  "bold", "italic", "strike", "code",
  "ul", "ol", "task", "quote", "link"
];

export async function initJournalTool(deps = {}, context = {}) {
  const { escapeHtml, dialog, toast } = deps;
  const $ = (id) => document.getElementById(id);
  const toolRoot = $("journalTool");
  if (!toolRoot) return;

  let nativeFiles = deps.nativeFiles || window.neuronetNativeFiles;
  if (!nativeFiles && window.__NEURONET_NATIVE_HOST__) {
    await new Promise((resolve) => {
      const ready = () => {
        nativeFiles = deps.nativeFiles || window.neuronetNativeFiles;
        resolve();
      };
      window.addEventListener("neuronet-native-files-ready", ready, { once: true });
      if (window.neuronetNativeFiles) ready();
    });
  }
  if (!nativeFiles) {
    const getScratchpad = deps.getJournalScratchpad;
    const saveScratchpad = deps.saveJournalScratchpad;
    if (typeof getScratchpad !== "function" || typeof saveScratchpad !== "function") {
      toolRoot.innerHTML = '<section style="margin:32px auto;max-width:620px;padding:28px;border:1px solid var(--glass-border);border-radius:14px;background:var(--panel-surface);color:var(--text-main)"><h1 style="margin:0 0 10px;color:var(--accent)">Journal</h1><p style="margin:0;color:var(--text-muted);line-height:1.55">Journal scratchpad storage is unavailable in this build.</p></section>';
      return;
    }
    toolRoot.innerHTML = '<style>.journal-browser-scratchpad{height:100%;display:flex;flex-direction:column;color:var(--text-main);font-family:var(--font-ui,"Source Sans 3",Inter,system-ui,sans-serif)}.journal-browser-head{padding:18px 22px;border-bottom:1px solid var(--glass-border);background:var(--glass-surface)}.journal-browser-head h1{margin:0;color:var(--accent);font-size:1.45rem;font-weight:600;letter-spacing:-.01em}.journal-browser-head p{margin:5px 0 0;color:var(--text-muted);font-size:var(--text-sm)}.journal-browser-status{margin-left:auto;color:var(--text-muted);font-size:var(--text-xs);text-align:right}.journal-browser-editor{flex:1;min-height:0;padding:12px}.journal-browser-editor .mdedit{height:100%;border:0;background:transparent}.journal-browser-editor .mdedit-cols{height:100%}@media(max-width:700px){.journal-browser-head{padding:14px}.journal-browser-editor{padding:8px}}</style><section class="journal-browser-scratchpad"><header class="journal-browser-head"><h1>Journal scratchpad</h1><p>One small note, available across your signed-in devices. It stays here until you change or clear it. Use Desktop to save copies into your Markdown folder.</p><div id="journalScratchpadStatus" class="journal-browser-status" aria-live="polite">Loading…</div></header><div id="journalScratchpadEditor" class="journal-browser-editor"></div></section>';
    const status = $("journalScratchpadStatus");
    const scratchEditor = createEditor($("journalScratchpadEditor"), {
      value: "",
      view: "md",
      toolbar: EDITOR_TOOLBAR,
      taskbar: true,
      storage: "nn-journal-browser-scratchpad",
      softBreaks: true,
      placeholder: "Write a thought to pick up later."
    });
    let scratchTimer = null;
    let scratchSaving = false;
    let scratchDirty = false;
    const scratchStatus = (message) => { if (status) status.textContent = message; };
    const saveScratchpadNow = async () => {
      if (!scratchDirty) return;
      if (scratchTimer) clearTimeout(scratchTimer);
      scratchTimer = null;
      const contents = scratchEditor.getMarkdown?.() || "";
      if (new TextEncoder().encode(contents).length > 100 * 1024) {
        scratchStatus("This scratchpad is limited to 100 KB. Use NeuroNet Desktop for larger files.");
        return;
      }
      if (scratchSaving) return;
      scratchSaving = true;
      let savedSuccessfully = false;
      try {
        await saveScratchpad(contents);
        savedSuccessfully = true;
        scratchDirty = (scratchEditor.getMarkdown?.() || "") !== contents;
        scratchStatus(scratchDirty
          ? "Saving…"
          : window.currentUser ? "Saved · syncs with your account" : "Saved on this device · sign in to sync");
      } catch (error) {
        scratchStatus(error.message || "Could not save the scratchpad.");
      } finally {
        scratchSaving = false;
        if (savedSuccessfully && scratchDirty && !scratchTimer) {
          scratchTimer = setTimeout(() => { void saveScratchpadNow(); }, 250);
        }
      }
    };
    const scheduleScratchpadSave = () => {
      scratchDirty = true;
      if (scratchTimer) clearTimeout(scratchTimer);
      scratchTimer = setTimeout(() => { void saveScratchpadNow(); }, 500);
      scratchStatus("Saving…");
    };
    try {
      const saved = await getScratchpad();
      scratchEditor.setMarkdown(saved?.markdown || "");
      scratchStatus(saved ? (window.currentUser ? "Saved · syncs with your account" : "Saved on this device · sign in to sync") : "Ready");
    } catch (error) {
      scratchStatus(error.message || "Could not load the scratchpad.");
    }
    scratchEditor.onChange(scheduleScratchpadSave);
    const cleanup = () => {
      if (scratchTimer) clearTimeout(scratchTimer);
      void saveScratchpadNow();
      try { scratchEditor.destroy?.(); } catch {}
      if (window.__neuronetJournalCleanup === cleanup) delete window.__neuronetJournalCleanup;
    };
    window.__neuronetJournalCleanup = cleanup;
    return;
  }

  function nativeCall(method, ...args) {
    return new Promise((resolve, reject) => {
      const invoke = nativeFiles[method];
      if (typeof invoke !== "function") {
        reject(new Error("This desktop build does not have Journal file access yet."));
        return;
      }
      invoke(...args, (result) => {
        if (result && result.ok === false) {
          if (result.cancelled) resolve(result);
          else reject(new Error(result.error || "Journal file access failed."));
          return;
        }
        resolve(result);
      });
    });
  }

  const el = {
    list: $("journalList"),
    listMeta: $("journalListMeta"),
    folderTree: $("journalFolderTree"),
    newFolderBtn: $("journalNewFolderBtn"),
    repositoryLabel: $("journalRepositoryLabel"),
    folderBtn: $("journalFolderBtn"),
    openFolderBtn: $("journalOpenFolderBtn"),
    copyScratchpadBtn: $("journalCopyScratchpadBtn"),
    search: $("journalSearch"),
    insightFilter: $("journalInsightFilter"),
    newBtn: $("journalNewBtn"),
    fileName: $("journalFileName"),
    when: $("journalWhen"),
    stats: $("journalStats"),
    insightBtn: $("journalInsightBtn"),
    deleteBtn: $("journalDeleteBtn"),
    moveBtn: $("journalMoveBtn"),
    renameBtn: $("journalRenameBtn"),
    prompt: $("journalPrompt"),
    promptText: $("journalPromptText"),
    promptUse: $("journalPromptUse"),
    promptShuffle: $("journalPromptShuffle"),
    promptDismiss: $("journalPromptDismiss"),
    promptToggle: $("journalPromptToggle"),
    editorHost: $("journalEditorHost"),
    status: $("journalStatus")
  };

  let entries = [];
  let currentId = null;
  let editor = null;
  let saveTimer = null;
  let statusTimer = null;
  let disposed = false;
  let ignoredEditorValue = null;
  let promptSeed = Date.now();
  let promptDismissed = false;
  let saving = false;
  let dirty = false;
  let insightOnly = false;
  let query = "";
  let repositoryInfo = { ready: false, path: "", name: "" };
  let directories = [];
  let activeFolder = null;
  const fileMetadata = new Map();

  function fileFolder(path) {
    return String(path || "").split("/").slice(0, -1).join("/");
  }

  function fileTitle(path) {
    const leaf = String(path || "").split("/").pop() || "";
    return leaf.replace(/\.(md|markdown)$/i, "") || "Untitled file";
  }

  function setEditorMarkdown(markdown) {
    if (!editor) return;
    ignoredEditorValue = String(markdown || "");
    editor.setMarkdown(ignoredEditorValue);
  }

  function parseMarkdownFile(file, contents) {
    const title = fileTitle(file.path);
    let body = String(contents || "");
    let createdAt = Number(file.modifiedAt) || Date.now();
    let insight = false;
    const frontmatter = body.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    let preservedFrontmatter = null;
    if (frontmatter) {
      const metadata = frontmatter[1];
      preservedFrontmatter = metadata;
      const createdMatch = metadata.match(/^createdAt:\s*(\d+)\s*$/m);
      if (createdMatch) createdAt = Number(createdMatch[1]) || createdAt;
      insight = /^insight:\s*true\s*$/mi.test(metadata);
      body = body.slice(frontmatter[0].length);
    }
    const entry = {
      id: file.path,
      path: file.path,
      size: Number(file.size) || new TextEncoder().encode(contents || "").length,
      loaded: true,
      title,
      body,
      insight,
      createdAt,
      updatedAt: Number(file.modifiedAt) || createdAt,
      dateKey: toDateKey(createdAt),
      frontmatter: preservedFrontmatter
    };
    fileMetadata.set(entry.path, file);
    return entry;
  }

  function serializeMarkdownFile(entry) {
    const createdAt = Number(entry.createdAt) || Date.now();
    const body = String(entry.body || "");
    if (entry.frontmatter !== null && entry.frontmatter !== undefined) {
      let metadata = String(entry.frontmatter);
      if (/^insight:\s*.*$/mi.test(metadata)) {
        metadata = metadata.replace(/^insight:\s*.*$/mi, `insight: ${entry.insight === true}`);
      } else if (entry.insight === true) {
        metadata = `${metadata}${metadata ? "\n" : ""}insight: true`;
      }
      return `---\n${metadata}\n---\n\n${body}`;
    }
    if (entry.path && entry.insight !== true) return body;
    return `---\ncreatedAt: ${createdAt}\ninsight: ${entry.insight === true}\n---\n\n${body}`;
  }

  async function getAllJournals() {
    const files = await nativeCall("listMarkdownFiles");
    fileMetadata.clear();
    return (Array.isArray(files) ? files : []).map((file) => {
      fileMetadata.set(file.path, file);
      return {
        id: file.path,
        path: file.path,
        size: Number(file.size) || 0,
        loaded: false,
        title: fileTitle(file.path),
        body: "",
        insight: false,
        createdAt: Number(file.modifiedAt) || Date.now(),
        updatedAt: Number(file.modifiedAt) || Date.now(),
        dateKey: toDateKey(Number(file.modifiedAt) || Date.now())
      };
    });
  }

  async function getJournal(id) {
    const file = fileMetadata.get(String(id));
    if (!file) throw new Error("That Markdown file is no longer in the selected folder.");
    const result = await nativeCall("readMarkdownFile", file.path);
    return parseMarkdownFile(file, result.contents);
  }

  async function addJournal(entry) {
    let path = String(entry.path || "");
    if (!path && fileMetadata.has(String(entry.id || ""))) path = String(entry.id);
    if (path) {
      const contents = serializeMarkdownFile(entry);
      const result = await nativeCall("writeMarkdownFile", path, contents);
      const saved = { ...entry, id: result.path, path: result.path, title: fileTitle(result.path), loaded: true, size: new TextEncoder().encode(contents).length };
      fileMetadata.set(saved.path, { ...(fileMetadata.get(saved.path) || {}), path: saved.path, size: saved.size, modifiedAt: Date.now() });
      return saved;
    }
    const contents = serializeMarkdownFile(entry);
    const result = await nativeCall("createJournalEntry", contents, "",
      entry.directory === undefined ? "Journal" : entry.directory);
    const metadata = contents.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] ?? null;
    const saved = { ...entry, id: result.path, path: result.path, title: fileTitle(result.path), frontmatter: metadata, loaded: true, size: new TextEncoder().encode(contents).length };
    fileMetadata.set(saved.path, { path: saved.path, name: fileTitle(saved.path), size: saved.size, modifiedAt: Date.now() });
    return saved;
  }

  async function deleteJournal(id) {
    const file = fileMetadata.get(String(id));
    if (!file) throw new Error("That Markdown file is no longer in the selected folder.");
    await nativeCall("deleteMarkdownFile", file.path);
    fileMetadata.delete(String(id));
  }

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
      }, 2200);
    }
  }

  function currentEntry() {
    return entries.find((entry) => entry.id === currentId) || null;
  }

  function sortLocal() {
    entries.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  }

  function syncListMeta(filteredCount, scopedCount = entries.length) {
    if (!el.listMeta) return;
    const total = scopedCount;
    const insights = entries.filter((entry) => entry.insight).length;
    if (!total) {
      el.listMeta.textContent = "Nothing here yet.";
      return;
    }
    const parts = [`${total} ${total === 1 ? "entry" : "entries"}`];
    if (insights) parts.push(`${insights} ${insights === 1 ? "insight" : "insights"}`);
    if (query || insightOnly) parts.push(`${filteredCount} shown`);
    el.listMeta.textContent = parts.join(" · ");
  }

  function renderFolderTree() {
    if (!el.folderTree) return;
    const rows = [
      { path: null, label: "All files", icon: "fa-layer-group" },
      { path: "", label: "Top level", icon: "fa-folder" },
      ...directories.map((folder) => ({ path: folder.path, label: folder.path.split("/").pop(), icon: "fa-folder" }))
    ];
    el.folderTree.innerHTML = rows.map((folder) => {
      const selected = activeFolder === folder.path;
      const depth = folder.path ? folder.path.split("/").length : 0;
      const padding = 8 + Math.min(depth, 12) * 12;
      const target = folder.path === null ? "data-show-all" : `data-folder-path="${esc(folder.path)}"`;
      return `<button type="button" class="journal-folder-row" ${target} title="${esc(folder.path === null ? "Show files in every folder" : folder.path || "Top-level files")}" aria-current="${selected}" style="padding-left:${padding}px"><i class="fa-solid ${folder.icon}" aria-hidden="true"></i><span>${esc(folder.label)}</span></button>`;
    }).join("");
  }

  async function selectFolder(folder) {
    await flushSave();
    if (dirty) return;
    activeFolder = folder;
    currentId = null;
    if (el.fileName) el.fileName.textContent = "";
    setEditorMarkdown("");
    if (el.deleteBtn) el.deleteBtn.disabled = true;
    if (el.insightBtn) el.insightBtn.disabled = true;
    if (el.moveBtn) el.moveBtn.disabled = true;
    if (el.renameBtn) el.renameBtn.disabled = true;
    if (el.when) el.when.textContent = "";
    if (el.stats) el.stats.textContent = "";
    renderFolderTree();
    renderList();
  }

  function renderList() {
    if (!el.list) return;
    const scoped = activeFolder === null
      ? entries
      : entries.filter((entry) => fileFolder(entry.path) === activeFolder);
    const filtered = filterJournals(scoped, { query, insightOnly });
    syncListMeta(filtered.length, scoped.length);

    if (!filtered.length) {
      const msg = scoped.length
        ? "No entries match what you're looking for."
        : activeFolder !== null
          ? "This folder has no Markdown files yet. Create one here or choose another folder."
          : repositoryInfo.ready
          ? "No Markdown files in this folder yet. Start a new entry when you're ready."
          : "Choose a folder on this computer to open its Markdown files here.";
      el.list.innerHTML = `<div class="journal-empty-list">${esc(msg)}</div>`;
      return;
    }

    const groups = groupJournalsByMonth(filtered);
    const today = toDateKey(Date.now());
    el.list.innerHTML = groups.map((group) => `
      <div class="journal-group">
        <div class="journal-month">${esc(group.label)}</div>
        ${group.entries.map((entry) => {
          const active = entry.id === currentId ? " active" : "";
          const day = formatJournalDayLabel(entry.dateKey, today);
          const time = formatJournalTime(entry.updatedAt || entry.createdAt);
          const size = entry.size >= 1024 * 1024
            ? `${(entry.size / (1024 * 1024)).toFixed(1)} MB`
            : `${Math.max(1, Math.round(entry.size / 1024))} KB`;
          const meta = entry.path
            ? [day, size].filter(Boolean).join(" · ")
            : [day, time, `${journalWordCount(entry)} words`].filter(Boolean).join(" · ");
          const snippet = entry.path && !entry.loaded ? entry.path : journalSnippet(entry);
          return `
            <button type="button" class="journal-item${active}" data-entry-id="${esc(entry.id)}">
              <div class="journal-item-top">
                <span class="journal-item-title">${esc(journalDisplayTitle(entry))}</span>
                ${entry.insight ? '<span class="journal-item-star" title="Marked insight"><i class="fa-solid fa-star" aria-hidden="true"></i></span>' : ""}
              </div>
              <div class="journal-item-snippet">${esc(snippet)}</div>
              <div class="journal-item-meta">${esc(meta)}</div>
            </button>
          `;
        }).join("")}
      </div>
    `).join("");
  }

  function renderEditorMeta(entry) {
    if (!entry) return;
    const date = new Date(Number(entry.createdAt) || Date.now());
    const dayLabel = formatJournalDayLabel(entry.dateKey, toDateKey(Date.now()));
    const timeLabel = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    if (el.when) el.when.textContent = `${dayLabel} · ${timeLabel}`;
    const words = journalWordCount(entry);
    const updated = Number(entry.updatedAt) || Number(entry.createdAt) || 0;
    const savedLabel = updated ? ` · saved ${formatJournalTime(updated)}` : "";
    if (el.stats) el.stats.textContent = `${words} ${words === 1 ? "word" : "words"}${savedLabel}`;
    if (el.insightBtn) {
      const marked = entry.insight === true;
      el.insightBtn.setAttribute("aria-pressed", String(marked));
      el.insightBtn.classList.toggle("marked", marked);
      el.insightBtn.title = marked ? "Insight marked" : "Mark as an insight worth revisiting";
      // fa-regular webfont isn't vendored; render a solid star and style the
      // unmarked state as an outline via CSS so it works everywhere.
      el.insightBtn.innerHTML = `<i class="fa-solid fa-star" aria-hidden="true"></i>`;
    }
  }

  function renderPrompt(_entry) {
    // Prompts are opt-in: introspective writing doesn't need a nudge by default.
    if (!el.prompt) return;
    const show = !promptDismissed && el.prompt.dataset.open === "true";
    el.prompt.hidden = !show;
    if (show && el.promptText) {
      el.promptText.textContent = pickJournalPrompt(promptSeed);
    }
  }

  function loadEntryIntoEditor(entry) {
    if (!entry) return;
    if (el.fileName) el.fileName.textContent = entry.path?.split("/").pop() || "";
    if (el.deleteBtn) el.deleteBtn.disabled = false;
    if (el.insightBtn) el.insightBtn.disabled = false;
    if (el.moveBtn) el.moveBtn.disabled = !entry.path;
    if (el.renameBtn) el.renameBtn.disabled = !entry.path;
    if (editor) {
      try { setEditorMarkdown(entry.body || ""); } catch { /* editor unavailable */ }
    }
    renderEditorMeta(entry);
    renderPrompt(entry);
  }

  async function selectEntry(id, { focusEditor = false } = {}) {
    if (!id || id === currentId) {
      if (focusEditor) editor?.focus?.();
      return;
    }
    await flushSave();
    currentId = id;
    let entry = currentEntry();
    if (!entry) return;
    if (entry.path && !entry.loaded) {
      try {
        const loaded = await getJournal(entry.id);
        const idx = entries.findIndex((item) => item.id === loaded.id);
        if (idx >= 0) entries[idx] = loaded;
        entry = loaded;
      } catch (error) {
        setStatus(error.message || "Could not open that Markdown file.", { sticky: true });
        return;
      }
    }
    promptDismissed = false;
    if (el.prompt) el.prompt.dataset.open = "false";
    loadEntryIntoEditor(entry);
    renderList();
    if (focusEditor) {
      requestAnimationFrame(() => {
        editor?.focus?.();
      });
    }
  }

  async function persistEntry(entry, { silent = false } = {}) {
    if (!entry) return;
    saving = true;
    try {
      const saved = await addJournal(entry);
      if (!entry.path) {
        directories = await nativeCall("listDirectories");
        directories = Array.isArray(directories) ? directories : [];
        renderFolderTree();
      }
      const idx = entries.findIndex((item) => item.id === saved.id);
      if (idx >= 0) entries[idx] = saved; else entries.unshift(saved);
      if (currentId === entry.id) currentId = saved.id;
      sortLocal();
      dirty = false;
      if (!silent) setStatus("Saved");
      if (currentId === saved.id) {
        renderEditorMeta(saved);
        renderPrompt(saved);
      }
      renderList();
      return saved;
    } catch (error) {
      console.error("Could not save journal entry", error);
      setStatus("Couldn't save — your words are still here.");
      throw error;
    } finally {
      saving = false;
    }
  }

  function readEditorState() {
    const entry = currentEntry();
    if (!entry) return null;
    const body = editor ? (typeof editor.getMarkdown === "function" ? editor.getMarkdown() : editor.flush?.() || "") : (entry.body || "");
    return touchJournalEntry(entry, { body }, Date.now());
  }

  function scheduleSave() {
    dirty = true;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = null;
      const next = readEditorState();
      if (next) persistEntry(next, { silent: true }).catch(() => {});
    }, 450);
  }

  async function flushSave() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (!dirty) return;
    const next = readEditorState();
    if (next) await persistEntry(next, { silent: true }).catch(() => {});
  }

  async function createNewEntry({ focus = true } = {}) {
    if (!repositoryInfo.ready) {
      setStatus("Choose a folder for your Journal files first.", { sticky: true });
      el.folderBtn?.focus();
      return null;
    }
    await flushSave();
    let entry;
    const draft = createJournalEntry({}, Date.now());
    draft.directory = activeFolder === null ? "Journal" : activeFolder;
    try {
      entry = await persistEntry(draft, { silent: true });
    } catch {
      entry = draft;
      entries = [entry, ...entries.filter((item) => item.id !== entry.id)];
      sortLocal();
      setStatus("File could not be saved. Your writing is still open here.", { sticky: true });
    }
    activeFolder = draft.directory;
    renderFolderTree();
    promptSeed = Date.now();
    promptDismissed = false;
    if (el.prompt) el.prompt.dataset.open = "false";
    currentId = entry.id;
    loadEntryIntoEditor(entry);
    renderList();
    if (focus) {
      requestAnimationFrame(() => editor?.focus?.());
    }
    if (el.status?.textContent !== "File could not be saved. Your writing is still open here.") {
      setStatus("New page");
    }
    return entry;
  }

  async function deleteCurrentEntry() {
    const entry = currentEntry();
    if (!entry) return;
    const label = journalDisplayTitle(entry);
    const confirmed = dialog?.confirm
      ? await dialog.confirm(`Delete "${label}"? This can't be undone.`, "Delete", "danger")
      : window.confirm(`Delete "${label}"?`);
    if (!confirmed) return;
    await flushSave();
    try { await deleteJournal(entry.id); }
    catch (error) { setStatus(error.message || "Could not delete that Markdown file.", { sticky: true }); return; }
    entries = entries.filter((item) => item.id !== entry.id);
    if (!entries.length) {
      await createNewEntry({ focus: true });
      return;
    }
    const visibleEntries = activeFolder === null
      ? entries
      : entries.filter((item) => fileFolder(item.path) === activeFolder);
    if (!visibleEntries.length) {
      currentId = null;
      if (el.fileName) el.fileName.textContent = "";
      setEditorMarkdown("");
      if (el.deleteBtn) el.deleteBtn.disabled = true;
      if (el.insightBtn) el.insightBtn.disabled = true;
      if (el.moveBtn) el.moveBtn.disabled = true;
      if (el.renameBtn) el.renameBtn.disabled = true;
      renderList();
      setStatus("Entry deleted");
      return;
    }
    currentId = null;
    await selectEntry(visibleEntries[0].id, { focusEditor: false });
    setStatus("Entry deleted");
    if (typeof toast === "function") toast("Entry deleted.");
  }

  function applySearch() {
    query = el.search ? el.search.value : "";
    renderList();
  }

  function toggleInsightFilter() {
    insightOnly = !insightOnly;
    if (el.insightFilter) el.insightFilter.setAttribute("aria-pressed", String(insightOnly));
    renderList();
  }

  async function toggleInsightMark() {
    const entry = currentEntry();
    if (!entry) return;
    const next = touchJournalEntry(entry, { insight: !entry.insight }, Date.now());
    try {
      await persistEntry(next, { silent: true });
    } catch {
      // Status already set by persistEntry; keep local state in sync.
      const idx = entries.findIndex((item) => item.id === next.id);
      if (idx >= 0) entries[idx] = next; else entries.unshift(next);
      dirty = false;
      renderEditorMeta(next);
      renderList();
    }
  }

  function usePrompt() {
    const entry = currentEntry();
    if (!entry || !el.promptText) return;
    const prompt = el.promptText.textContent || "";
    if (!prompt) return;
    const body = editor ? (editor.getMarkdown?.() || "") : (entry.body || "");
    const prefix = body.trim() ? `${body.replace(/\s*$/, "")}\n\n` : "";
    const nextBody = `${prefix}${prompt}\n\n`;
    try { editor?.setMarkdown(nextBody); } catch { /* ignore */ }
    promptDismissed = true;
    renderPrompt(entry);
    scheduleSave();
    requestAnimationFrame(() => editor?.focus?.());
  }

  async function refreshRepository({ openFirst = true } = {}) {
    repositoryInfo = await nativeCall("repositoryInfo");
    if (el.repositoryLabel) {
      el.repositoryLabel.textContent = repositoryInfo.ready ? repositoryInfo.name || repositoryInfo.path : "Choose a folder";
      el.repositoryLabel.title = repositoryInfo.path || "No Journal folder selected";
    }
    if (el.newBtn) el.newBtn.disabled = !repositoryInfo.ready;
    if (el.newFolderBtn) el.newFolderBtn.disabled = !repositoryInfo.ready;
    if (el.openFolderBtn) el.openFolderBtn.disabled = !repositoryInfo.ready;
    await refreshScratchpadButton();
    directories = repositoryInfo.ready ? await nativeCall("listDirectories") : [];
    directories = Array.isArray(directories) ? directories : [];
    if (activeFolder !== null && activeFolder !== "" &&
        !directories.some((folder) => folder.path === activeFolder)) activeFolder = null;
    if (activeFolder === null && directories.some((folder) => folder.path === "Journal")) activeFolder = "Journal";
    renderFolderTree();
    entries = repositoryInfo.ready ? await getAllJournals() : [];
    currentId = null;
    renderList();
    const scopedEntries = activeFolder === null
      ? entries
      : entries.filter((entry) => fileFolder(entry.path) === activeFolder);
    if (openFirst && scopedEntries.length) {
      await selectEntry(scopedEntries[0].id);
      return;
    }
    if (el.fileName) el.fileName.textContent = "";
    setEditorMarkdown("");
    if (el.deleteBtn) el.deleteBtn.disabled = true;
    if (el.insightBtn) el.insightBtn.disabled = true;
    if (el.moveBtn) el.moveBtn.disabled = true;
    if (el.renameBtn) el.renameBtn.disabled = true;
    if (el.when) el.when.textContent = "";
    if (el.stats) el.stats.textContent = "";
    setStatus(repositoryInfo.ready
      ? `${entries.length} Markdown ${entries.length === 1 ? "file" : "files"}`
      : "Choose a folder to open Markdown files here.", { sticky: !repositoryInfo.ready });
  }

  async function chooseRepositoryFolder() {
    await flushSave();
    try {
      const chosen = await nativeCall("chooseRepositoryFolder");
      if (chosen?.cancelled) return;
      repositoryInfo = chosen;
      await refreshRepository();
    } catch (error) {
      setStatus(error.message || "Could not open that folder.", { sticky: true });
    }
  }

  async function refreshScratchpadButton() {
    if (!el.copyScratchpadBtn) return;
    if (!repositoryInfo.ready || typeof deps.getJournalScratchpad !== "function") {
      el.copyScratchpadBtn.hidden = true;
      return;
    }
    try {
      const scratchpad = await deps.getJournalScratchpad();
      el.copyScratchpadBtn.hidden = !String(scratchpad?.markdown || "").trim();
    } catch {
      el.copyScratchpadBtn.hidden = true;
    }
  }

  async function copyScratchpadToFolder() {
    if (!repositoryInfo.ready || typeof deps.getJournalScratchpad !== "function") return;
    await flushSave();
    el.copyScratchpadBtn.disabled = true;
    try {
      const scratchpad = await deps.getJournalScratchpad();
      const markdown = String(scratchpad?.markdown || "");
      if (!markdown.trim()) {
        await refreshScratchpadButton();
        return;
      }
      const createdAt = Number(scratchpad.updatedAt) || Date.now();
      const date = new Date(createdAt).toISOString().slice(0, 10);
      const title = `Scratchpad ${date}`;
      const contents = serializeMarkdownFile({ title, body: markdown, createdAt, insight: false });
      const targetDirectory = activeFolder === null ? "Journal" : activeFolder;
      const created = await nativeCall("createJournalEntry", contents, `Scratchpad-${createdAt}`, targetDirectory);
      const saved = await nativeCall("readMarkdownFile", created.path);
      if (saved.contents !== contents) throw new Error("The local file did not match the scratchpad. Nothing was changed in the browser copy.");
      activeFolder = targetDirectory;
      await refreshRepository({ openFirst: false });
      await selectEntry(created.path);
      setStatus(`Copied ${created.path}. The browser scratchpad is unchanged.`);
    } catch (error) {
      setStatus(error.message || "Could not copy the scratchpad.", { sticky: true });
    } finally {
      await refreshScratchpadButton();
      if (el.copyScratchpadBtn && !el.copyScratchpadBtn.hidden) el.copyScratchpadBtn.disabled = false;
    }
  }

  async function createFolder() {
    if (!repositoryInfo.ready) return;
    const name = await dialog?.prompt?.("New folder name", "");
    if (name == null || !String(name).trim()) return;
    try {
      const created = await nativeCall("createDirectory", activeFolder || "", String(name).trim());
      directories = await nativeCall("listDirectories");
      directories = Array.isArray(directories) ? directories : [];
      await selectFolder(created.path);
      setStatus(`Created folder ${created.path}.`);
    } catch (error) {
      setStatus(error.message || "Could not create that folder.", { sticky: true });
    }
  }

  async function moveCurrentFile() {
    const entry = currentEntry();
    if (!entry?.path) return;
    await flushSave();
    if (dirty) return;
    const choices = ["(top level)", ...directories.map((folder) => folder.path)].join("\n");
    const destination = await dialog?.prompt?.(`Move to a folder path. Leave blank for the top level. Folders:\n${choices}`,
      fileFolder(entry.path));
    if (destination == null) return;
    let target = String(destination).trim().replace(/\\/g, "/").replace(/\/+$/g, "");
    if (target.toLowerCase() === "(top level)") target = "";
    try {
      const moved = await nativeCall("moveMarkdownFile", entry.path, target, "");
      activeFolder = target;
      await refreshRepository({ openFirst: false });
      await selectEntry(moved.path);
      setStatus(`Moved to ${moved.path}.`);
    } catch (error) {
      setStatus(error.message || "Could not move that file.", { sticky: true });
    }
  }

  async function renameCurrentFile() {
    const entry = currentEntry();
    if (!entry?.path) return;
    await flushSave();
    if (dirty) return;
    const name = await dialog?.prompt?.("Rename Markdown file", entry.path.split("/").pop());
    if (name == null || !String(name).trim()) return;
    try {
      const renamed = await nativeCall("moveMarkdownFile", entry.path, fileFolder(entry.path), String(name).trim());
      activeFolder = fileFolder(entry.path);
      await refreshRepository({ openFirst: false });
      await selectEntry(renamed.path);
      setStatus(`Renamed to ${renamed.path}.`);
    } catch (error) {
      setStatus(error.message || "Could not rename that file.", { sticky: true });
    }
  }

  // ---------- wire up ----------

  editor = createEditor(el.editorHost, {
    value: "",
    // Default to source for full writing space; the vendored editor's taskbar
    // exposes source/split/preview so users can switch when they want to.
    view: "md",
    toolbar: EDITOR_TOOLBAR,
    taskbar: true,
    storage: "nn-journal-editor",
    softBreaks: true,
    placeholder: "Write what's on your mind."
  });
  editor.onChange(() => {
    const markdown = editor?.getMarkdown?.() || "";
    if (ignoredEditorValue !== null && markdown === ignoredEditorValue) {
      ignoredEditorValue = null;
      return;
    }
    ignoredEditorValue = null;
    scheduleSave();
    const entry = readEditorState();
    if (entry) {
      renderEditorMeta(entry);
      renderPrompt(entry);
    }
  });

  el.newBtn?.addEventListener("click", () => createNewEntry({ focus: true }));
  el.folderBtn?.addEventListener("click", () => chooseRepositoryFolder());
  el.newFolderBtn?.addEventListener("click", () => createFolder());
  el.moveBtn?.addEventListener("click", () => moveCurrentFile());
  el.renameBtn?.addEventListener("click", () => renameCurrentFile());
  el.copyScratchpadBtn?.addEventListener("click", () => copyScratchpadToFolder());
  el.openFolderBtn?.addEventListener("click", async () => {
    try { await nativeCall("openRepositoryFolder"); }
    catch (error) { setStatus(error.message || "Could not open that folder.", { sticky: true }); }
  });
  el.search?.addEventListener("input", applySearch);
  el.insightFilter?.addEventListener("click", toggleInsightFilter);
  el.insightBtn?.addEventListener("click", () => toggleInsightMark().catch(() => {}));
  el.deleteBtn?.addEventListener("click", () => deleteCurrentEntry().catch(() => {}));
  el.promptUse?.addEventListener("click", usePrompt);
  el.promptShuffle?.addEventListener("click", () => {
    promptSeed += 1;
    const entry = currentEntry();
    if (entry) renderPrompt(entry);
  });
  el.promptDismiss?.addEventListener("click", () => {
    if (el.prompt) el.prompt.dataset.open = "false";
    promptDismissed = true;
    renderPrompt(currentEntry());
  });
  el.promptToggle?.addEventListener("click", () => {
    promptDismissed = false;
    promptSeed += 1;
    if (el.prompt) el.prompt.dataset.open = el.prompt.dataset.open === "true" ? "false" : "true";
    renderPrompt(currentEntry());
  });
  el.list?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-entry-id]");
    if (!btn) return;
    selectEntry(btn.dataset.entryId).catch(() => {});
  });
  el.folderTree?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-folder-path],[data-show-all]");
    if (!button) return;
    selectFolder(button.hasAttribute("data-show-all") ? null : button.dataset.folderPath).catch(() => {});
  });

  // ---------- boot ----------

  try { await refreshRepository({ openFirst: false }); }
  catch (error) { setStatus(error.message || "Could not read the selected folder.", { sticky: true }); }
  sortLocal();

  async function openFreshEntry() {
    const draft = createJournalEntry({}, Date.now());
    draft.directory = activeFolder === null ? "Journal" : activeFolder;
    try {
      const fresh = await persistEntry(draft, { silent: true });
      activeFolder = draft.directory;
      renderFolderTree();
      if (!entries.some((entry) => entry.id === fresh.id)) entries.unshift(fresh);
      sortLocal();
      return fresh;
    } catch {
      // Keep the writing surface usable if the selected folder temporarily fails.
      entries = [draft, ...entries.filter((entry) => entry.id !== draft.id)];
      sortLocal();
      setStatus("File could not be saved. Your writing is still open here.", { sticky: true });
      return draft;
    }
  }

  const requestedId = context && context.entryId;
  if (requestedId && entries.some((entry) => entry.id === requestedId)) {
    await selectEntry(requestedId);
  } else if (context && context.fresh && repositoryInfo.ready) {
    const fresh = await openFreshEntry();
    await selectEntry(fresh.id);
  } else if (entries.length) {
    await selectEntry(entries[0].id);
  } else {
    currentId = null;
    if (el.deleteBtn) el.deleteBtn.disabled = true;
    if (el.insightBtn) el.insightBtn.disabled = true;
  }

  renderList();

  // Exposed for cross-tool hooks and for the shell's cleanup on tool switch.
  function cleanup() {
    if (disposed) return;
    disposed = true;
    if (saveTimer) clearTimeout(saveTimer);
    if (statusTimer) clearTimeout(statusTimer);
    try {
      // Best-effort final save — fire and forget if async can't complete here.
      const next = readEditorState();
      if (next && dirty && typeof addJournal === "function") addJournal(next);
    } catch { /* ignore */ }
    try { editor?.destroy?.(); } catch { /* ignore */ }
    editor = null;
    if (window.__neuronetJournalCleanup === cleanup) delete window.__neuronetJournalCleanup;
  }
  window.__neuronetJournalCleanup = cleanup;
  toolRoot.dataset.journalReady = "true";
}
