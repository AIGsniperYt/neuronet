// tests/journal-repo.test.mjs
// Pure unit tests for src/tools/journalRepo.js using synthetic paths/content
// matching the real journal repository shape (never touches ~/Documents/journal).

import {
  HOME_ONBOARDING_COPY,
  buildRepoTree,
  classifyRepoFile,
  deriveDisplayLabel,
  detectExternalConflict,
  isSafeRelativePath,
  normalizeSafeRelativePath,
  parseRepoStructure,
  shouldSkipWrite,
  slugifyCaptureTitle,
  toDailyEntryPath,
  toQuickCapturePath
} from "../src/tools/journalRepo.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) =>
  check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

export async function run() {
  // --- Path confinement & safety policy ---
  eq("normalizes clean daily entry path", normalizeSafeRelativePath("entries/2026/12/2026-12-31.md"), "entries/2026/12/2026-12-31.md");
  eq("normalizes leading ./", normalizeSafeRelativePath("./entries/2027/01/2027-01-01.md"), "entries/2027/01/2027-01-01.md");
  eq("rejects parent traversal", normalizeSafeRelativePath("../secret.md"), null);
  eq("rejects nested traversal", normalizeSafeRelativePath("entries/../../etc/passwd"), null);
  eq("rejects absolute unix path", normalizeSafeRelativePath("/home/user/journal/a.md"), null);
  eq("rejects windows drive path", normalizeSafeRelativePath("C:/Users/a.md"), null);
  eq("rejects backslash path", normalizeSafeRelativePath("entries\\2026\\a.md"), null);
  eq("rejects null byte", normalizeSafeRelativePath("entries/a\0b.md"), null);
  eq("rejects .git directory", normalizeSafeRelativePath(".git/config"), null);
  eq("rejects nested .git directory", normalizeSafeRelativePath("sub/.git/HEAD"), null);
  eq("rejects .journal-clerk-rules.md by default", normalizeSafeRelativePath(".journal-clerk-rules.md"), null);
  eq("isSafeRelativePath false for empty", isSafeRelativePath(""), false);

  // --- Daily entry path generation ---
  eq("toDailyEntryPath from YYYY-MM-DD", toDailyEntryPath("2027-01-01"), "entries/2027/01/2027-01-01.md");
  eq("toDailyEntryPath from Date", toDailyEntryPath(new Date(2026, 10, 4, 12, 0, 0)), "entries/2026/11/2026-11-04.md");

  // --- Classification matching real repo layout ---
  eq("classifies daily entry", classifyRepoFile("entries/2026/11/2026-11-04.md").kind, "daily-entry");
  eq("rejects mismatched daily entry year/month", classifyRepoFile("entries/2026/11/2026-12-04.md").kind, "unsupported");
  eq("classifies vms log as folder-note (not daily)", classifyRepoFile("vms/12-11-2026-cardiology.md"), {
    kind: "folder-note",
    path: "vms/12-11-2026-cardiology.md",
    folder: "vms"
  });
  eq("classifies badminton_club log as folder-note", classifyRepoFile("badminton_club/10-12-2026.md").folder, "badminton_club");
  eq("classifies root note", classifyRepoFile("INDEX.md"), { kind: "root-note", path: "INDEX.md" });
  eq("classifies inbox capture", classifyRepoFile("inbox/2027/01/01/note.md").kind, "inbox-capture");
  eq("classifies logs/inbox capture", classifyRepoFile("logs/inbox/2026/12/11/note.md").kind, "inbox-capture");

  // --- Hierarchical repository tree ---
  const tree = buildRepoTree([
    "entries/2027/01/2027-01-02.md",
    "entries/2027/01/2027-01-01.md",
    "badminton_club/10-12-2026.md",
    "INDEX.md",
    ".git/HEAD",
    "assets/diagram.png"
  ], [
    "entries/2027/01",
    "badminton_club",
    "logs/inbox/2026/12/11",
    "empty_folder"
  ]);
  eq("tree root sorts folders before files", tree.children.map((n) => `${n.type}:${n.name}`), [
    "folder:badminton_club",
    "folder:empty_folder",
    "folder:entries",
    "folder:logs",
    "file:INDEX.md"
  ]);
  const entriesNode = tree.children.find((n) => n.path === "entries");
  eq("tree nests folders by path hierarchy", entriesNode.children.map((n) => n.path), ["entries/2027"]);
  eq("tree nests year and month folders", entriesNode.children[0].children.map((n) => n.path), ["entries/2027/01"]);
  eq("tree keeps files under their month folder", entriesNode.children[0].children[0].children.map((n) => n.path), [
    "entries/2027/01/2027-01-01.md",
    "entries/2027/01/2027-01-02.md"
  ]);
  eq("tree keeps empty nested folders", tree.children.find((n) => n.path === "logs").children[0].children[0].children[0].children[0].path, "logs/inbox/2026/12/11");
  eq("tree counts recursive files per folder", entriesNode.fileCount, 2);
  eq("tree ignores hidden and non-markdown paths", tree.fileCount, 4);

  // --- Full synthetic repo parse ---
  const structure = parseRepoStructure([
    "README.md",
    "INDEX.md",
    "frameworks.md",
    ".journal-clerk-rules.md",
    ".git/HEAD",
    "entries/2026/11/2026-11-04.md",
    "entries/2026/12/2026-12-31.md",
    "entries/2027/01/2027-01-01.md",
    "vms/05-12-2026-gp.md",
    "badminton_club/07-12-2026.md",
    "inbox/2027/01/01/capture.md",
    "assets/diagram.png"
  ]);
  eq("daily entries sorted newest first", structure.dailyEntries.map((e) => e.dateKey), [
    "2027-01-01",
    "2026-12-31",
    "2026-11-04"
  ]);
  eq("root notes separate from daily", structure.rootNotes.map((e) => e.path), [
    "frameworks.md",
    "INDEX.md",
    "README.md"
  ]);
  eq("vms kept in folderNotes", structure.folderNotes.vms.map((e) => e.path), ["vms/05-12-2026-gp.md"]);
  eq("badminton_club kept in folderNotes", structure.folderNotes.badminton_club.map((e) => e.path), ["badminton_club/07-12-2026.md"]);
  eq("inbox captures isolated", structure.inboxCaptures.map((e) => e.path), ["inbox/2027/01/01/capture.md"]);
  eq("skipped hidden, .git, and non-md", structure.skipped, [".journal-clerk-rules.md", ".git/HEAD", "assets/diagram.png"]);

  // --- Display labels without mutating files ---
  eq("label uses first markdown heading", deriveDisplayLabel("entries/2026/11/2026-11-04.md", "## Time management\n\nBody"), "Time management");
  eq("label ignores headings inside fenced code blocks", deriveDisplayLabel("entries/2026/11/2026-11-04.md", "```bash\n# comment\n```\n\n## Real heading"), "Real heading");
  eq("label falls back to dateKey for empty placeholder", deriveDisplayLabel("entries/2027/01/2027-01-01.md", ""), "2027-01-01");
  eq("label strips .md for root notes", deriveDisplayLabel("frameworks.md", "No heading here"), "frameworks");

  // --- Quick capture path ---
  eq("slugifyCaptureTitle cleans text", slugifyCaptureTitle("VMS: Cardiology Talk!"), "vms-cardiology-talk");
  eq("slugifyCaptureTitle fallback", slugifyCaptureTitle("!!!"), "capture");
  eq("toQuickCapturePath deterministic", toQuickCapturePath("Quick thought", new Date(2027, 0, 1, 9, 5, 3), "abc"), "inbox/2027/01/01/2027-01-01-abc-quick-thought.md");

  // --- Lossless byte-equality & conflict detection ---
  check("shouldSkipWrite true for identical text without trailing newline", shouldSkipWrite("line1\nline2", "line1\nline2"));
  check("shouldSkipWrite false when trailing newline differs", !shouldSkipWrite("line1\nline2", "line1\nline2\n"));
  check("shouldSkipWrite false when CRLF vs LF differs", !shouldSkipWrite("a\nb", "a\r\nb"));

  check("no conflict when hash matches", !detectExternalConflict({ hash: "abc", mtimeMs: 1, size: 10 }, { hash: "abc", mtimeMs: 2, size: 10 }));
  check("conflict when hash differs", detectExternalConflict({ hash: "abc" }, { hash: "def" }));
  check("conflict when size differs without hash", detectExternalConflict({ size: 10, mtimeMs: 1 }, { size: 12, mtimeMs: 1 }));
  check("conflict when mtime differs without hash", detectExternalConflict({ size: 10, mtimeMs: 1 }, { size: 10, mtimeMs: 2 }));
  check("no conflict without baseline", !detectExternalConflict(null, { hash: "def" }));

  // --- Onboarding copy sanity ---
  check("onboarding copy has title, summary, and bullets", !!HOME_ONBOARDING_COPY.title && !!HOME_ONBOARDING_COPY.summary && HOME_ONBOARDING_COPY.bullets.length >= 3);

  return { passed, failed };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await run();
  console.log(`\n${res.passed} passed, ${res.failed} failed`);
  process.exit(res.failed ? 1 : 0);
}
