// tests/topics.mjs — pure topic and manual revision helpers. No IndexedDB.
import {
  activeTopicsForSubject,
  appendTopicMaintenanceRevision,
  countNeverRevised,
  filterTopicIdsForSubject,
  filterTopics,
  filterTopicsBySubjectSelection,
  formatLatestRevisionLabel,
  formatRevisionDateLabel,
  getTopicsView,
  groupTopicsBySubject,
  latestRevision,
  MAX_LINKED_TOPIC_IDS,
  normalizeLocalDateKey,
  normalizeRevision,
  normalizeRevisionOrigin,
  normalizeTopic,
  normalizeTopicIds,
  normalizeTopicTitle,
  recordTopicRevision,
  removeTopicMaintenanceActivity,
  resolveLinkedTopics,
  revisionCount,
  sortTopics,
  summarizeTopicEvidence,
  toDateKey,
  topicHasMaintenanceActivity,
  topicRevisionHistory,
  topicSubjectLabel,
  topicsForAssociationScope,
  resolveLinkedTopicTitle,
  resolveTopicSubjectNode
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

  // ---- Revision normalization (source label removed; revisions are manual date records)
  const revision = normalizeRevision({
    id: "r1",
    dateKey: "2026-11-10",
    recordedAt: t0,
    source: "external"
  }, { now: t1 });
  eq("revision keeps id/date/recordedAt (legacy source ignored)", revision, {
    id: "r1",
    dateKey: "2026-11-10",
    recordedAt: t0
  });
  const derived = normalizeRevision({ recordedAt: t0 }, { now: t1, createId: () => "r2" });
  eq("missing dateKey derives from recordedAt", derived.dateKey, toDateKey(t0));
  eq("missing revision id is generated", derived.id, "r2");
  check("undated revision is dropped", normalizeRevision({}, { now: t1 }) === null);

  // ---- Topic normalization
  const created = normalizeTopic({ title: "  Cell   biology  ", subject: " Biology (A-Level) " }, { now: t0, createId: () => "topic-1" });
  eq("new topic shape defaults", {
    id: created.id,
    type: created.type,
    title: created.title,
    subject: created.subject,
    subjectId: created.subjectId,
    revisions: created.revisions,
    createdAt: created.createdAt,
    updatedAt: created.updatedAt
  }, {
    id: "topic-1",
    type: "topic",
    title: "Cell biology",
    subject: "Biology (A-Level)",
    subjectId: "",
    revisions: [],
    createdAt: t0,
    updatedAt: t0
  });

  const legacy = normalizeTopic({
    id: "legacy-1",
    title: "Ecosystems",
    createdAt: t1,
    updatedAt: t0,
    revisions: [
      { id: "old-1", dateKey: "2026-11-09", recordedAt: t0, source: "external" },
      { id: "bad" },
      "not-a-revision"
    ]
  }, { now: t2 });
  eq("normalize keeps existing id", legacy.id, "legacy-1");
  eq("normalize keeps valid history and drops junk", legacy.revisions.length, 1);
  eq("updatedAt never regresses below createdAt", legacy.updatedAt, t1);
  check("legacy archivedAt is dropped", !("archivedAt" in legacy));

  // ---- Recording manual revisions
  const base = normalizeTopic({ id: "t1", title: "Cells", subject: "Biology" }, { now: t0 });
  const withExternal = recordTopicRevision(base, {
    id: "rev-1",
    dateKey: "2026-11-10"
  }, { now: t1, todayKey: today, createId: () => "rev-1" });
  eq("recording appends one revision", withExternal.revisions.length, 1);
  eq("recorded revision keeps chosen date and recordedAt", {
    dateKey: withExternal.revisions[0].dateKey,
    recordedAt: withExternal.revisions[0].recordedAt
  }, { dateKey: "2026-11-10", recordedAt: t1 });
  eq("recording advances updatedAt", withExternal.updatedAt, t1);
  eq("recording does not mutate the input topic", base.revisions.length, 0);

  const withToday = recordTopicRevision(withExternal, {}, { now: t2, todayKey: today, createId: () => "rev-2" });
  eq("default revision date uses todayKey", withToday.revisions[1].dateKey, today);
  eq("history is preserved on append", withToday.revisions.map((r) => r.id), ["rev-1", "rev-2"]);
  eq("revision count counts history", revisionCount(withToday), 2);

  const invalidAppend = recordTopicRevision(withToday, { dateKey: "2026-02-30" }, { now: t2, todayKey: today });
  eq("invalid revision date adds no history", invalidAppend.revisions.length, 2);
  eq("invalid revision date keeps updatedAt", invalidAppend.updatedAt, withToday.updatedAt);

  const outOfOrder = recordTopicRevision(withToday, {
    id: "rev-older",
    dateKey: "2026-11-01"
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
  const subjects = [
    { id: "s1", name: "Biology", level: "A-Level", key: "Biology (A-Level)", order: 0 },
    { id: "s2", name: "Biology", level: "GCSE", key: "Biology (GCSE)", order: 1 },
    { id: "s3", name: "Maths", level: "", key: "Maths", order: 0 }
  ];
  const all = [mathTopic, bioTopic, bioGcseTopic, unassigned];

  eq("filter by subject key", filterTopics(all, { subject: "Maths" }).map((t) => t.id), ["m1"]);
  eq("filter by subjectId", filterTopics(all, { subjectId: "s2" }).map((t) => t.id), ["b2"]);
  eq("unassigned filter uses empty subject", filterTopics(all, { subject: "" }).map((t) => t.id), ["u1"]);
  eq("never-revised count", countNeverRevised(all), 4);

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
    { id: "rev-mid", dateKey: "2026-11-05", recordedAt: t0 + 10 },
    { now: t0, todayKey: today }
  );
  const revNew = recordTopicRevision(
    normalizeTopic({ id: "r-new", title: "Algebra", subject: sMath.key, subjectId: sMath.id, createdAt: t0 }, { now: t0 }),
    { id: "rev-new", dateKey: "2026-11-10", recordedAt: t1 },
    { now: t1, todayKey: today }
  );
  const viewTopics = [neverA, revNew, neverB, revOld, revMid];

  const allView = getTopicsView(viewTopics, subjList, { view: "all", subjectSelection: "all" });
  eq("all view is grouped", allView.kind, "grouped");
  eq("all view follows subject order with counts", allView.groups.map((g) => [g.label, g.count]), [["Biology · A-Level", 3], ["Maths", 2]]);
  eq("all view total visible", allView.totalVisible, 5);
  eq("all view never-revised count reflects visible set", allView.neverRevised, 2);

  const oldestView = getTopicsView(viewTopics, subjList, { view: "oldest", subjectSelection: "all" });
  eq("oldest view is flat", oldestView.kind, "flat");
  eq("oldest view puts never-revised first alphabetically, then oldest revision date", oldestView.topics.map((t) => t.id), ["n2", "n1", "r-old", "r-mid", "r-new"]);

  const recentView = getTopicsView(viewTopics, subjList, { view: "recent", subjectSelection: "all" });
  eq("recent view excludes never-revised", recentView.topics.every((t) => revisionCount(t) > 0), true);
  eq("recent view sorts newest first with tie-break", recentView.topics.map((t) => t.id), ["r-new", "r-mid", "r-old"]);

  const neverView = getTopicsView(viewTopics, subjList, { view: "never", subjectSelection: "all" });
  eq("never view is grouped", neverView.kind, "grouped");
  eq("never view contains only zero-revision topics", neverView.groups.flatMap((g) => g.topics).map((t) => t.id).sort(), ["n1", "n2"]);
  eq("never view groups by subject", neverView.groups.map((g) => g.label), ["Biology · A-Level", "Maths"]);

  const subjectFilterBio = getTopicsView(viewTopics, subjList, { view: "all", subjectSelection: `subject:${sBio.id}` });
  eq("subject filter applies to all view", subjectFilterBio.groups.flatMap((g) => g.topics).map((t) => t.id).sort(), ["n1", "r-mid", "r-old"]);
  const subjectFilterBioOldest = getTopicsView(viewTopics, subjList, { view: "oldest", subjectSelection: `subject:${sBio.id}` });
  eq("subject filter applies to oldest view", subjectFilterBioOldest.topics.map((t) => t.id), ["n1", "r-old", "r-mid"]);
  const subjectFilterBioRecent = getTopicsView(viewTopics, subjList, { view: "recent", subjectSelection: `subject:${sBio.id}` });
  eq("subject filter applies to recent view", subjectFilterBioRecent.topics.map((t) => t.id), ["r-mid", "r-old"]);
  const subjectFilterBioNever = getTopicsView(viewTopics, subjList, { view: "never", subjectSelection: `subject:${sBio.id}` });
  eq("subject filter applies to never view", subjectFilterBioNever.groups.flatMap((g) => g.topics).map((t) => t.id), ["n1"]);

  const unassignedTopic = normalizeTopic({ id: "u2", title: "Loose topic", subject: "", subjectId: "", createdAt: t0 }, { now: t0 });
  const noSubjectFilter = getTopicsView([neverA, unassignedTopic], subjList, { view: "all", subjectSelection: "unassigned" });
  eq("no-subject filter shows only unassigned", noSubjectFilter.groups.flatMap((g) => g.topics).map((t) => t.id), ["u2"]);

  eq("subject filter selection keeps unknown subjects visible under all", filterTopicsBySubjectSelection([
    normalizeTopic({ id: "h1x", title: "Tudors", subject: "History" }, { now: t0 })
  ], "all").map((t) => t.id), ["h1x"]);
  eq("subject filter selection by key handles stale key", filterTopicsBySubjectSelection([
    normalizeTopic({ id: "h2x", title: "Tudors", subject: "History" }, { now: t0 })
  ], "key:History").map((t) => t.id), ["h2x"]);

  const recentEmpty = getTopicsView([neverA, neverB], subjList, { view: "recent", subjectSelection: "all" });
  eq("recent view empty when no revisions match", recentEmpty.topics.length, 0);
  const neverEmpty = getTopicsView([revOld], subjList, { view: "never", subjectSelection: "all" });
  eq("never view empty when all revised", neverEmpty.groups.length, 0);

  // ---- Per-view shown counts (meta inputs)
  eq("recent shown count excludes never-revised rows", recentView.shownCount, 3);
  eq("recent shown never-revised count is zero", recentView.shownNeverRevised, 0);
  eq("recent keeps visible set count for context", recentView.totalVisible, 5);
  const recentFilteredNone = getTopicsView([neverB, revOld], subjList, { view: "recent", subjectSelection: `subject:${sMath.id}` });
  eq("recent filtered to no revised topics shows zero", recentFilteredNone.shownCount, 0);
  eq("recent filtered to no revised topics still has store topics", recentFilteredNone.storeCount > 0, true);
  eq("recent filtered to no revised topics still has visible matching topic", recentFilteredNone.totalVisible, 1);
  const neverFilteredNone = getTopicsView([revOld, revMid, neverB], subjList, { view: "never", subjectSelection: `subject:${sBio.id}` });
  eq("never filtered to none shows zero", neverFilteredNone.shownCount, 0);
  eq("never filtered to none store has topics", neverFilteredNone.storeCount > 0, true);
  const oldestViewCounts = getTopicsView(viewTopics, subjList, { view: "oldest", subjectSelection: "all" });
  eq("oldest shown count matches visible set", oldestViewCounts.shownCount, 5);
  eq("oldest shown never-revised count", oldestViewCounts.shownNeverRevised, 2);

  // ---- Revision history ordering / labels
  const historyTopic = normalizeTopic({
    id: "hist1",
    title: "History topic",
    revisions: [
      { id: "h-a", dateKey: "2026-11-01", recordedAt: t0 },
      { id: "h-b", dateKey: "2026-11-10", recordedAt: t1 },
      { id: "h-c", dateKey: "2026-11-05", recordedAt: t0 + 5 }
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
  const tMath = normalizeTopic({ id: "tm1", title: "Algebra", subject: sMath.key, subjectId: sMath.id, createdAt: t0 }, { now: t0 });
  const tNoId = normalizeTopic({ id: "t-legacy", title: "Legacy bio", subject: sBio.key, subjectId: "", createdAt: t0 }, { now: t0 });
  const tStaleKey = normalizeTopic({ id: "t-stale", title: "Stale key bio", subject: "biology (a-level)", subjectId: "", createdAt: t0 }, { now: t0 });
  const deckTopics = [tBio1, tMath, tNoId, tBio2, tStaleKey];

  eq("activeTopicsForSubject matches subject identity (subjectId + legacy key fallback)", activeTopicsForSubject(deckTopics, { subjectId: sBio.id, subjectKey: sBio.key }).map((t) => t.id), ["tb1", "tb2", "t-legacy", "t-stale"]);
  eq("activeTopicsForSubject excludes other subjects", activeTopicsForSubject(deckTopics, { subjectId: sMath.id, subjectKey: sMath.key }).map((t) => t.id), ["tm1"]);
  eq("activeTopicsForSubject falls back to key when no subjectId", activeTopicsForSubject(deckTopics, { subjectId: "", subjectKey: sBio.key }).map((t) => t.id), ["tb1", "tb2", "t-legacy", "t-stale"]);
  eq("activeTopicsForSubject empty subject returns empty", activeTopicsForSubject(deckTopics, { subjectId: "", subjectKey: "" }), []);
  eq("activeTopicsForSubject missing inputs safe", activeTopicsForSubject(null, {}), []);

  // ---- Resolve linked topic title (deck row display / form safety)
  eq("resolveLinkedTopicTitle returns title for active topic", resolveLinkedTopicTitle(deckTopics, "tb1"), "Cells");
  eq("resolveLinkedTopicTitle returns empty for missing topic", resolveLinkedTopicTitle(deckTopics, "missing"), "");
  eq("resolveLinkedTopicTitle returns empty for blank id", resolveLinkedTopicTitle(deckTopics, ""), "");
  eq("resolveLinkedTopicTitle returns empty for null inputs", resolveLinkedTopicTitle(null, null), "");

  // ---- Resolve topic parent Subject node (Mindmap graph edges)
  const subjectNodes = [
    { id: "subject-s1", type: "subject", subjectId: "s1", subject: "Biology (A-Level)", name: "Biology", level: "A-Level" },
    { id: "subject-s2", type: "subject", subjectId: "s2", subject: "Maths", name: "Maths", level: "" },
    { id: "subject-legacy", type: "subject", subject: "Chemistry (GCSE)", title: "Chemistry (GCSE)" }
  ];
  eq(
    "resolveTopicSubjectNode matches canonical subjectId over stale subject key",
    resolveTopicSubjectNode({ id: "t1", title: "Cells", subjectId: "s1", subject: "Maths" }, subjectNodes)?.id,
    "subject-s1"
  );
  eq(
    "resolveTopicSubjectNode matches subject-<id> node id when node lacks subjectId",
    resolveTopicSubjectNode({ id: "t1b", title: "Rates", subjectId: "legacy", subject: "" }, subjectNodes)?.id,
    "subject-legacy"
  );
  eq(
    "resolveTopicSubjectNode falls back to normalized subject key/name when subjectId is blank",
    resolveTopicSubjectNode({ id: "t2", title: "Algebra", subjectId: "", subject: "  maths  " }, subjectNodes)?.id,
    "subject-s2"
  );
  eq(
    "resolveTopicSubjectNode falls back to key when subjectId is missing from graph",
    resolveTopicSubjectNode({ id: "t2b", title: "Trig", subjectId: "deleted-id", subject: "Maths" }, subjectNodes)?.id,
    "subject-s2"
  );
  eq(
    "resolveTopicSubjectNode matches subject node name when topic stores bare name",
    resolveTopicSubjectNode({ id: "t2c", title: "Genetics", subjectId: "", subject: "biology" }, subjectNodes)?.id,
    "subject-s1"
  );
  check(
    "resolveTopicSubjectNode returns null for unassigned topic",
    resolveTopicSubjectNode({ id: "t3", title: "Revision skills", subjectId: "", subject: "" }, subjectNodes) === null
  );
  check(
    "resolveTopicSubjectNode returns null when no Subject node matches (no synthetic subject)",
    resolveTopicSubjectNode({ id: "t4", title: "Tudors", subjectId: "missing", subject: "History" }, subjectNodes) === null
  );
  check(
    "resolveTopicSubjectNode handles null/empty inputs safely",
    resolveTopicSubjectNode(null, subjectNodes) === null && resolveTopicSubjectNode({ id: "t5", subjectId: "s1" }, []) === null
  );

  // ---- Task topic-id linking helpers (multi-topic, subject-scoped)
  eq("MAX_LINKED_TOPIC_IDS is a positive cap", MAX_LINKED_TOPIC_IDS > 0, true);
  eq("normalizeTopicIds trims, dedupes, preserves order, drops blanks", normalizeTopicIds([" tb1 ", "", "tm1", "tb1", "  ", "tb2"]), ["tb1", "tm1", "tb2"]);
  eq("normalizeTopicIds caps length", normalizeTopicIds(["a","b","c","d","e","f","g","h","i","j"], { max: 3 }), ["a", "b", "c"]);
  eq("normalizeTopicIds accepts a single string", normalizeTopicIds("tb1"), ["tb1"]);
  eq("normalizeTopicIds handles null/garbage safely", normalizeTopicIds(null), []);
  eq("normalizeTopicIds handles object safely", normalizeTopicIds({}), []);
  eq("normalizeTopicIds caps at MAX_LINKED_TOPIC_IDS by default", normalizeTopicIds(Array.from({ length: MAX_LINKED_TOPIC_IDS + 5 }, (_, i) => `t${i}`)).length, MAX_LINKED_TOPIC_IDS);
  eq("normalizeTopicIds supports an uncapped max", normalizeTopicIds(Array.from({ length: 12 }, (_, i) => `t${i}`), { max: Infinity }).length, 12);
  eq("normalizeTopicIds max 0 returns empty", normalizeTopicIds(["a"], { max: 0 }), []);

  const resolved = resolveLinkedTopics(["tb1", "missing", "tm1", "tb1"], deckTopics);
  eq("resolveLinkedTopics returns existing topics in order and skips missing/duplicates", resolved.map((t) => t.id), ["tb1", "tm1"]);
  eq("resolveLinkedTopics is safe for dangling deleted topics", resolveLinkedTopics(["gone-1", "gone-2"], deckTopics), []);
  eq("resolveLinkedTopics handles empty inputs", resolveLinkedTopics([], []), []);

  eq("topicsForAssociationScope scopes to the selected subject", topicsForAssociationScope(deckTopics, { subjectId: sBio.id, subjectKey: sBio.key }).map((t) => t.id), ["tb1", "tb2", "t-legacy", "t-stale"]);
  eq("topicsForAssociationScope with no subject allows all topics", topicsForAssociationScope(deckTopics, {}).map((t) => t.id).sort(), deckTopics.map((t) => t.id).sort());
  eq("filterTopicIdsForSubject keeps only ids in selected subject scope", filterTopicIdsForSubject(["tb1", "tm1", "tb2", "missing"], deckTopics, { subjectId: sBio.id, subjectKey: sBio.key }), ["tb1", "tb2"]);
  eq("filterTopicIdsForSubject prunes ids when subject changes", filterTopicIdsForSubject(["tb1", "tm1"], deckTopics, { subjectId: sMath.id, subjectKey: sMath.key }), ["tm1"]);
  eq("filterTopicIdsForSubject allows all topics when no subject selected (dangling still dropped)", filterTopicIdsForSubject(["tb1", "tm1", "missing"], deckTopics, { subjectId: "", subjectKey: "" }), ["tb1", "tm1"]);
  eq("filterTopicIdsForSubject handles dangling deleted topic ids safely", filterTopicIdsForSubject(["gone-1", "tb1"], deckTopics, { subjectId: sBio.id, subjectKey: sBio.key }), ["tb1"]);
  eq("filterTopicIdsForSubject keeps legacy key-matched topic ids", filterTopicIdsForSubject(["t-legacy", "t-stale", "tm1"], deckTopics, { subjectId: sBio.id, subjectKey: sBio.key }), ["t-legacy", "t-stale"]);

  // ---- Maintenance origin normalization
  check("manual revision has no origin", !("origin" in revision));
  const examOrigin = normalizeRevisionOrigin({ kind: "exam", activityId: "examAttempt:a1", label: "Q1", occurredAt: t0, evidence: { attemptId: "a1", questionId: "q1", marked: true, awardedMarks: 4, availableMarks: 6 } });
  eq("exam origin normalized", examOrigin, { kind: "exam", activityId: "examAttempt:a1", label: "Q1", occurredAt: t0, evidence: { attemptId: "a1", questionId: "q1", marked: true, awardedMarks: 4, availableMarks: 6 } });
  const taskOrigin = normalizeRevisionOrigin({ kind: "task", activityId: "task:t1:100", label: "Do thing", occurredAt: 100, evidence: { taskId: "t1" } });
  eq("task origin normalized", taskOrigin, { kind: "task", activityId: "task:t1:100", label: "Do thing", occurredAt: 100, evidence: { taskId: "t1" } });
  check("malformed origin rejected", normalizeRevisionOrigin({ kind: "exam", activityId: "", occurredAt: 1 }) === null);
  check("unknown origin kind rejected", normalizeRevisionOrigin({ kind: "sync", activityId: "x", occurredAt: 1 }) === null);

  const revWithOrigin = normalizeRevision({ id: "ra", dateKey: "2026-11-10", recordedAt: t1, origin: examOrigin, source: "legacy" }, { now: t2 });
  eq("revision preserves valid origin and drops legacy source", revWithOrigin, { id: "ra", dateKey: "2026-11-10", recordedAt: t1, origin: examOrigin });
  const revBadOrigin = normalizeRevision({ id: "rb", dateKey: "2026-11-10", recordedAt: t1, origin: { kind: "nope" } }, { now: t2 });
  check("malformed origin ignored on revision", !("origin" in (revBadOrigin || {})));

  // ---- Append auto maintenance
  const baseTopic = normalizeTopic({ id: "topic-m", title: "Cells", revisions: [{ id: "m1", dateKey: "2026-11-01", recordedAt: t0 }] }, { now: t0 });
  const autoEvent = { kind: "exam", activityId: "examAttempt:a1", label: "Question 1", occurredAt: Date.parse("2026-11-09T12:00:00Z"), evidence: { attemptId: "a1", questionId: "q1", marked: false, awardedMarks: null, availableMarks: 6 } };
  const appended = appendTopicMaintenanceRevision(baseTopic, autoEvent, { now: t2, createId: () => "auto-1" });
  eq("append preserves manual history length", appended.revisions.length, 2);
  eq("append keeps manual revision unchanged", appended.revisions[0], baseTopic.revisions[0]);
  eq("append sets date from occurredAt", appended.revisions[1].dateKey, "2026-11-09");
  eq("append sets recordedAt separately", appended.revisions[1].recordedAt, t2);
  eq("append stores origin", appended.revisions[1].origin.activityId, "examAttempt:a1");
  eq("append advances updatedAt", appended.updatedAt, t2);
  eq("append does not mutate input", baseTopic.revisions.length, 1);

  check("topic has maintenance activity", topicHasMaintenanceActivity(appended, "examAttempt:a1"));
  check("topic does not have other activity", !topicHasMaintenanceActivity(appended, "examAttempt:other"));

  const removed = removeTopicMaintenanceActivity(appended, "examAttempt:a1", { now: Date.parse("2026-11-13T09:00:00Z") });
  eq("remove activity removes matching auto entry", removed.removed, 1);
  eq("remove activity keeps manual entry", removed.topic.revisions.length, 1);
  eq("remove activity keeps manual id", removed.topic.revisions[0].id, "m1");
  check("remove activity advances updatedAt", removed.topic.updatedAt > appended.updatedAt);
  const removedNone = removeTopicMaintenanceActivity(removed.topic, "examAttempt:a1", { now: Date.parse("2026-11-14T09:00:00Z") });
  eq("remove missing activity no-op", removedNone.removed, 0);
  eq("remove missing activity keeps topic", removedNone.topic.revisions.length, 1);

  const multi = {
    ...baseTopic,
    revisions: [
      { id: "m1", dateKey: "2026-11-01", recordedAt: t0 },
      { id: "a1", dateKey: "2026-11-09", recordedAt: t1, origin: { kind: "task", activityId: "task:t1:1", occurredAt: t1, label: "T1", evidence: { taskId: "t1" } } },
      { id: "a2", dateKey: "2026-11-10", recordedAt: t2, origin: { kind: "exam", activityId: "examAttempt:a1", occurredAt: t2, label: "Q1", evidence: { attemptId: "a1", questionId: "q1", marked: true, awardedMarks: 3, availableMarks: 4 } } }
    ]
  };
  const removedOne = removeTopicMaintenanceActivity(multi, "task:t1:1", { now: t2 });
  eq("remove one activity count", removedOne.removed, 1);
  eq("remove one keeps others", removedOne.topic.revisions.map((r) => r.id), ["m1", "a2"]);

  // ---- summarizeTopicEvidence (Slice 3)
  eq("empty topic evidence summary", summarizeTopicEvidence({ revisions: [] }), {
    total: 0, manual: 0, task: 0, exam: 0, memory: 0, memoryCards: 0, missing: ["task", "exam", "memory"]
  });
  eq("manual-only evidence summary", summarizeTopicEvidence({ revisions: [{ id: "m1", dateKey: "2026-11-01", recordedAt: t0 }, { id: "m2", dateKey: "2026-11-02", recordedAt: t1 }] }), {
    total: 2, manual: 2, task: 0, exam: 0, memory: 0, memoryCards: 0, missing: ["task", "exam", "memory"]
  });

  const mixedTopic = {
    id: "mix",
    title: "Mixed",
    revisions: [
      { id: "m1", dateKey: "2026-11-01", recordedAt: t0 },
      { id: "m2", dateKey: "2026-11-02", recordedAt: t1 },
      { id: "t1", dateKey: "2026-11-03", recordedAt: t2, origin: { kind: "task", activityId: "task:1:1", occurredAt: t2, label: "Task", evidence: { taskId: "1" } } },
      { id: "e1", dateKey: "2026-11-04", recordedAt: t2, origin: { kind: "exam", activityId: "examAttempt:a1", occurredAt: t2, label: "Q1", evidence: { attemptId: "a1", questionId: "q1", marked: true, awardedMarks: 4, availableMarks: 6 } } },
      { id: "e2", dateKey: "2026-11-05", recordedAt: t2, origin: { kind: "exam", activityId: "examSession:ct1", occurredAt: t2, label: "Custom test · Practice", evidence: { sessionId: "ct1", sessionType: "practice", attempts: 2, marked: 1, unmarked: 1, awardedMarks: 4, availableMarks: 6 } } },
      { id: "mem1", dateKey: "2026-11-06", recordedAt: t2, origin: { kind: "memory", activityId: "memorySession:s1", occurredAt: t2, label: "Memory session", evidence: { sessionId: "s1", cards: 4, grades: { easy: 2, kinda: 1, didnt_know: 1 } } } },
      { id: "mem2", dateKey: "2026-11-07", recordedAt: t2, origin: { kind: "memory", activityId: "memorySession:s2", occurredAt: t2, label: "Memory session", evidence: { sessionId: "s2", cards: 3, grades: { easy: 3, kinda: 0, didnt_know: 0 } } } }
    ]
  };
  const mixedSummary = summarizeTopicEvidence(mixedTopic);
  eq("mixed evidence summary total", mixedSummary.total, 7);
  eq("mixed evidence summary manual", mixedSummary.manual, 2);
  eq("mixed evidence summary task", mixedSummary.task, 1);
  eq("mixed evidence summary exam includes standalone + custom test", mixedSummary.exam, 2);
  eq("mixed evidence summary memory count", mixedSummary.memory, 2);
  eq("mixed evidence summary memory cards sum", mixedSummary.memoryCards, 7);
  eq("mixed evidence summary missing empty when all present", mixedSummary.missing, []);
  eq("summarizeTopicEvidence does not mutate input", mixedTopic.revisions.length, 7);

  const partial = summarizeTopicEvidence({ revisions: [
    { id: "m1", dateKey: "2026-11-01", recordedAt: t0 },
    { id: "e1", dateKey: "2026-11-04", recordedAt: t2, origin: { kind: "exam", activityId: "examAttempt:a1", occurredAt: t2, label: "Q1", evidence: { attemptId: "a1", questionId: "q1", marked: false, awardedMarks: null, availableMarks: 6 } } }
  ] });
  eq("partial coverage missing fixed order", partial.missing, ["task", "memory"]);

  const legacyLike = summarizeTopicEvidence({ revisions: [
    { id: "l1", dateKey: "2026-11-01", recordedAt: t0, source: "manual" },
    { id: "l2", dateKey: "2026-11-02", recordedAt: t1, origin: { kind: "weird", activityId: "x", occurredAt: t1 } },
    { id: "t0", dateKey: "2026-11-03", recordedAt: t2, origin: { kind: "task", activityId: "task:old:1", occurredAt: t2, label: "Old task" } },
    { id: "e0", dateKey: "2026-11-04", recordedAt: t2, origin: { kind: "exam", activityId: "examAttempt:old", occurredAt: t2, label: "Old exam", evidence: { attemptId: "old", questionId: "q", marked: true, awardedMarks: 1, availableMarks: 2 } } },
    { id: "badmem", dateKey: "2026-11-05", recordedAt: t2, origin: { kind: "memory", activityId: "memorySession:bad", occurredAt: t2 } }
  ] });
  eq("legacy/unknown/malformed-memory origins counted safely", { total: legacyLike.total, manual: legacyLike.manual, task: legacyLike.task, exam: legacyLike.exam, memory: legacyLike.memory, missing: legacyLike.missing }, {
    total: 5, manual: 3, task: 1, exam: 1, memory: 0, missing: ["memory"]
  });

  // ---- Slice 2 origins
  const memOrigin = normalizeRevisionOrigin({ kind: "memory", activityId: "memorySession:s1", label: "Memory session", occurredAt: t0, evidence: { sessionId: "s1", cards: 4, grades: { easy: 2, kinda: 1, didnt_know: 1 } } });
  eq("memory origin normalized", memOrigin, { kind: "memory", activityId: "memorySession:s1", label: "Memory session", occurredAt: t0, evidence: { sessionId: "s1", cards: 4, grades: { easy: 2, kinda: 1, didnt_know: 1 } } });
  check("memory origin rejects missing sessionId", normalizeRevisionOrigin({ kind: "memory", activityId: "memorySession:s1", occurredAt: t0, evidence: { cards: 1, grades: { easy: 1, kinda: 0, didnt_know: 0 } } }) === null);

  const examSessionOrigin = normalizeRevisionOrigin({ kind: "exam", activityId: "examSession:ct1", label: "Custom test · Practice", occurredAt: t0, evidence: { sessionId: "ct1", sessionType: "practice", attempts: 3, marked: 2, unmarked: 1, awardedMarks: 7, availableMarks: 12 } });
  eq("exam session origin normalized", examSessionOrigin, { kind: "exam", activityId: "examSession:ct1", label: "Custom test · Practice", occurredAt: t0, evidence: { sessionId: "ct1", sessionType: "practice", attempts: 3, marked: 2, unmarked: 1, awardedMarks: 7, availableMarks: 12 } });
  const examSessionUnmarked = normalizeRevisionOrigin({ kind: "exam", activityId: "examSession:ct2", label: "Custom test · Practice", occurredAt: t0, evidence: { sessionId: "ct2", sessionType: "practice", attempts: 2, marked: 0, unmarked: 2, awardedMarks: null, availableMarks: null } });
  eq("exam session unmarked evidence keeps null marks", examSessionUnmarked.evidence.awardedMarks, null);
  eq("exam session unmarked evidence keeps null available", examSessionUnmarked.evidence.availableMarks, null);

  return { passed, failed };
}
