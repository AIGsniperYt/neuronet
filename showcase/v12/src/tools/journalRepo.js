// Pure, lossless filesystem repository adapter & policy for NeuroNet's desktop
// Journal (and chosen app home folder).
//
// Design rules (see docs/rebuild/DESKTOP-JOURNAL-HANDOFF.md):
// - Never hardcode paths; the user picks a home folder in-app.
// - Never touch .git/ or hidden/private files.
// - Never rewrite prose, inject frontmatter, or mutate unchanged files.
// - Daily entries live at entries/YYYY/MM/YYYY-MM-DD.md (one file per day).
// - Separate folders (vms/, badminton_club/, inbox/, logs/inbox/, etc.) and
//   root notes stay distinct from daily entries.

export const DAILY_ENTRY_RE = /^entries\/(\d{4})\/(\d{2})\/(\d{4}-\d{2}-\d{2})\.md$/;
export const MAX_TEXT_FILE_BYTES = 8 * 1024 * 1024; // 8 MiB safety cap

export const HOME_ONBOARDING_COPY = {
  title: "Choose NeuroNet's home folder",
  summary:
    "Pick any folder on your computer (including a dedicated folder just for NeuroNet). " +
    "NeuroNet behaves like a safe roommate: it stays inside this folder, leaves your " +
    "existing files and .git/ untouched, and keeps everything inspectable and owned by you.",
  bullets: [
    "Daily Markdown writing workspace (entries/YYYY/MM/YYYY-MM-DD.md) and custom note folders.",
    "Local storage for larger files (such as exam-question images and diagrams) without cloud costs.",
    "Quick captures and inbox files ready to inspect and triage.",
    "Optional safe local backups. You can change or disconnect this folder anytime without deleting files."
  ]
};

/**
 * Normalize a relative POSIX-style path and validate that it is strictly
 * confined inside the chosen home folder and never targets .git or hidden segments.
 * Returns normalized relative path string, or null if rejected.
 */
export function normalizeSafeRelativePath(rawPath, { allowDotFiles = false } = {}) {
  if (typeof rawPath !== "string") return null;
  if (!rawPath || rawPath.includes("\0") || rawPath.includes("\\")) return null;
  if (rawPath.startsWith("/") || /^[A-Za-z]:/.test(rawPath)) return null;

  const parts = rawPath.split("/").filter((part) => part.length > 0 && part !== ".");
  if (!parts.length) return null;

  for (const part of parts) {
    if (part === "..") return null;
    if (part.toLowerCase() === ".git") return null;
    if (!allowDotFiles && part.startsWith(".")) return null;
  }
  return parts.join("/");
}

export function isSafeRelativePath(rawPath, opts) {
  return normalizeSafeRelativePath(rawPath, opts) !== null;
}

/**
 * Convert a local Date (or timestamp / YYYY-MM-DD string) to its canonical
 * daily entry path: entries/YYYY/MM/YYYY-MM-DD.md
 */
export function toDailyEntryPath(input = new Date()) {
  if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const [year, month] = input.split("-");
    return `entries/${year}/${month}/${input}.md`;
  }
  const date = input instanceof Date ? input : new Date(Number(input));
  if (Number.isNaN(date.getTime())) {
    throw new TypeError("Invalid date for daily entry path.");
  }
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `entries/${year}/${month}/${year}-${month}-${day}.md`;
}

/**
 * Classify a relative file path inside a journal/home repository without
 * guessing or merging non-daily logs into daily entries.
 */
export function classifyRepoFile(relPath) {
  const safe = normalizeSafeRelativePath(relPath);
  if (!safe) return { kind: "unsupported", path: String(relPath ?? "") };

  const daily = DAILY_ENTRY_RE.exec(safe);
  if (daily) {
    const [, year, month, dateKey] = daily;
    const expected = `entries/${year}/${month}/${dateKey}.md`;
    if (safe === expected && dateKey.startsWith(`${year}-${month}-`)) {
      return { kind: "daily-entry", path: safe, year, month, dateKey };
    }
    return { kind: "unsupported", path: safe, reason: "mismatched-daily-date-path" };
  }

  if (safe.startsWith("inbox/") || safe.startsWith("logs/inbox/")) {
    return { kind: "inbox-capture", path: safe };
  }

  if (!safe.includes("/")) {
    return { kind: "root-note", path: safe };
  }

  const folder = safe.slice(0, safe.indexOf("/"));
  return { kind: "folder-note", path: safe, folder };
}

/**
 * Group a flat list of relative Markdown paths into structured buckets while
 * ignoring unsafe/hidden paths (like .git/ or .journal-clerk-rules.md).
 */
