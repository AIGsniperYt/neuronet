// tests/topics.mjs — pure topic and manual revision helpers. No IndexedDB.
import {
  activeTopicsForSubject,
  countNeverRevised,
  filterTopics,
  filterTopicsBySubjectSelection,
  formatLatestRevisionLabel,
  formatRevisionDateLabel,
  getTopicsView,
  groupTopicsBySubject,
  latestRevision,
  normalizeLocalDateKey,
  normalizeRevision,
  normalizeRevisionSource,
  normalizeTopic,
  normalizeTopicTitle,
  recordTopicRevision,
  revisionCount,
  revisionSourceLabel,
  sortTopics,
  toDateKey,
  topicRevisionHistory,
  topicSubjectLabel,
  resolveLinkedTopicTitle
} from "../src/tools/topicsModel.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

export async function run() {
  const today = "2026-11-11";
  const t0 = Date.parse("2026-11-10T09:00:00Z");
  const t1 = Date.parse("2026-11-11T09:00:00Z");
  const t2 = Date.parse("2026-11-12T09:00:00Z");

  // ---- Dates and titles
  eq("local date key from Date", toDateKey(new Date(2026, 10, 11, 12)), today);
  eq("valid date key is kept", normalizeLocalDateKey("2026-11-11"), today);
  eq("impossible calendar date is rejected", normalizeLocalDateKey("2026-02-30"), "");
  eq("non-padded date is rejected", normalizeLocalDateKey("2026-2-1"), "");
  eq("topic title trims and collapses whitespace", normalizeTopicTitle("  Cell   biology  "), "Cell biology");
  eq("topic title is capped", normalizeTopicTitle("a".repeat(250)).length, 200);

  // ---- Revision source and normalization
  eq("external source normalizes", normalizeRevisionSource(" External "), "external");
  eq("unknown source defaults to self", normalizeRevisionSource("automatic"), "self");
  eq("self source label", revisionSourceLabel("self"), "Self study");
  eq("external source label", revisionSourceLabel("external"), "External revision");

  const revision = normalizeRevision({
    id: "r1",
    dateKey: "2026-11-10",
    recordedAt: t0,
    source: "external"
  }, { now: t1 });
  eq("revision keeps id/date/recordedAt/source", revision, {
    id: "r1",
    dateKey: "2026-11-10",
    recordedAt: t0,
    source: "external"
  });
  const derived = normalizeRevision({ recordedAt: t0, source: "self" }, { now: t1, createId: () => "r2" });
  eq("missing dateKey derives from recordedAt", derived.dateKey, toDateKey(t0));
  eq("missing revision id is generated", derived.id, "r2");
  check("undated revision is dropped", normalizeRevision({ source: "self" }, { now: t1 }) === null);

  // ---- Topic normalization
  const created = normalizeTopic({ title: "  Cell   biology  ", subject: " Biology (A-Level) " }, { now: t0, createId: () => "topic-1" });
  eq("new topic shape defaults", {
    id: created.id,
    type: created.type,
    title: created.title,
    subject: created.subject,
    subjectId: created.subjectId,
    archivedAt: created.archivedAt,
    revisions: created.revisions,
    createdAt: created.createdAt,
    updatedAt: created.updatedAt
  }, {
    id: "topic-1",
    type: "topic",
    title: "Cell biology",
    subject: "Biology (A-Level)",
    subjectId: "",
    archivedAt: null,
    revisions: [],
    createdAt: t0,
    updatedAt: t0
  });

  const legacy = normalizeTopic({
    id: "legacy-1",
    title: "Ecosystems",
    createdAt: t1,
    updatedAt: t0,
    archivedAt: 123,
    revisions: [
      { id: "old-1", dateKey: "2026-11-09", recordedAt: t0, source: "external" },
      { id: "bad" },
      "not-a-revision"
    ]
  }, { now: t2 });
  eq("normalize keeps existing id", legacy.id, "legacy-1");
  eq("normalize keeps valid history and drops junk", legacy.revisions.length, 1);
  eq("normalize preserves external source", legacy.revisions[0].source, "external");
  eq("updatedAt never regresses below createdAt", legacy.updatedAt, t1);
  eq("archivedAt is preserved", legacy.archivedAt, 123);

  // ---- Recording manual revisions
  const base = normalizeTopic({ id: "t1", title: "Cells", subject: "Biology" }, { now: t0 });
  const withExternal = recordTopicRevision(base, {
    id: "rev-1",
    dateKey: "2026-11-10",
    source: "external"
  }, { now: t1, todayKey: today, createId: () => "rev-1" });
  eq("recording appends one revision", withExternal.revisions.length, 1);
  eq("recorded revision keeps chosen date and source", {
    dateKey: withExternal.revisions[0].dateKey,
    source: withExternal.revisions[0].source,
    recordedAt: withExternal.revisions[0].recordedAt
  }, { dateKey: "2026-11-10", source: "external", recordedAt: t1 });
  eq("recording advances updatedAt", withExternal.updatedAt, t1);
  eq("recording does not mutate the input topic", base.revisions.length, 0);

  const withToday = recordTopicRevision(withExternal, { source: "self" }, { now: t2, todayKey: today, createId: () => "rev-2" });
  eq("default revision date uses todayKey", withToday.revisions[1].dateKey, today);
  eq("history is preserved on append", withToday.revisions.map((r) => r.id), ["rev-1", "rev-2"]);
  eq("revision count counts history", revisionCount(withToday), 2);

  const invalidAppend = recordTopicRevision(withToday, { dateKey: "2026-02-30", source: "self" }, { now: t2, todayKey: today });
  eq("invalid revision date adds no history", invalidAppend.revisions.length, 2);
  eq("invalid revision date keeps updatedAt", invalidAppend.updatedAt, withToday.updatedAt);

  const outOfOrder = recordTopicRevision(withToday, {
    id: "rev-older",
    dateKey: "2026-11-01",
    source: "self"
  }, { now: t2, todayKey: today });
  eq("latest revision is by date, not append order", latestRevision(outOfOrder).dateKey, today);
  eq("revision count includes older appended entry", revisionCount(outOfOrder), 3);

  const tieLater = recordTopicRevision(withExternal, {
    id: "rev-tie",
    dateKey: "2026-11-10",
    source: "self"
  }, { now: t2, todayKey: today });
  eq("same-day tie picks the later recorded revision", latestRevision(tieLater).id, "rev-tie");

  // ---- Labels
  eq("empty date label is never revised", formatRevisionDateLabel("", today), "Never revised");
  eq("empty topic label is never revised", formatRevisionDateLabel({ revisions: [] }, today), "Never revised");
  eq("today label", formatRevisionDateLabel(today, today), "Today");
  eq("yesterday label", formatRevisionDateLabel("2026-11-10", today), "Yesterday");
  check("older date gets a readable date", /2025/.test(formatRevisionDateLabel("2025-03-02", today)));
  eq("latest revision label today", formatLatestRevisionLabel(withToday, today), "Last revised Today");
  eq("latest revision label never", formatLatestRevisionLabel(base, today), "Never revised");

  // ---- Filtering, ordering and grouping
  const mathTopic = normalizeTopic({ id: "m1", title: "Integration", subject: "Maths", subjectId: "s3", createdAt: t0 }, { now: t0 });
  const bioTopic = normalizeTopic({ id: "b1", title: "Cells", subject: "Biology (A-Level)", subjectId: "s1", createdAt: t1 }, { now: t1 });
  const bioGcseTopic = normalizeTopic({ id: "b2", title: "Ecosystems", subject: "Biology (GCSE)", subjectId: "s2", createdAt: t1 }, { now: t1 });
  const unassigned = normalizeTopic({ id: "u1", title: "Study skills", createdAt: t0 }, { now: t0 });
  const archived = normalizeTopic({ id: "a1", title: "Old topic", subject: "Maths", subjectId: "s3", archivedAt: t1, createdAt: t0 }, { now: t0 });
  const subjects = [
    { id: "s1", name: "Biology", level: "A-Level", key: "Biology (A-Level)", order: 0 },
    { id: "s2", name: "Biology", level: "GCSE", key: "Biology (GCSE)", order: 1 },
    { id: "s3", name: "Maths", level: "", key: "Maths", order: 0 }
  ];
  const all = [mathTopic, bioTopic, bioGcseTopic, unassigned, archived];

  eq("archived topics are hidden by default", filterTopics(all).map((t) => t.id), ["m1", "b1", "b2", "u1"]);
  eq("archived topics can be included", filterTopics(all, { includeArchived: true }).length, 5);
  eq("filter by subject key", filterTopics(all, { subject: "Maths" }).map((t) => t.id), ["m1"]);
  eq("filter by subjectId", filterTopics(all, { subjectId: "s2" }).map((t) => t.id), ["b2"]);
  eq("unassigned filter uses empty subject", filterTopics(all, { subject: "" }).map((t) => t.id), ["u1"]);
  eq("never-revised count ignores archived", countNeverRevised(all), 4);

  eq("topics sort alphabetically case-insensitively", sortTopics([
    { id: "z", title: "zoology" },
    { id: "a", title: "Algebra" },
    { id: "b", title: "algebra" }
  ]).map((t) => t.id), ["a", "b", "z"]);

  const groups = groupTopicsBySubject(all, subjects);
  eq("groups follow canonical subject order with unassigned last", groups.map((g) => g.label), [
    "Biology · A-Level",
    "Biology · GCSE",
    "Maths",
    "No subject"
  ]);
  eq("group counts", groups.map((g) => g.count), [1, 1, 1, 1]);
  eq("topics within a group stay alphabetical", groupTopicsBySubject([
    ...all,
    normalizeTopic({ id: "m2", title: "Algebra", subject: "Maths", subjectId: "s3" }, { now: t0 })
  ], subjects).find((g) => g.label === "Maths").topics.map((t) => t.title), ["Algebra", "Integration"]);

  const withArchivedGroups = groupTopicsBySubject(all, subjects, { includeArchived: true });
  eq("archived topics are shown on request", withArchivedGroups.find((g) => g.label === "Maths").count, 2);
  const unknownGroup = groupTopicsBySubject([
    normalizeTopic({ id: "h1", title: "Tudors", subject: "History" }, { now: t0 })
  ], subjects);
  eq("topics with an unknown subject key remain visible", unknownGroup.map((g) => g.label), ["History"]);

  // ---- View sorting / filtering (toolbar)
  const sBio = { id: "s1", name: "Biology", level: "A-Level", key: "Biology (A-Level)", order: 0 };
  const sMath = { id: "s2", name: "Maths", level: "", key: "Maths", order: 1 };
  const subjList = [sBio, sMath];
  const neverA = normalizeTopic({ id: "n1", title: "Zeta topic", subject: sBio.key, subjectId: sBio.id, createdAt: t0 }, { now: t0 });
  const neverB = normalizeTopic({ id: "n2", title: "Alpha topic", subject: sMath.key, subjectId: sMath.id, createdAt: t0 }, { now: t0 });
  const revOld = recordTopicRevision(
    normalizeTopic({ id: "r-old", title: "Cells", subject: sBio.key, subjectId: sBio.id, createdAt: t0 }, { now: t0 }),
    { id: "rev-old", dateKey: "2026-11-01", recordedAt: t0, source: "self" },
    { now: t0, todayKey: today }
  );
  const revMid = recordTopicRevision(
    normalizeTopic({ id: "r-mid", title: "DNA", subject: sBio.key, subjectId: sBio.id, createdAt: t0 }, { now: t0 }),
    { id: "rev-mid", dateKey: "2026-11-05", recordedAt: t0 + 10, source: "external" },
    { now: t0, todayKey: today }
  );
  const revNew = recordTopicRevision(
    normalizeTopic({ id: "r-new", title: "Algebra", subject: sMath.key, subjectId: sMath.id, createdAt: t0 }, { now: t0 }),
    { id: "rev-new", dateKey: "2026-11-10", recordedAt: t1, source: "self" },
    { now: t1, todayKey: today }
  );
  const archivedRev = { ...revMid, id: "r-arch", title: "Archived DNA", archivedAt: t1 };
  const viewTopics = [neverA, revNew, neverB, revOld, revMid, archivedRev];

  const allView = getTopicsView(viewTopics, subjList, { view: "all", subjectSelection: "all", includeArchived: false });
  eq("all view is grouped", allView.kind, "grouped");
  eq("all view follows subject order with counts", allView.groups.map((g) => [g.label, g.count]), [["Biology · A-Level", 3], ["Maths", 2]]);
  eq("all view hides archived", allView.totalVisible, 5);
  eq("all view never-revised count reflects visible set", allView.neverRevised, 2);

  const oldestView = getTopicsView(viewTopics, subjList, { view: "oldest", subjectSelection: "all", includeArchived: false });
  eq("oldest view is flat", oldestView.kind, "flat");
  eq("oldest view puts never-revised first alphabetically, then oldest revision date", oldestView.topics.map((t) => t.id), ["n2", "n1", "r-old", "r-mid", "r-new"]);

  const recentView = getTopicsView(viewTopics, subjList, { view: "recent", subjectSelection: "all", includeArchived: false });
  eq("recent view excludes never-revised", recentView.topics.every((t) => revisionCount(t) > 0), true);
  eq("recent view sorts newest first with tie-break", recentView.topics.map((t) => t.id), ["r-new", "r-mid", "r-old"]);

  const neverView = getTopicsView(viewTopics, subjList, { view: "never", subjectSelection: "all", includeArchived: false });
  eq("never view is grouped", neverView.kind, "grouped");
  eq("never view contains only zero-revision topics", neverView.groups.flatMap((g) => g.topics).map((t) => t.id).sort(), ["n1", "n2"]);
  eq("never view groups by subject", neverView.groups.map((g) => g.label), ["Biology · A-Level", "Maths"]);

  const recentNoArchived = getTopicsView([archivedRev], subjList, { view: "recent", subjectSelection: "all", includeArchived: false });
  eq("archived hidden from recent view by default", recentNoArchived.topics.length, 0);
  const recentWithArchived = getTopicsView([archivedRev], subjList, { view: "recent", subjectSelection: "all", includeArchived: true });
  eq("archived shown in recent view when enabled", recentWithArchived.topics.map((t) => t.id), ["r-arch"]);

  const subjectFilterBio = getTopicsView(viewTopics, subjList, { view: "all", subjectSelection: `subject:${sBio.id}`, includeArchived: false });
  eq("subject filter applies to all view", subjectFilterBio.groups.flatMap((g) => g.topics).map((t) => t.id).sort(), ["n1", "r-mid", "r-old"]);
  const subjectFilterBioOldest = getTopicsView(viewTopics, subjList, { view: "oldest", subjectSelection: `subject:${sBio.id}`, includeArchived: false });
  eq("subject filter applies to oldest view", subjectFilterBioOldest.topics.map((t) => t.id), ["n1", "r-old", "r-mid"]);
  const subjectFilterBioRecent = getTopicsView(viewTopics, subjList, { view: "recent", subjectSelection: `subject:${sBio.id}`, includeArchived: false });
  eq("subject filter applies to recent view", subjectFilterBioRecent.topics.map((t) => t.id), ["r-mid", "r-old"]);
  const subjectFilterBioNever = getTopicsView(viewTopics, subjList, { view: "never", subjectSelection: `subject:${sBio.id}`, includeArchived: false });
  eq("subject filter applies to never view", subjectFilterBioNever.groups.flatMap((g) => g.topics).map((t) => t.id), ["n1"]);

  const unassignedTopic = normalizeTopic({ id: "u2", title: "Loose topic", subject: "", subjectId: "", createdAt: t0 }, { now: t0 });
  const noSubjectFilter = getTopicsView([neverA, unassignedTopic], subjList, { view: "all", subjectSelection: "unassigned", includeArchived: false });
  eq("no-subject filter shows only unassigned", noSubjectFilter.groups.flatMap((g) => g.topics).map((t) => t.id), ["u2"]);

  eq("subject filter selection keeps unknown subjects visible under all", filterTopicsBySubjectSelection([
    normalizeTopic({ id: "h1x", title: "Tudors", subject: "History" }, { now: t0 })
  ], "all").map((t) => t.id), ["h1x"]);
  eq("subject filter selection by key handles stale key", filterTopicsBySubjectSelection([
    normalizeTopic({ id: "h2x", title: "Tudors", subject: "History" }, { now: t0 })
  ], "key:History").map((t) => t.id), ["h2x"]);

  const recentEmpty = getTopicsView([neverA, neverB], subjList, { view: "recent", subjectSelection: "all", includeArchived: false });
  eq("recent view empty when no revisions match", recentEmpty.topics.length, 0);
  const neverEmpty = getTopicsView([revOld], subjList, { view: "never", subjectSelection: "all", includeArchived: false });
  eq("never view empty when all revised", neverEmpty.groups.length, 0);

  // ---- Per-view shown counts (meta inputs)
  eq("recent shown count excludes never-revised rows", recentView.shownCount, 3);
  eq("recent shown never-revised count is zero", recentView.shownNeverRevised, 0);
  eq("recent keeps visible set count for context", recentView.totalVisible, 5);
  const recentFilteredNone = getTopicsView([neverB, revOld], subjList, { view: "recent", subjectSelection: `subject:${sMath.id}`, includeArchived: false });
  eq("recent filtered to no revised topics shows zero", recentFilteredNone.shownCount, 0);
  eq("recent filtered to no revised topics still has store topics", recentFilteredNone.storeCount > 0, true);
  eq("recent filtered to no revised topics still has visible matching topic", recentFilteredNone.totalVisible, 1);
  const neverFilteredNone = getTopicsView([revOld, revMid, neverB], subjList, { view: "never", subjectSelection: `subject:${sBio.id}`, includeArchived: false });
  eq("never filtered to none shows zero", neverFilteredNone.shownCount, 0);
  eq("never filtered to none store has topics", neverFilteredNone.storeCount > 0, true);
  const archivedOnly = getTopicsView([archivedRev], subjList, { view: "all", subjectSelection: "all", includeArchived: false });
  eq("archived-only hidden shows zero shown", archivedOnly.shownCount, 0);
  eq("archived-only hidden store has topics", archivedOnly.storeCount, 1);
  const oldestViewCounts = getTopicsView(viewTopics, subjList, { view: "oldest", subjectSelection: "all", includeArchived: false });
  eq("oldest shown count matches visible set", oldestViewCounts.shownCount, 5);
  eq("oldest shown never-revised count", oldestViewCounts.shownNeverRevised, 2);

  // ---- Revision history ordering / labels
  const historyTopic = normalizeTopic({
    id: "hist1",
    title: "History topic",
    revisions: [
      { id: "h-a", dateKey: "2026-11-01", recordedAt: t0, source: "self" },
      { id: "h-b", dateKey: "2026-11-10", recordedAt: t1, source: "external" },
      { id: "h-c", dateKey: "2026-11-05", recordedAt: t0 + 5, source: "self" }
    ]
  }, { now: t1 });
  eq("revision history is newest first", topicRevisionHistory(historyTopic).map((r) => r.id), ["h-b", "h-c", "h-a"]);
  eq("empty revision history is empty array", topicRevisionHistory({ revisions: [] }), []);
  eq("topic subject label uses canonical record", topicSubjectLabel({ subject: sBio.key, subjectId: sBio.id }, subjList), "Biology · A-Level");
  eq("topic subject label falls back safely", topicSubjectLabel({ subject: "History", subjectId: "" }, subjList), "History");
  eq("topic subject label defaults to No subject", topicSubjectLabel({ subject: "", subjectId: "" }, subjList), "No subject");

  // ---- Active topics for subject (Memory deck linking)
  const tBio1 = normalizeTopic({ id: "tb1", title: "Cells", subject: sBio.key, subjectId: sBio.id, createdAt: t0 }, { now: t0 });
  const tBio2 = normalizeTopic({ id: "tb2", title: "DNA", subject: sBio.key, subjectId: sBio.id, createdAt: t0 + 1 }, { now: t0 });
  const tBioArchived = normalizeTopic({ id: "tb-arch", title: "Old cells", subject: sBio.key, subjectId: sBio.id, archivedAt: t1, createdAt: t0 }, { now: t0 });
  const tMath = normalizeTopic({ id: "tm1", title: "Algebra", subject: sMath.key, subjectId: sMath.id, createdAt: t0 }, { now: t0 });
  const tNoId = normalizeTopic({ id: "t-legacy", title: "Legacy bio", subject: sBio.key, subjectId: "", createdAt: t0 }, { now: t0 });
  const tStaleKey = normalizeTopic({ id: "t-stale", title: "Stale key bio", subject: "biology (a-level)", subjectId: "", createdAt: t0 }, { now: t0 });
  const deckTopics = [tBio1, tMath, tBioArchived, tNoId, tBio2, tStaleKey];

  eq("activeTopicsForSubject matches subject identity (subjectId + legacy key fallback)", activeTopicsForSubject(deckTopics, { subjectId: sBio.id, subjectKey: sBio.key }).map((t) => t.id), ["tb1", "tb2", "t-legacy", "t-stale"]);
  eq("activeTopicsForSubject excludes archived", activeTopicsForSubject(deckTopics, { subjectId: sBio.id, subjectKey: sBio.key }).some((t) => t.id === "tb-arch"), false);
  eq("activeTopicsForSubject excludes other subjects", activeTopicsForSubject(deckTopics, { subjectId: sMath.id, subjectKey: sMath.key }).map((t) => t.id), ["tm1"]);
  eq("activeTopicsForSubject falls back to key when no subjectId", activeTopicsForSubject(deckTopics, { subjectId: "", subjectKey: sBio.key }).map((t) => t.id), ["tb1", "tb2", "t-legacy", "t-stale"]);
  eq("activeTopicsForSubject empty subject returns empty", activeTopicsForSubject(deckTopics, { subjectId: "", subjectKey: "" }), []);
  eq("activeTopicsForSubject missing inputs safe", activeTopicsForSubject(null, {}), []);

  // ---- Resolve linked topic title (deck row display / form safety)
  eq("resolveLinkedTopicTitle returns title for active topic", resolveLinkedTopicTitle(deckTopics, "tb1"), "Cells");
  eq("resolveLinkedTopicTitle returns empty for archived topic", resolveLinkedTopicTitle(deckTopics, "tb-arch"), "");
  eq("resolveLinkedTopicTitle returns empty for missing topic", resolveLinkedTopicTitle(deckTopics, "missing"), "");
  eq("resolveLinkedTopicTitle returns empty for blank id", resolveLinkedTopicTitle(deckTopics, ""), "");
  eq("resolveLinkedTopicTitle returns empty for null inputs", resolveLinkedTopicTitle(null, null), "");

  return { passed, failed };
}