export function parseRepoStructure(filePaths = []) {
  const dailyEntries = [];
  const inboxCaptures = [];
  const rootNotes = [];
  const folderNotes = {};
  const skipped = [];

  for (const raw of filePaths) {
    const info = classifyRepoFile(raw);
    if (info.kind === "unsupported") {
      skipped.push(info.path);
      continue;
    }
    if (!info.path.toLowerCase().endsWith(".md")) {
      skipped.push(info.path);
      continue;
    }
    if (info.kind === "daily-entry") {
      dailyEntries.push(info);
    } else if (info.kind === "inbox-capture") {
      inboxCaptures.push(info);
    } else if (info.kind === "root-note") {
      rootNotes.push(info);
    } else {
      if (!folderNotes[info.folder]) folderNotes[info.folder] = [];
      folderNotes[info.folder].push(info);
    }
  }

  dailyEntries.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  inboxCaptures.sort((a, b) => b.path.localeCompare(a.path));
  rootNotes.sort((a, b) => a.path.localeCompare(b.path));
  for (const key of Object.keys(folderNotes)) {
    folderNotes[key].sort((a, b) => a.path.localeCompare(b.path));
  }

  return { dailyEntries, inboxCaptures, rootNotes, folderNotes, skipped };
}

/**
 * Build one hierarchical tree from flat Markdown file paths and folder paths.
 * Folders are created implicitly for file ancestors, empty folders are kept,
 * hidden/unsafe paths are ignored, and each folder carries a recursive file count.
 */
export function buildRepoTree(filePaths = [], folderPaths = []) {
  const root = { type: "root", name: "", path: "", children: [], fileCount: 0 };
  const folders = new Map([["", root]]);

  function ensureFolder(rawPath) {
    const safe = normalizeSafeRelativePath(rawPath);
    if (!safe) return root;
    const existing = folders.get(safe);
    if (existing) return existing;
    const parts = safe.split("/");
    const name = parts.pop();
    const parent = ensureFolder(parts.join("/"));
    const node = { type: "folder", name, path: safe, children: [], fileCount: 0 };
    parent.children.push(node);
    folders.set(safe, node);
    return node;
  }

  for (const raw of folderPaths) {
    ensureFolder(raw);
  }

  for (const raw of filePaths) {
    const safe = normalizeSafeRelativePath(raw);
    if (!safe || !safe.toLowerCase().endsWith(".md")) continue;
    const parts = safe.split("/");
    const name = parts.pop();
    const parent = ensureFolder(parts.join("/"));
    if (parent.children.some((child) => child.type === "file" && child.path === safe)) continue;
    parent.children.push({ type: "file", name, path: safe });
  }

  function sortAndCount(node) {
    node.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    });
    let count = 0;
    for (const child of node.children) {
      if (child.type === "file") count += 1;
      else {
        sortAndCount(child);
        count += child.fileCount;
      }
    }
    node.fileCount = count;
  }
  sortAndCount(root);
  return root;
}

/**
 * Derive a human-readable display label from a file's path and optional
 * content without modifying the file or injecting metadata.
 */
export function deriveDisplayLabel(relPath, content = "") {
  const safe = normalizeSafeRelativePath(relPath) || String(relPath || "");
  const info = classifyRepoFile(safe);
  const text = typeof content === "string" ? content : "";
  const withoutFences = text.replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, "");

  const headingMatch = withoutFences.match(/^#{1,6}\s+(.+)$/m);
  if (headingMatch) return headingMatch[1].trim();

  if (info.kind === "daily-entry") return info.dateKey;

  const base = safe.split("/").pop() || safe;
  return base.replace(/\.md$/i, "") || safe;
}

/**
 * Build a slug suitable for quick-capture Markdown filenames.
 */
export function slugifyCaptureTitle(title = "") {
  const slug = String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "capture";
}

/**
 * Build a deterministic quick-capture path under inbox/YYYY/MM/DD/.
 */
export function toQuickCapturePath(title = "", input = new Date(), stamp = "") {
  const date = input instanceof Date ? input : new Date(Number(input) || Date.now());
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  const suffix = stamp ? `-${slugifyCaptureTitle(stamp)}` : `-${hh}${mm}${ss}`;
  return `inbox/${year}/${month}/${day}/${year}-${month}-${day}${suffix}-${slugifyCaptureTitle(title)}.md`;
}

/**
 * Detect whether a file changed externally compared to the last read baseline.
 * Never returns true when both hash and metadata match exactly.
 */
export function detectExternalConflict(baseline, current) {
  if (!baseline || !current) return false;
  if (baseline.hash && current.hash) {
    return baseline.hash !== current.hash;
  }
  if (typeof baseline.size === "number" && typeof current.size === "number" &&
      baseline.size !== current.size) {
    return true;
  }
  if (typeof baseline.mtimeMs === "number" && typeof current.mtimeMs === "number" &&
      baseline.mtimeMs !== current.mtimeMs) {
    return true;
  }
  return false;
}

/**
 * Compare two text buffers for exact byte/code-unit equality (including LF vs
 * CRLF and trailing-newline state) so unchanged files are never rewritten.
 */
export function shouldSkipWrite(originalContent, nextContent) {
  return typeof originalContent === "string" &&
    typeof nextContent === "string" &&
    originalContent === nextContent;
}
