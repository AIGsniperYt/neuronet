from __future__ import annotations

import asyncio

from playwright.async_api import async_playwright, expect

from account_lifecycle import (
    BackendMock,
    TOKEN_A,
    assert_ready,
    configure_context,
    seed_account,
    start_static_server,
    open_tool,
)

async def open_scheduler(page, *, planning=False, assessment=False):
    await open_tool(page, "scheduler")
    if planning:
        planning_panel = page.locator("#schedulerPlanningControls")
        if not await planning_panel.evaluate("(node) => node.open"):
            await page.locator("#schedulerPlanningControls > summary").click()
    if assessment:
        assessment_panel = page.locator("#schedulerAssessmentPanel")
        if not await assessment_panel.evaluate("(node) => node.open"):
            await page.locator("#schedulerAssessmentPanel > summary").click()



async def assert_replan_rebuilds_immutably(page, expected_reason):
    await page.locator("#schedulerPlanningControls").evaluate("(node) => { node.open = true; }")
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(expected_reason)
    await expect(page.locator("#schedulerPlanPanel")).to_be_hidden()

    before = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          return {
            ids: revisions.map((item) => item.id),
            snapshots: Object.fromEntries(revisions.map((item) => [item.id, JSON.stringify(item)])),
            count: revisions.length
          };
        }"""
    )
    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=30_000)
    after = await page.evaluate(
        """async (before) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.slice().sort((left, right) =>
            Number(right.createdAt || 0) - Number(left.createdAt || 0) ||
            Number(right.revisionNumber || 0) - Number(left.revisionNumber || 0)
          )[0];
          return {
            count: revisions.length,
            oldRevisionsUnchanged: before.ids.every((id) => {
              const current = revisions.find((item) => item.id === id);
              return current && JSON.stringify(current) === before.snapshots[id];
            }),
            triggerReasons: (latest?.replanTriggers || []).map((item) => item.reason),
            revisions: revisions.map((item) => ({
              id: item.id,
              revisionNumber: item.revisionNumber,
              createdAt: item.createdAt,
              seriesKey: item.seriesKey,
              triggers: (item.replanTriggers || []).map((trigger) => trigger.reason)
            }))
          };
        }""",
        before
    )
    assert after["count"] == before["count"] + 1, after
    assert after["oldRevisionsUnchanged"], after
    assert expected_reason in after["triggerReasons"], after


async def test_scheduler_replan_prompt(browser, base_url):
    account_id = "browser-e2e-scheduler-replan"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "scheduler-replan@example.test",
            "name": "Scheduler Replan Test",
            "picture": ""
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    browser_errors = []
    page.on("pageerror", lambda error: browser_errors.append("[pageerror]" + str(error)))
    page.on("console", lambda msg: browser_errors.append("[console]" + msg.text)
            if msg.type in ("error", "assert") else None)

    await seed_account(page, base_url, account_id, TOKEN_A)
    await page.goto(base_url + "/")
    await assert_ready(page, account_id)

    seeded = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const subject = await db.addSubject("Biology");
          return { subjectId: subject.id };
        }"""
    )

    await open_scheduler(page, planning=True)
    await expect(page.locator("#schedulerTool")).to_be_visible()
    await page.locator("#schedulerSubject").select_option(seeded["subjectId"])
    await page.locator("#schedulerActivities").select_option("mixed")
    await page.locator("#schedulerExamMode").select_option("mixed")
    await page.locator("#schedulerAvailable").fill("20")
    await page.locator("#schedulerTarget").fill("10")
    await expect(page.locator("#schedulerReadiness")).to_be_visible()
    await page.locator("#schedulerReadiness").select_option("low")
    # Build a genuine empty plan through Scheduler so the immutable revision
    # carries the full current source-watermark baseline used by production.
    await page.locator("#schedulerBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    await expect(page.locator("#schedulerPlanPanel")).to_contain_text("Reported readiness today: low")
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === 1;
        }""",
        timeout=30_000
    )
    seeded = await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const revision = revisions[0];
          return {
            subjectId,
            revisionId: revision?.id || null,
            sourceWatermarks: revision?.sourceWatermarks || null,
            seriesKey: revision?.seriesKey || null
          };
        }""",
        seeded["subjectId"]
    )
    assert seeded["revisionId"], seeded
    assert seeded["sourceWatermarks"], seeded
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden()

    await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          await db.addTask({
            id: "deadline-changed-task",
            title: "New biology deadline task",
            subject: "Biology",
            subjectId,
            createdAt: Date.now(),
            done: false,
            importance: 3,
            dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10)
          });
        }""",
        seeded["subjectId"]
    )

    await page.locator("#schedulerPlanningControls").evaluate("(node) => { node.open = true; }")
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible()
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )
    await expect(page.locator("#schedulerReplanBuild")).to_be_enabled()
    await expect(page.locator("#schedulerPlanPanel")).to_be_hidden()

    persisted = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          const revision = await db.getSchedulerPlanRevision(revisionId);
          return {
            id: revision?.id || null,
            count: (await db.getAllSchedulerPlanRevisions()).length
          };
        }""",
        seeded["revisionId"]
    )
    assert persisted == {"id": seeded["revisionId"], "count": 1}, persisted

    # Rebuild explicitly. The previous immutable snapshot must remain byte-for-byte
    # unchanged, while the new revision records the trigger that caused it.
    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=30_000)
    rebuilt = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const previous = revisions.find((item) => item.id === revisionId);
          const current = revisions.find((item) => item.id !== revisionId);
          return {
            count: revisions.length,
            previousId: previous?.id || null,
            currentTriggerReasons: (current?.replanTriggers || []).map((item) => item.reason)
          };
        }""",
        seeded["revisionId"]
    )
    assert rebuilt["count"] == 2, rebuilt
    assert rebuilt["previousId"] == seeded["revisionId"], rebuilt
    assert "A Todo task, checklist or deadline changed." in rebuilt["currentTriggerReasons"], rebuilt

    # LearningSession outcome changes are canonical Scheduler sources. Exercise
    # first-pass failure, repair failure/success, and a stopped missed session
    # through the real lifecycle and IndexedDB persistence APIs.
    session_seed = await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          const lifecycle = await import("/src/tools/learningSessionLifecycle.js");
          const now = Date.now();
          let session = lifecycle.createLearningSession({
            id: "browser-replan-outcome-session",
            planId: "browser-replan-outcome-plan",
            planSession: {
              index: 0,
              items: [
                {
                  id: "memory:replan-card-a",
                  activity: "memory",
                  kind: "flashcard",
                  estimatedDurationMs: 60_000,
                  priorityScore: 0.8
                },
                {
                  id: "memory:replan-card-b",
                  activity: "memory",
                  kind: "flashcard",
                  estimatedDurationMs: 60_000,
                  priorityScore: 0.7
                }
              ]
            },
            context: { subjectId, subjectKey: "Biology" },
            now
          });
          session = lifecycle.startLearningSession(session, { now: now + 1 });
          session = lifecycle.recordFirstPassOutcome(session, {
            itemId: "memory:replan-card-a",
            outcome: "incorrect",
            confidence: 0.2,
            uncertainty: 0.8,
            now: now + 2,
            random: () => 0
          });
          await db.saveLearningSession(session);
          return {
            id: session.id,
            status: session.status,
            phase: session.phase,
            firstPassOutcome: session.items[0].firstPass?.outcome
          };
        }""",
        seeded["subjectId"]
    )
    assert session_seed["status"] == "active", session_seed
    assert session_seed["phase"] == "first-pass", session_seed
    assert session_seed["firstPassOutcome"] == "incorrect", session_seed
    await assert_replan_rebuilds_immutably(
        page,
        "A learning session changed or produced a new outcome."
    )

    second_pass = await page.evaluate(
        """async (sessionId) => {
          const db = await import("/src/db.js");
          const lifecycle = await import("/src/tools/learningSessionLifecycle.js");
          const session = await db.getLearningSession(sessionId);
          const next = lifecycle.recordFirstPassOutcome(session, {
            itemId: "memory:replan-card-b",
            outcome: "partial",
            confidence: 0.45,
            uncertainty: 0.55,
            needsRepair: true,
            reason: "Learner requested a targeted follow-up.",
            now: Date.now() + 1,
            random: () => 0
          });
          await db.saveLearningSession(next);
          return {
            status: next.status,
            phase: next.phase,
            repairQueue: next.repairQueue.slice()
          };
        }""",
        session_seed["id"]
    )
    assert second_pass["status"] == "active", second_pass
    assert second_pass["phase"] == "repair-sweep", second_pass
    assert len(second_pass["repairQueue"]) == 2, second_pass
    await assert_replan_rebuilds_immutably(
        page,
        "A learning session changed or produced a new outcome."
    )

    failed_repair = await page.evaluate(
        """async (sessionId) => {
          const db = await import("/src/db.js");
          const lifecycle = await import("/src/tools/learningSessionLifecycle.js");
          const session = await db.getLearningSession(sessionId);
          const itemId = session.repairQueue[session.repairCursor];
          const next = lifecycle.recordRepairOutcome(session, {
            itemId,
            succeeded: false,
            reason: "The learner judged this repair still unresolved.",
            now: Date.now() + 1
          });
          await db.saveLearningSession(next);
          return {
            status: next.status,
            repairCursor: next.repairCursor,
            futureObligations: next.futureObligations.map((item) => ({
              itemId: item.itemId,
              reason: item.reason
            }))
          };
        }""",
        session_seed["id"]
    )
    assert failed_repair["status"] == "active", failed_repair
    assert failed_repair["repairCursor"] == 1, failed_repair
    assert len(failed_repair["futureObligations"]) == 1, failed_repair
    assert failed_repair["futureObligations"][0]["reason"] == "in-session-repair-limit-reached", failed_repair
    await assert_replan_rebuilds_immutably(
        page,
        "A learning session changed or produced a new outcome."
    )

    successful_repair = await page.evaluate(
        """async (sessionId) => {
          const db = await import("/src/db.js");
          const lifecycle = await import("/src/tools/learningSessionLifecycle.js");
          const session = await db.getLearningSession(sessionId);
          const itemId = session.repairQueue[session.repairCursor];
          const next = lifecycle.recordRepairOutcome(session, {
            itemId,
            succeeded: true,
            reason: "The learner judged this repair resolved for now.",
            now: Date.now() + 1
          });
          await db.saveLearningSession(next);
          return {
            status: next.status,
            phase: next.phase,
            futureObligations: next.futureObligations.map((item) => ({
              itemId: item.itemId,
              reason: item.reason
            }))
          };
        }""",
        session_seed["id"]
    )
    assert successful_repair["status"] == "completed", successful_repair
    assert successful_repair["phase"] == "completed", successful_repair
    assert len(successful_repair["futureObligations"]) == 1, successful_repair
    await assert_replan_rebuilds_immutably(
        page,
        "A learning session changed or produced a new outcome."
    )

    missed_session = await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          const lifecycle = await import("/src/tools/learningSessionLifecycle.js");
          const now = Date.now();
          let session = lifecycle.createLearningSession({
            id: "browser-replan-missed-session",
            planId: "browser-replan-missed-plan",
            planSession: {
              index: 1,
              items: [{
                id: "memory:missed-session-card",
                activity: "memory",
                kind: "flashcard",
                estimatedDurationMs: 60_000,
                priorityScore: 0.5
              }]
            },
            context: { subjectId, subjectKey: "Biology" },
            now
          });
          session = lifecycle.startLearningSession(session, { now: now + 1 });
          session = lifecycle.stopLearningSession(session, {
            reason: "learner-stopped",
            now: now + 2
          });
          await db.saveLearningSession(session);
          return {
            status: session.status,
            futureObligations: session.futureObligations.map((item) => ({
              itemId: item.itemId,
              reason: item.reason
            }))
          };
        }""",
        seeded["subjectId"]
    )
    assert missed_session["status"] == "stopped", missed_session
    assert len(missed_session["futureObligations"]) == 1, missed_session
    assert missed_session["futureObligations"][0]["reason"] == "first-pass-not-completed", missed_session
    await assert_replan_rebuilds_immutably(
        page,
        "A learning session changed or produced a new outcome."
    )
    print("PASS: failed, partial, repaired and missed LearningSession outcomes trigger immutable replanning")

    # A real persisted future obligation must return as a candidate in the
    # next Scheduler plan, then retire only after later successful canonical
    # memory evidence for that same item.
    obligation_seed = await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          const lifecycle = await import("/src/tools/learningSessionLifecycle.js");
          const card = await db.addCard({
            id: "future-obligation-card",
            front: "What is osmosis?",
            back: "Net movement of water across a partially permeable membrane.",
            deck: "Biology",
            meta: { nextReview: 0, reviewCount: 0 }
          });
          const now = Date.now();
          let session = lifecycle.createLearningSession({
            id: "browser-future-obligation-source",
            planId: "browser-future-obligation-source-plan",
            planSession: {
              index: 0,
              items: [{
                id: "memory:" + card.id,
                activity: "memory",
                kind: "flashcard",
                estimatedDurationMs: 60_000,
                priorityScore: 0.8
              }]
            },
            context: { subjectId, subjectKey: "Biology" },
            now
          });
          session = lifecycle.startLearningSession(session, { now: now + 1 });
          session = lifecycle.recordFirstPassOutcome(session, {
            itemId: "memory:" + card.id,
            outcome: "incorrect",
            confidence: 0.1,
            uncertainty: 0.9,
            now: now + 2,
            random: () => 0
          });
          session = lifecycle.recordRepairOutcome(session, {
            itemId: session.repairQueue[session.repairCursor],
            succeeded: false,
            reason: "Still unresolved after the repair attempt.",
            now: now + 3
          });
          await db.saveLearningSession(session);

          // A second source session creates the same obligation. Planning must
          // retain both provenance links but schedule the target only once.
          let duplicate = lifecycle.createLearningSession({
            id: "browser-future-obligation-duplicate",
            planId: "browser-future-obligation-duplicate-plan",
            planSession: {
              index: 0,
              items: [{
                id: "memory:" + card.id,
                activity: "memory",
                kind: "flashcard",
                estimatedDurationMs: 60_000,
                priorityScore: 0.8
              }]
            },
            context: { subjectId, subjectKey: "Biology" },
            now: now + 10
          });
          duplicate = lifecycle.startLearningSession(duplicate, { now: now + 11 });
          duplicate = lifecycle.stopLearningSession(duplicate, {
            reason: "duplicate-source-test",
            now: now + 12
          });
          await db.saveLearningSession(duplicate);

          // A second distinct target must remain an independent obligation in
          // the same plan rather than being collapsed with the duplicate above.
          const secondCard = await db.addCard({
            id: "future-obligation-second-card",
            front: "What is active transport?",
            back: "Movement against a concentration gradient using energy.",
            deck: "Biology",
            meta: { nextReview: 0, reviewCount: 0 }
          });
          let second = lifecycle.createLearningSession({
            id: "browser-future-obligation-second-source",
            planId: "browser-future-obligation-second-source-plan",
            planSession: {
              index: 0,
              items: [{
                id: "memory:" + secondCard.id,
                activity: "memory",
                kind: "flashcard",
                estimatedDurationMs: 60_000,
                priorityScore: 0.8
              }]
            },
            context: { subjectId, subjectKey: "Biology" },
            now: now + 20
          });
          second = lifecycle.startLearningSession(second, { now: now + 21 });
          second = lifecycle.stopLearningSession(second, {
            reason: "second-target-source-test",
            now: now + 22
          });
          await db.saveLearningSession(second);
          return {
            cardId: card.id,
            sourceSessionId: session.id,
            duplicateSourceSessionId: duplicate.id,
            secondCardId: secondCard.id,
            secondSourceSessionId: second.id,
            obligation: session.futureObligations[0],
            secondObligation: second.futureObligations[0]
          };
        }""",
        seeded["subjectId"]
    )
    assert obligation_seed["obligation"]["itemId"] == "memory:future-obligation-card", obligation_seed
    await page.locator("#schedulerPlanningControls").evaluate("(node) => { node.open = true; }")
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A learning session changed or produced a new outcome."
    )
    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    await page.wait_for_function(
        """async (sourceSessionId) => {
          const db = await import("/src/db.js");
          const sessions = await db.getAllLearningSessions();
          return sessions.some((session) =>
            session.id !== sourceSessionId &&
            session.context?.planning?.futureObligationSummary?.unresolved
              ?.some((item) => item.itemId === "memory:future-obligation-card")
          );
        }""",
        arg=obligation_seed["sourceSessionId"],
        timeout=30_000
    )
    requeued = await page.evaluate(
        """async (sourceSessionId) => {
          const db = await import("/src/db.js");
          const sessions = await db.getAllLearningSessions();
          const planned = sessions.filter((session) =>
            session.id !== sourceSessionId &&
            session.context?.planning?.futureObligationSummary?.unresolved
              ?.some((item) => item.itemId === "memory:future-obligation-card")
          );
          return {
            plannedSessionCount: planned.length,
            candidatePresent: planned.some((session) =>
              (session.items || []).some((item) =>
                item.id === "memory:future-obligation-card"
              )
            ),
            plannedItems: planned.map((session) => ({
              ids: (session.items || []).map((item) => item.id),
              futureFlags: (session.items || []).map((item) => item.futureObligation === true),
              futurePriorityFactors: (session.items || []).map((item) => ({
                id: item.id,
                factor: item.decisionInputs?.crossActivity?.futureObligationBonus ??
                  item.futureObligationAdjustment ?? null
              })),
              workloadEssentialCandidateIds: session.context?.planning?.horizonDayPlanning
                ?.essentialCandidateIds || [],
              unestimated: session.context?.planning?.unestimated || [],
              deferred: session.context?.planning?.deferred || []
            })),
            unresolvedCount: planned[0]?.context?.planning?.futureObligationSummary?.unresolved?.length ?? 0,
            sourceSessionIds: planned[0]?.context?.planning?.futureObligationSummary?.unresolved
              ?.find((item) => item.itemId === "memory:future-obligation-card")?.sourceSessionIds || [],
            scheduledTargetCount: planned.reduce((count, session) => count +
              (session.items || []).filter((item) => item.id === "memory:future-obligation-card").length, 0),
            secondCandidatePresent: planned.some((session) =>
              (session.items || []).some((item) =>
                item.id === "memory:future-obligation-second-card"
              )
            ),
            secondScheduledTargetCount: planned.reduce((count, session) => count +
              (session.items || []).filter((item) =>
                item.id === "memory:future-obligation-second-card"
              ).length, 0),
            secondSourceSessionIds: planned[0]?.context?.planning?.futureObligationSummary?.unresolved
              ?.find((item) => item.itemId === "memory:future-obligation-second-card")?.sourceSessionIds || []
          };
        }""",
        obligation_seed["sourceSessionId"]
    )
    assert requeued["plannedSessionCount"] > 0, requeued
    assert requeued["candidatePresent"], requeued
    for session in requeued["plannedItems"]:
        for item_id, future_flag in zip(session["ids"], session["futureFlags"]):
            if item_id == "memory:future-obligation-card":
                assert future_flag, requeued
        for trace in session["futurePriorityFactors"]:
            if trace["id"] == "memory:future-obligation-card":
                assert trace["factor"] is not None and trace["factor"] > 0, requeued
        assert "memory:future-obligation-card" in session["workloadEssentialCandidateIds"], requeued
    assert requeued["unresolvedCount"] == 2, requeued
    assert set(requeued["sourceSessionIds"]) == {
        obligation_seed["sourceSessionId"],
        obligation_seed["duplicateSourceSessionId"]
    }, requeued
    assert requeued["scheduledTargetCount"] == 1, requeued
    assert requeued["secondCandidatePresent"], requeued
    assert requeued["secondScheduledTargetCount"] == 1, requeued
    assert requeued["secondSourceSessionIds"] == [
        obligation_seed["secondSourceSessionId"]
    ], requeued

    evidence_saved = await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          const evidenceModel = await import("/src/learningEvidence.js");
          const profilePolicy = await import("/src/tools/learnerProfilePolicy.js");
          const card = await db.getCard("future-obligation-card");
          const priorRevisions = await db.getAllSchedulerPlanRevisions();
          const occurredAt = Date.now() + 5_000;
          const profile = profilePolicy.createDefaultUserLearningProfile(occurredAt);
          const evidence = evidenceModel.createMemoryAttemptEvidence({
            attemptId: "browser-future-obligation-success",
            occurredAt,
            sessionId: "browser-future-obligation-success-session",
            targetKind: "card",
            targetId: card.id,
            actionType: "retrieval",
            grade: "easy",
            observedResponseTimeMs: 4_000,
            responseTimeMsUsedForSrs: 4_000,
            answerReviewDwellMs: 0,
            memoryBefore: {},
            memoryAfter: {},
            profileBefore: profile,
            profileAfter: profile,
            context: { subjectId, deckId: card.deckId || "", studyMode: "review", routeMode: "normal" }
          });
          await db.persistMemoryAttempt({
            targetKind: "card",
            targetRecord: card,
            evidence,
            learnerProfile: profile
          });
          return {
            evidenceId: evidence.id,
            occurredAt,
            priorRevisions: priorRevisions.map((revision) => ({
              id: revision.id,
              snapshot: JSON.stringify(revision)
            }))
          };
        }""",
        seeded["subjectId"]
    )
    assert evidence_saved["evidenceId"], evidence_saved
    await page.locator("#schedulerPlanningControls").evaluate("(node) => { node.open = true; }")
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "New Memory learning evidence was recorded."
    )
    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    await page.wait_for_function(
        """async (sourceSessionId) => {
          const db = await import("/src/db.js");
          const sessions = await db.getAllLearningSessions();
          return sessions.some((session) =>
            session.id !== sourceSessionId &&
            Number(session.context?.planning?.futureObligationSummary?.satisfiedCount || 0) > 0
          );
        }""",
        arg=obligation_seed["sourceSessionId"],
        timeout=30_000
    )
    retired = await page.evaluate(
        """async ({ sourceSessionId, priorRevisions }) => {
          const db = await import("/src/db.js");
          const sessions = await db.getAllLearningSessions();
          const source = await db.getLearningSession(sourceSessionId);
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.slice().sort((left, right) =>
            Number(right.createdAt || 0) - Number(left.createdAt || 0)
          )[0];
          const todayPlan = latest?.dayPlans?.find((day) =>
            day.dateKey === latest.todayDateKey
          ) || latest?.dayPlans?.[0] || {};
          const summary = todayPlan.futureObligationSummary || {};
          const oldRevisionsUnchanged = priorRevisions.every((prior) => {
            const current = revisions.find((revision) => revision.id === prior.id);
            return current && JSON.stringify(current) === prior.snapshot;
          });
          return {
            satisfiedCount: summary.satisfiedCount || 0,
            unresolvedContainsItem: (summary.unresolved || []).some((item) =>
              item.itemId === "memory:future-obligation-card"
            ),
            futureCandidateStillPresent: (todayPlan.futureObligationItemIds || [])
              .includes("memory:future-obligation-card"),
            oldRevisionsUnchanged,
            sourceObligationPreserved: (source?.futureObligations || []).some((item) =>
              item.itemId === "memory:future-obligation-card"
            ),
            secondObligationStillUnresolved: (summary.unresolved || []).some((item) =>
              item.itemId === "memory:future-obligation-second-card"
            ),
            secondObligationStillReserved: sessions.some((session) =>
              ["ready", "active", "paused"].includes(session.status) &&
              (session.items || []).some((item) =>
                item.id === "memory:future-obligation-second-card"
              )
            ),
            latestRevisionId: latest?.id || null,
            unresolvedCount: (summary.unresolved || []).length
          };
        }""",
        {
          "sourceSessionId": obligation_seed["sourceSessionId"],
          "priorRevisions": evidence_saved["priorRevisions"]
        }
    )
    assert retired["latestRevisionId"], retired
    assert retired["satisfiedCount"] == 1, retired
    assert not retired["unresolvedContainsItem"], retired
    assert not retired["futureCandidateStillPresent"], retired
    assert retired["oldRevisionsUnchanged"], retired
    assert retired["sourceObligationPreserved"], retired
    assert retired["unresolvedCount"] == 1, retired
    assert retired["secondObligationStillUnresolved"], retired
    assert retired["secondObligationStillReserved"], retired
    print("PASS: future obligations re-enter the next plan and retire after later successful evidence")

    # Exam-question obligations follow the same re-entry/retirement contract,
    # but require their own canonical evidence model and stricter success gate.
    exam_seed = await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          const lifecycle = await import("/src/tools/learningSessionLifecycle.js");
          await db.saveTopic({
            id: "cell-membranes",
            subjectId,
            title: "Cell membranes"
          });
          const question = await db.saveExamQuestion({
            id: "future-obligation-exam-question",
            prompt: "Explain how active transport moves substances across a membrane.",
            totalMarks: 4,
            context: {
              subjectId,
              qualification: "A-level",
              topicIds: ["cell-membranes"]
            }
          });
          const now = Date.now();
          let session = lifecycle.createLearningSession({
            id: "browser-future-exam-obligation-source",
            planId: "browser-future-exam-obligation-source-plan",
            planSession: {
              index: 0,
              items: [{
                id: "exam-question:" + question.id,
                activity: "exam-question",
                kind: "exam-question",
                estimatedDurationMs: 120_000,
                priorityScore: 0.9
              }]
            },
            context: { subjectId, subjectKey: "Biology" },
            now
          });
          session = lifecycle.startLearningSession(session, { now: now + 1 });
          session = lifecycle.stopLearningSession(session, {
            reason: "exam-obligation-source-stopped",
            now: now + 2
          });
          await db.saveLearningSession(session);
          return {
            questionId: question.id,
            questionVersion: question.contentVersion,
            sourceSessionId: session.id,
            obligation: session.futureObligations[0]
          };
        }""",
        seeded["subjectId"]
    )
    assert exam_seed["obligation"]["itemId"] == (
        "exam-question:future-obligation-exam-question"
    ), exam_seed

    await page.locator("#schedulerPlanningControls").evaluate("(node) => { node.open = true; }")
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=20_000)
    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    await page.wait_for_function(
        """async (sourceSessionId) => {
          const db = await import("/src/db.js");
          const sessions = await db.getAllLearningSessions();
          return sessions.some((session) =>
            session.id !== sourceSessionId &&
            session.context?.planning?.futureObligationSummary?.unresolved
              ?.some((item) => item.itemId === "exam-question:future-obligation-exam-question")
          );
        }""",
        arg=exam_seed["sourceSessionId"],
        timeout=30_000
    )
    exam_requeued = await page.evaluate(
        """async (sourceSessionId) => {
          const db = await import("/src/db.js");
          const sessions = await db.getAllLearningSessions();
          const planned = sessions.filter((session) =>
            session.id !== sourceSessionId &&
            session.context?.planning?.futureObligationSummary?.unresolved
              ?.some((item) => item.itemId === "exam-question:future-obligation-exam-question")
          );
          const question = await db.getExamQuestion("future-obligation-exam-question");
          const source = await db.getLearningSession(sourceSessionId);
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.slice().sort((left, right) =>
            Number(right.createdAt || 0) - Number(left.createdAt || 0)
          )[0];
          const today = latest?.dayPlans?.find((day) =>
            day.dateKey === latest.todayDateKey
          ) || latest?.dayPlans?.[0] || {};
          return {
            unresolvedCount: (today.futureObligationSummary?.unresolved || []).length,
            candidatePresent: planned.some((session) =>
              (session.items || []).some((item) =>
                item.id === "exam-question:future-obligation-exam-question"
              )
            ),
            questionContext: question?.context || null,
            sourceSubjectId: source?.context?.subjectId || null,
            sourceObligations: source?.futureObligations || [],
            revisionId: latest?.id || null,
            revisionSummary: today.futureObligationSummary || null,
            revisionFutureIds: today.futureObligationItemIds || [],
            revisionSelectedIds: today.selectedItemIds || [],
            unestimatedItemIds: today.unestimatedItemIds || []
          };
        }""",
        exam_seed["sourceSessionId"]
    )
    assert exam_requeued["unresolvedCount"] == 2, exam_requeued
    assert "exam-question:future-obligation-exam-question" in exam_requeued["unestimatedItemIds"], exam_requeued
    assert not exam_requeued["candidatePresent"], exam_requeued

    async def record_exam_attempt(attempt_id, occurred_at, awarded, confidence):
        saved = await page.evaluate(
            """async ({ questionId, questionVersion, attemptId, occurredAt, awarded, confidence, subjectId }) => {
              const db = await import("/src/db.js");
              const evidenceModel = await import("/src/tools/examQuestionEvidence.js");
              const evidence = evidenceModel.createExamQuestionAttemptEvidence({
                attemptId,
                occurredAt,
                sessionId: "browser-" + attemptId + "-session",
                questionId,
                questionVersion,
                mode: "topic-practice",
                exposure: "previously-seen",
                answeringTimeMs: 120_000,
                confidence,
                awardedMarks: awarded,
                availableMarks: 4,
                markingStatus: "self-marked",
                markingSource: "learner",
                context: { subjectId }
              });
              await db.persistExamQuestionAttempt(evidence);
              return { id: evidence.id, occurredAt: evidence.occurredAt };
            }""",
            {
                "questionId": exam_seed["questionId"],
                "questionVersion": exam_seed["questionVersion"],
                "attemptId": attempt_id,
                "occurredAt": occurred_at,
                "awarded": awarded,
                "confidence": confidence,
                "subjectId": seeded["subjectId"]
            }
        )
        assert saved["id"] == attempt_id, saved
        await page.locator("#schedulerPlanningControls").evaluate("(node) => { node.open = true; }")
        await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=20_000)
        await page.locator("#schedulerReplanBuild").click()
        await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
        return await page.evaluate(
            """async () => {
              const db = await import("/src/db.js");
              const revisions = await db.getAllSchedulerPlanRevisions();
              const sessions = await db.getAllLearningSessions();
              const latest = revisions.slice().sort((left, right) =>
                Number(right.createdAt || 0) - Number(left.createdAt || 0)
              )[0];
              const today = latest?.dayPlans?.find((day) =>
                day.dateKey === latest.todayDateKey
              ) || latest?.dayPlans?.[0] || {};
              const summary = today.futureObligationSummary || {};
              const itemId = "exam-question:future-obligation-exam-question";
              return {
                unresolved: (summary.unresolved || []).some((item) => item.itemId === itemId),
                futureCandidate: (today.futureObligationItemIds || []).includes(itemId),
                reservedSessionPresent: sessions.some((session) =>
                  ["ready", "active", "paused"].includes(session.status) &&
                  (session.items || []).some((item) => item.id === itemId)
                ),
                satisfiedCount: summary.satisfiedCount || 0
              };
            }"""
        )

    # A later unsuccessful timed attempt supplies a real duration sample.
    # The obligation should now enter a timed session, but remain unresolved.
    failedTimed = await record_exam_attempt(
        "browser-exam-obligation-failed-timed",
        exam_seed["obligation"]["createdAt"] + 5_000,
        1,
        0.2
    )
    assert failedTimed["unresolved"] and failedTimed["futureCandidate"], failedTimed

    # A perfect mark with insufficient confidence is not enough to retire it.
    lowConfidence = await record_exam_attempt(
        "browser-exam-obligation-low-confidence",
        exam_seed["obligation"]["createdAt"] + 10_000,
        4,
        0.69
    )
    assert lowConfidence["unresolved"] and lowConfidence["reservedSessionPresent"], lowConfidence

    # Nor is a partial mark, even when the learner reports high confidence.
    partial = await record_exam_attempt(
        "browser-exam-obligation-partial",
        exam_seed["obligation"]["createdAt"] + 15_000,
        3,
        0.95
    )
    assert partial["unresolved"] and partial["reservedSessionPresent"], partial

    # Only later full-mark, high-confidence evidence retires the obligation.
    exam_retired = await record_exam_attempt(
        "browser-exam-obligation-success",
        exam_seed["obligation"]["createdAt"] + 20_000,
        4,
        0.95
    )
    assert not exam_retired["unresolved"], exam_retired
    assert not exam_retired["futureCandidate"], exam_retired
    assert exam_retired["reservedSessionPresent"], exam_retired
    assert exam_retired["satisfiedCount"] == 2, exam_retired
    print("PASS: exam-question obligations re-enter and retire only after later full-mark, high-confidence evidence")

    # A newer legacy revision without source watermarks must not hide the
    # latest comparable revision. Source-change detection and reconciliation
    # must select the same watermark-bearing baseline.
    legacy_seed = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.slice().sort((left, right) =>
            Number(right.createdAt || 0) - Number(left.createdAt || 0) ||
            Number(right.revisionNumber || 0) - Number(left.revisionNumber || 0)
          )[0];
          const legacy = {
            ...latest,
            id: "legacy-newer-without-watermarks",
            revisionNumber: Number(latest.revisionNumber || 0) + 1,
            createdAt: Date.now() + 1000
          };
          delete legacy.sourceWatermarks;
          await db.replaceSchedulerPlanRevisions([...revisions, legacy]);
          return { legacyId: legacy.id };
        }"""
    )
    assert legacy_seed["legacyId"] == "legacy-newer-without-watermarks", legacy_seed

    await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          await db.addTask({
            id: "legacy-revision-followup-task",
            title: "Follow-up after legacy Scheduler revision",
            subject: "Biology",
            subjectId,
            createdAt: Date.now(),
            done: false,
            importance: 3,
            dueDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
          });
        }""",
        seeded["subjectId"]
    )
    await page.locator("#schedulerPlanningControls").evaluate("(node) => { node.open = true; }")
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )
    await expect(page.locator("#schedulerPlanPanel")).to_be_hidden()

    severe = [error for error in browser_errors
              if error.startswith("[pageerror]") or "TypeError" in error or "ReferenceError" in error]
    assert severe == [], f"Browser errors: {severe[:5]}"
    print("PASS: meaningful source changes request a new revision without mutating the saved plan")

    await context.close()



async def test_scheduler_exam_attempt_roundtrip(browser, base_url):
    account_id = "browser-e2e-scheduler-exam-roundtrip"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "scheduler-exam-roundtrip@example.test",
            "name": "Scheduler Exam Roundtrip Test",
            "picture": ""
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    browser_errors = []
    page.on("pageerror", lambda error: browser_errors.append(str(error)))

    await seed_account(page, base_url, account_id, TOKEN_A)
    await page.goto(base_url + "/")
    await assert_ready(page, account_id)

    seeded = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const subject = await db.addSubject({ name: "Biology", level: "A-level" });
          const topic = await db.saveTopic({
            id: "active-transport",
            subjectId: subject.id,
            title: "Active transport"
          });
          const question = await db.saveExamQuestion({
            id: "scheduler-roundtrip-question",
            prompt: "Explain how active transport moves substances against a concentration gradient.",
            markScheme: "ATP hydrolysis supplies energy; carrier proteins change shape.",
            totalMarks: 2,
            captureExposure: "previously-seen",
            parts: [{
              id: "a",
              label: "(a)",
              prompt: "Explain the energy source.",
              marks: 2,
              skillIds: ["application"],
              topicIds: [topic.id]
            }],
            context: {
              subjectId: subject.id,
              topicIds: [topic.id],
              skillIds: ["application"]
            }
          });
          const evidenceModel = await import("/src/tools/examQuestionEvidence.js");
          const priorAttempt = evidenceModel.createExamQuestionAttemptEvidence({
            attemptId: "scheduler-roundtrip-prior-attempt",
            occurredAt: Date.now() - 86_400_000,
            sessionId: "scheduler-roundtrip-prior-session",
            questionId: question.id,
            questionVersion: question.contentVersion,
            mode: "topic-practice",
            exposure: "previously-seen",
            answeringTimeMs: 120_000,
            markingDwellMs: 5_000,
            confidence: 0.5,
            awardedMarks: 1,
            availableMarks: 2,
            markingStatus: "self-marked",
            markingSource: "learner",
            context: question.context
          });
          await db.persistExamQuestionAttempt(priorAttempt);
          return { subjectId: subject.id, questionId: question.id };
        }"""
    )

    await open_scheduler(page, planning=True)
    await expect(page.locator("#schedulerTool")).to_be_visible()
    await page.locator("#schedulerSubject").select_option(seeded["subjectId"])
    await page.locator("#schedulerActivities").select_option("exam-only")
    await page.locator("#schedulerExamMode").select_option("mixed")
    await page.locator("#schedulerAvailable").fill("20")
    await page.locator("#schedulerTarget").fill("10")
    await page.locator("#schedulerBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    resume_buttons = page.locator("#schedulerPlanList [data-action='resume']:visible")
    if await resume_buttons.count() == 0:
        diagnostic = await page.evaluate(
            """async () => {
              const db = await import("/src/db.js");
              const questions = await db.getAllExamQuestions();
              const revisions = await db.getAllSchedulerPlanRevisions();
              const sessions = await db.getAllLearningSessions();
              const latest = revisions.slice().sort((a, b) =>
                Number(b.createdAt || 0) - Number(a.createdAt || 0)
              )[0];
              return {
                questions: questions.map((q) => ({
                  id: q.id, status: q.status, subjectId: q.context?.subjectId,
                  captureExposure: q.captureExposure, totalMarks: q.totalMarks
                })),
                sessions: sessions.map((s) => ({ id: s.id, status: s.status, items: s.items })),
                candidateCounts: latest?.candidateCounts || null,
                dayPlans: latest?.dayPlans || null
              };
            }"""
        )
        raise AssertionError("Scheduler built no resumable Exam session: " + str(diagnostic))
    await resume_buttons.first.click()
    await expect(page.locator("#schedulerRunner")).to_be_visible()
    await expect(page.locator("#schedulerRunner [data-action='open-activity']")).to_be_visible()
    await page.locator("#schedulerRunner [data-action='open-activity']").click()

    await expect(page.locator("#examQuestionTool")).to_be_visible(timeout=20_000)
    await expect(page.locator("#eqReturnScheduler")).to_be_visible()
    await expect(page.locator("#eqDetail")).to_contain_text("Explain how active transport")
    await page.locator("#eqAttemptForm textarea[name='responseText']").fill(
        "It moves substances against the gradient using carrier proteins."
    )
    await page.locator("#eqAwardedMarks").fill("0")
    await page.locator("#eqAvailableMarks").fill("2")
    await page.locator("#eqConfidence").select_option("0.25")
    await page.locator("#eqAttemptForm").evaluate("(form) => form.requestSubmit()")
    await expect(page.locator("#eqStatus")).to_contain_text("Attempt saved")
    attempt = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const attempts = await db.getAllExamQuestionAttempts();
          const sessions = await db.getAllLearningSessions();
          return {
            attempt: attempts.filter((item) => item.target?.id === "scheduler-roundtrip-question")
              .sort((a, b) => Number(b.occurredAt || 0) - Number(a.occurredAt || 0))[0] || null,
            session: sessions.find((item) => item.items?.some((entry) =>
              entry.id === "exam-question:scheduler-roundtrip-question"
            )) || null
          };
        }"""
    )
    assert attempt["attempt"], attempt
    assert attempt["session"], attempt
    assert attempt["attempt"]["sessionId"] == attempt["session"]["id"], attempt
    assert attempt["attempt"]["outcome"]["awardedMarks"] == 0, attempt
    assert attempt["attempt"]["outcome"]["confidence"] == 0.25, attempt

    await page.locator("#eqReturnScheduler").click()
    await expect(page.locator("#schedulerTool")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerRunner")).to_be_visible()
    await page.locator("#schedulerPlanningControls").evaluate("(node) => { node.open = true; }")
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A new exam-question attempt or mark"
    )
    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=30_000)

    result = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const topicPolicy = await import("/src/tools/topicEvidencePolicy.js");
          const topics = await db.getAllTopics();
          const memoryEvidence = await db.getAllLearningEvidence();
          const attempts = await db.getAllExamQuestionAttempts();
          const summaries = topicPolicy.summarizeTopicEvidence(topics, memoryEvidence, attempts);
          const topicEvidence = summaries.find((item) => item.topicId === "active-transport") || null;
          const revisions = await db.getAllSchedulerPlanRevisions();
          const sessions = await db.getAllLearningSessions();
          const latest = revisions.slice().sort((a, b) =>
            Number(b.createdAt || 0) - Number(a.createdAt || 0)
          )[0];
          const attempt = attempts.find((item) => item.target?.id === "scheduler-roundtrip-question" &&
            item.outcome?.awardedMarks === 0);
          const planned = sessions.filter((session) =>
            session.id !== attempt?.sessionId &&
            session.status === "ready" &&
            (session.items || []).some((item) =>
              item.id === "exam-question:scheduler-roundtrip-question"
            )
          );
          return {
            topicEvidence: topicEvidence ? {
              examAttemptCount: topicEvidence.examAttemptCount,
              latestExamScoreRatio: topicEvidence.latestExamScoreRatio,
              memoryReviewCount: topicEvidence.memoryReviewCount
            } : null,
            revisionId: latest?.id || null,
            planned: planned.map((session) => ({
              status: session.status,
              item: session.items.find((item) =>
                item.id === "exam-question:scheduler-roundtrip-question"
              )
            })),
            attemptCount: attempts.length
          };
        }"""
    )
    assert result["revisionId"], result
    assert result["attemptCount"] == 2, result
    assert result["topicEvidence"] == {
        "examAttemptCount": 2,
        "latestExamScoreRatio": 0,
        "memoryReviewCount": 0
    }, result
    assert result["planned"], result
    decision = result["planned"][0]["item"]
    assert decision["decisionInputs"]["recentScoreRatio"] == 0.25, decision
    assert decision["decisionInputs"]["recentConfidence"] == 0.375, decision
    assert "recent-mark-loss" in [
        factor.get("code")
        for factor in decision["decisionInputs"].get("factors", [])
    ], decision

    severe = [error for error in browser_errors
              if "TypeError" in error or "ReferenceError" in error or "SyntaxError" in error]
    assert severe == [], severe[:5]
    print("PASS: Scheduler launches the canonical Exam question, snapshots Topic evidence, and reprioritises from the saved outcome")
    await context.close()


async def test_scheduler_memory_retention_feedback(browser, base_url):
    account_id = "browser-e2e-scheduler-memory-retention"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "scheduler-memory-retention@example.test",
            "name": "Scheduler Memory Retention Test",
            "picture": ""
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    browser_errors = []
    page.on("pageerror", lambda error: browser_errors.append(str(error)))

    await seed_account(page, base_url, account_id, TOKEN_A)
    await page.goto(base_url + "/")
    await assert_ready(page, account_id)

    seeded = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const lifecycle = await import("/src/tools/learningSessionLifecycle.js");
          const retention = await import("/src/tools/retentionCalibrationPolicy.js");
          const subject = await db.addSubject({ name: "Biology", level: "A-level" });
          const card = await db.addCard({
            id: "scheduler-retention-card",
            front: "What is active transport?",
            back: "Movement against a concentration gradient using energy.",
            deck: subject.key,
            meta: {
              nextReview: 0,
              reviewCount: 5,
              U: 0.2,
              S: 5,
              D: 2,
              recentGrades: ["easy", "easy", "kinda"]
            }
          });
          const now = Date.now();
          const pending = retention.createRetentionPrediction({
            id: "scheduler-retention-pending-forecast",
            target: { kind: "card", id: card.id },
            predictedRecallProbability: 0.9,
            predictedAt: now - 24 * 60 * 60 * 1000,
            scheduledFor: now + 30 * 60 * 1000,
            modelVersion: "memory-exponential-survival-v1",
            context: { subjectId: subject.id, actionType: "retrieval" },
            assumptions: {
              contextSubjectId: subject.id,
              contextActionType: "retrieval"
            }
          });
          pending.available = true;
          let previous = lifecycle.createLearningSession({
            id: "scheduler-retention-prior-session",
            planId: "scheduler-retention-seed-plan",
            planSession: {
              index: 0,
              items: [{
                id: "memory:" + card.id,
                activity: "memory",
                kind: "flashcard",
                estimatedDurationMs: 60_000,
                priorityScore: 1
              }]
            },
            context: { subjectId: subject.id, subjectKey: subject.key },
            now: now - 2 * 24 * 60 * 60 * 1000
          });
          previous = lifecycle.startLearningSession(previous, {
            now: now - 2 * 24 * 60 * 60 * 1000
          });
          previous = lifecycle.recordFirstPassOutcome(previous, {
            itemId: "memory:" + card.id,
            outcome: "correct",
            confidence: 1,
            retentionPrediction: pending,
            now: now - 2 * 24 * 60 * 60 * 1000 + 1000
          });
          await db.saveLearningSession(previous);

          const current = lifecycle.createLearningSession({
            id: "scheduler-retention-current-session",
            planId: "scheduler-retention-live-plan",
            planSession: {
              index: 0,
              items: [{
                id: "memory:" + card.id,
                activity: "memory",
                kind: "flashcard",
                estimatedDurationMs: 60_000,
                priorityScore: 1
              }]
            },
            context: { subjectId: subject.id, subjectKey: subject.key },
            now
          });
          await db.saveLearningSession(current);
          return { subjectId: subject.id, subjectKey: subject.key, cardId: card.id };
        }"""
    )

    await open_scheduler(page, planning=True)
    await expect(page.locator("#schedulerTool")).to_be_visible()
    resume = page.locator(
        '#schedulerSavedSessions [data-action="resume"][data-session-id="scheduler-retention-current-session"]'
    )
    await expect(resume).to_be_visible(timeout=20_000)
    await resume.click()
    await expect(page.locator("#schedulerRunner")).to_be_visible()
    await page.locator(
        '#schedulerRunner [data-action="open-activity"][data-item-id="memory:scheduler-retention-card"]'
    ).click()

    await expect(page.locator("#memoryTool")).to_be_visible(timeout=20_000)
    await expect(page.locator("#returnToSchedulerBtn")).to_be_visible()
    await expect(page.locator("#flashcardContent")).to_contain_text("What is active transport?")
    await page.keyboard.press("Space")
    await expect(page.locator("#gradeDidntKnowBtn")).to_be_visible()
    await page.locator("#gradeDidntKnowBtn").click()
    await page.locator("#returnToSchedulerBtn").click()

    await expect(page.locator("#schedulerTool")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerRunner")).to_be_visible()
    await page.locator("#schedulerRunner [data-action='record-first-pass']").click()
    await expect(page.locator("#schedulerStatus")).to_contain_text("First-pass result saved")

    result = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const history = await import("/src/tools/retentionCalibrationHistory.js");
          const sessions = await db.getAllLearningSessions();
          const evidence = await db.getAllLearningEvidence();
          const current = sessions.find((session) =>
            session.id === "scheduler-retention-current-session"
          );
          const event = (current?.events || []).find((entry) =>
            entry.type === "first-pass-outcome-recorded" && entry.retentionEvaluation
          );
          const replay = history.rebuildRetentionCalibrationStates(sessions);
          const state = history.getRetentionCalibrationState(replay, {
            kind: "card",
            id: "scheduler-retention-card"
          });
          return {
            event: event ? {
              predictionId: event.retentionEvaluation.predictionId,
              target: event.retentionEvaluation.target,
              comparable: event.retentionEvaluation.comparable,
              predictionError: event.retentionEvaluation.predictionError,
              update: event.retentionCalibrationUpdate,
              nextForecast: event.retentionPrediction
            } : null,
            evidence: evidence.filter((row) =>
              row.target?.id === "scheduler-retention-card"
            ).map((row) => ({
              sessionId: row.sessionId,
              grade: row.outcome?.grade
            })),
            replay: {
              replayedEvaluations: replay.diagnostics.replayedEvaluations,
              snapshotMismatches: replay.diagnostics.snapshotMismatches.length,
              effectiveObservationCount: state.effectiveObservationCount,
              intervalMultiplier: state.intervalMultiplier
            }
          };
        }"""
    )
    assert result["event"], result
    assert result["event"]["predictionId"] == "scheduler-retention-pending-forecast", result
    assert result["event"]["target"] == {"kind": "card", "id": "scheduler-retention-card"}, result
    assert result["event"]["comparable"] is True, result
    assert result["event"]["predictionError"] < 0, result
    assert result["event"]["update"]["effectiveObservationCount"] == 1, result
    assert result["evidence"][-1]["sessionId"] == "scheduler-retention-current-session", result
    assert result["evidence"][-1]["grade"] == "didnt_know", result
    assert result["replay"]["replayedEvaluations"] == 1, result
    assert result["replay"]["snapshotMismatches"] == 0, result
    assert result["replay"]["effectiveObservationCount"] == 1, result

    severe = [error for error in browser_errors
              if "TypeError" in error or "ReferenceError" in error or "SyntaxError" in error]
    assert severe == [], severe[:5]
    print("PASS: Scheduler-launched Memory retrieval persists forecast evaluation and deterministic calibration replay")
    await context.close()


async def test_scheduler_deleted_memory_source(browser, base_url):
    account_id = "browser-e2e-scheduler-deleted-memory-target"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "scheduler-deleted-target@example.test",
            "name": "Scheduler Deleted Target Test",
            "picture": ""
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    await seed_account(page, base_url, account_id, TOKEN_A)
    await page.goto(base_url + "/")
    await assert_ready(page, account_id)

    seeded = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const lifecycle = await import("/src/tools/learningSessionLifecycle.js");
          const subject = await db.addSubject({ name: "Biology", level: "A-level" });
          const planned = await db.addCard({
            id: "scheduler-deleted-planned-card",
            front: "PLANNED CARD THAT WILL BE DELETED",
            back: "This card must not be replaced by another card.",
            deck: subject.key,
            meta: { nextReview: 0, reviewCount: 0 }
          });
          await db.addCard({
            id: "scheduler-deleted-unrelated-card",
            front: "UNRELATED CARD MUST NEVER LEAK",
            back: "This is not the Scheduler target.",
            deck: subject.key,
            meta: { nextReview: 0, reviewCount: 0 }
          });
          const now = Date.now();
          const valid = await db.addCard({
            id: "scheduler-second-prepared-card",
            front: "VALID SECOND PREPARED CARD",
            back: "This is the exact target of the second prepared session.",
            deck: subject.key,
            meta: { nextReview: 0, reviewCount: 0 }
          });
          const plannedAnalysis = await db.addNode({
            id: "scheduler-deleted-planned-analysis",
            type: "analysis",
            analysis: "PLANNED ANALYSIS THAT WILL BE DELETED",
            subject: subject.key,
            subjectId: subject.id
          });
          const session = lifecycle.createLearningSession({
            id: "scheduler-deleted-target-session",
            planId: "scheduler-deleted-target-plan",
            planSession: {
              index: 0,
              items: [{
                id: "memory:" + planned.id,
                activity: "memory",
                kind: "flashcard",
                estimatedDurationMs: 60_000,
                priorityScore: 0.8
              }]
            },
            context: { subjectId: subject.id, subjectKey: subject.key },
            now
          });
          const secondSession = lifecycle.createLearningSession({
            id: "scheduler-second-prepared-session",
            planId: "scheduler-deleted-target-plan",
            planSession: {
              index: 1,
              items: [{
                id: "memory:" + valid.id,
                activity: "memory",
                kind: "flashcard",
                estimatedDurationMs: 60_000,
                priorityScore: 0.7
              }]
            },
            context: { subjectId: subject.id, subjectKey: subject.key },
            now: now + 1
          });
          const analysisSession = lifecycle.createLearningSession({
            id: "scheduler-deleted-analysis-session",
            planId: "scheduler-deleted-target-plan",
            planSession: {
              index: 2,
              items: [{
                id: "memory:" + plannedAnalysis.id,
                activity: "memory",
                kind: "analysis",
                estimatedDurationMs: 60_000,
                priorityScore: 0.6
              }]
            },
            context: { subjectId: subject.id, subjectKey: subject.key },
            now: now + 2
          });
          await db.saveLearningSession(session);
          await db.saveLearningSession(secondSession);
          await db.saveLearningSession(analysisSession);
          await db.deleteCard(planned.id);
          await db.deleteNode(plannedAnalysis.id);
          return {
            subjectId: subject.id,
            subjectKey: subject.key,
            sessionId: session.id,
            secondSessionId: secondSession.id,
            analysisSessionId: analysisSession.id,
            secondCardId: valid.id
          };
        }"""
    )

    await open_scheduler(page, planning=True)
    await expect(page.locator("#schedulerTool")).to_be_visible()
    await expect(page.locator(
        '#schedulerSavedSessions [data-action="resume"][data-session-id="scheduler-deleted-target-session"]'
    )).to_be_visible(timeout=20_000)
    await page.locator(
        '#schedulerSavedSessions [data-action="resume"][data-session-id="scheduler-deleted-target-session"]'
    ).click()
    await expect(page.locator("#schedulerRunner")).to_be_visible()
    await expect(page.locator(
        '#schedulerRunner [data-action="open-activity"][data-item-id="memory:scheduler-deleted-planned-card"]'
    )).to_be_visible()
    await page.locator(
        '#schedulerRunner [data-action="open-activity"][data-item-id="memory:scheduler-deleted-planned-card"]'
    ).click()

    await expect(page.locator("#memoryTool")).to_be_visible(timeout=20_000)
    await expect(page.locator("#returnToSchedulerBtn")).to_be_visible()
    await expect(page.locator("#flashcardContent")).to_contain_text(
        "This planned Memory item is no longer available."
    )
    await expect(page.locator("#flashcardBackContent")).to_contain_text(
        "No other Memory items have been loaded."
    )
    memory_text = await page.locator("#memoryTool").inner_text()
    assert "UNRELATED CARD MUST NEVER LEAK" not in memory_text, memory_text
    assert "PLANNED CARD THAT WILL BE DELETED" not in memory_text, memory_text

    await page.locator("#returnToSchedulerBtn").click()
    await expect(page.locator("#schedulerTool")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerRunner")).to_be_visible()
    await expect(page.locator("#schedulerRunner")).to_contain_text(
        "Biology (A-level) · Micro-session 0"
    )
    await expect(page.locator(
        '#schedulerRunner [data-action="open-activity"][data-item-id="memory:scheduler-deleted-planned-card"]'
    )).to_be_visible()

    second_resume = page.locator(
        '#schedulerSavedSessions [data-action="resume"][data-session-id="scheduler-second-prepared-session"]'
    )
    await expect(second_resume).to_be_visible()

    # Deleted analysis targets must fail closed just like deleted cards; they
    # must not silently fall back to the subject's unrelated Memory queue.
    analysis_resume = page.locator(
        '#schedulerSavedSessions [data-action="resume"][data-session-id="scheduler-deleted-analysis-session"]'
    )
    await expect(analysis_resume).to_be_visible()
    await analysis_resume.click()
    await expect(page.locator("#schedulerRunner")).to_be_visible()
    analysis_action = page.locator(
        '#schedulerRunner [data-action="open-activity"][data-item-id="memory:scheduler-deleted-planned-analysis"]'
    )
    try:
        await expect(analysis_action).to_be_visible(timeout=15_000)
    except AssertionError:
        analysis_runner_debug = await page.evaluate(
            """async () => {
              const db = await import("/src/db.js");
              const session = await db.getLearningSession("scheduler-deleted-analysis-session");
              const runner = document.getElementById("schedulerRunner");
              return {
                session: session ? {
                  status: session.status,
                  phase: session.phase,
                  currentItemId: session.currentItemId,
                  items: session.items.map(item => ({
                    id: item.id, activity: item.activity, kind: item.kind,
                    firstPass: item.firstPass
                  }))
                } : null,
                runnerText: runner?.innerText || "",
                runnerHtml: runner?.innerHTML || ""
              };
            }"""
        )
        raise AssertionError(analysis_runner_debug)
    await page.locator(
        '#schedulerRunner [data-action="open-activity"][data-item-id="memory:scheduler-deleted-planned-analysis"]'
    ).click()
    await expect(page.locator("#memoryTool")).to_be_visible(timeout=20_000)
    await expect(page.locator("#flashcardContent")).to_contain_text(
        "This planned Memory item is no longer available."
    )
    await expect(page.locator("#flashcardBackContent")).to_contain_text(
        "No other Memory items have been loaded."
    )
    analysis_memory_text = await page.locator("#memoryTool").inner_text()
    assert "UNRELATED CARD MUST NEVER LEAK" not in analysis_memory_text, analysis_memory_text
    assert "PLANNED ANALYSIS THAT WILL BE DELETED" not in analysis_memory_text, analysis_memory_text
    await page.locator("#returnToSchedulerBtn").click()
    await expect(page.locator("#schedulerTool")).to_be_visible(timeout=20_000)

    prepared = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const sessions = await db.getAllLearningSessions();
          return sessions.filter((session) => [
            "scheduler-deleted-target-session",
            "scheduler-second-prepared-session",
            "scheduler-deleted-analysis-session"
          ].includes(session.id)).map((session) => ({
            id: session.id,
            status: session.status,
            planSessionIndex: session.planSessionIndex,
            itemIds: (session.items || []).map((item) => item.id)
          }));
        }"""
    )
    by_id = {session["id"]: session for session in prepared}
    assert by_id["scheduler-deleted-target-session"]["status"] == "active", prepared
    assert by_id["scheduler-deleted-target-session"]["itemIds"] == [
        "memory:scheduler-deleted-planned-card"
    ], prepared
    assert by_id["scheduler-second-prepared-session"]["status"] == "ready", prepared
    assert by_id["scheduler-second-prepared-session"]["planSessionIndex"] == 1, prepared
    assert by_id["scheduler-second-prepared-session"]["itemIds"] == [
        "memory:scheduler-second-prepared-card"
    ], prepared
    assert by_id["scheduler-deleted-analysis-session"]["status"] == "active", prepared
    assert by_id["scheduler-deleted-analysis-session"]["itemIds"] == [
        "memory:scheduler-deleted-planned-analysis"
    ], prepared
    print("PASS: deleted card and analysis Memory sources fail closed without widening the queue; prepared sessions remain intact")
    await context.close()


async def test_scheduler_topic_assessment_and_retention(browser, base_url):
    account_id = "browser-e2e-scheduler-topic-assessment"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "scheduler-topic-assessment@example.test",
            "name": "Scheduler Topic Assessment Test",
            "picture": ""
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    browser_errors = []
    page.on("pageerror", lambda error: browser_errors.append(str(error)))

    await seed_account(page, base_url, account_id, TOKEN_A)
    await page.goto(base_url + "/")
    await assert_ready(page, account_id)

    seeded = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const subject = await db.addSubject({ name: "Biology", level: "A-level" });
          const topic = await db.saveTopic({
            id: "scheduler-topic-assessment",
            subjectId: subject.id,
            title: "Membrane transport",
            status: "active"
          });
          const card = await db.addCard({
            id: "scheduler-topic-linked-card",
            front: "What is active transport?",
            back: "Movement against a concentration gradient using energy.",
            deck: subject.key,
            subjectId: subject.id,
            topicIds: [topic.id],
            tags: [],
            meta: {
              nextReview: 0,
              reviewCount: 0,
              U: 0.7,
              S: 0.5,
              D: 2,
              recentGrades: []
            }
          });
          return { subjectId: subject.id, topicId: topic.id, cardId: card.id };
        }"""
    )

    await open_scheduler(page, planning=True)
    await expect(page.locator("#schedulerTool")).to_be_visible()
    await page.locator("#schedulerSubject").select_option(seeded["subjectId"])
    await page.locator("#schedulerActivities").select_option("memory-only")
    await page.locator("#schedulerAvailable").fill("30")
    await page.locator("#schedulerTarget").fill("15")
    await page.locator("#schedulerBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    plan_text = await page.locator("#schedulerPlanList").inner_text()
    assert "What is active transport?" in plan_text, plan_text

    # A change to same-day readiness invalidates the old immutable plan.
    await page.locator("#schedulerReadiness").select_option("low")
    await page.locator("#schedulerPlanningControls").evaluate("(node) => { node.open = true; }")
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible()
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "Today's reported study readiness changed."
    )
    await expect(page.locator("#schedulerPlanPanel")).to_be_hidden()
    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
    await expect(page.locator("#schedulerPlanPanel")).to_contain_text("Reported readiness today: low")

    readiness_replan = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.slice().sort((left, right) =>
            Number(right.createdAt || 0) - Number(left.createdAt || 0) ||
            Number(right.revisionNumber || 0) - Number(left.revisionNumber || 0)
          )[0];
          return {
            reasons: (latest?.replanTriggers || []).map((trigger) => trigger.reason),
            readiness: latest?.dayPlans?.[0]?.workload?.readiness || null
          };
        }"""
    )
    assert "Today's reported study readiness changed." in readiness_replan["reasons"], readiness_replan
    assert readiness_replan["readiness"] == "low", readiness_replan

    # Assessments map directly to canonical Topics; no separate target taxonomy.
    await page.locator("#schedulerAssessmentPanel > summary").click()
    await page.locator("#schedulerAssessmentTitle").fill("Biology end-of-topic assessment")
    await page.locator("#schedulerAssessmentDate").fill("2027-01-01")
    await page.locator("#schedulerAssessmentTopics").select_option(seeded["topicId"])
    await page.locator("#schedulerAssessmentSave").click()
    await expect(page.locator("#schedulerAssessmentList")).to_contain_text(
        "Biology end-of-topic assessment"
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "An assessment date, status or Topic mapping changed."
    )
    await expect(page.locator("#schedulerPlanPanel")).to_be_hidden()
    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)

    evidence = await page.evaluate(
        """async (cardId) => {
          const db = await import("/src/db.js");
          const assessments = await db.getAllAssessments();
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.slice().sort((left, right) =>
            Number(right.createdAt || 0) - Number(left.createdAt || 0)
          )[0];
          const retentionDecision = revisions.flatMap((revision) =>
            (revision.dayPlans || []).flatMap((day) => day.memoryRetentionDecisions || [])
          ).find((decision) => decision.itemId === cardId);
          const card = await db.getCard(cardId);
          return {
            assessmentCount: assessments.length,
            topicIds: assessments[0]?.topicIds || [],
            sourceWatermarkCount: latest?.sourceWatermarks?.sources?.find((item) =>
              item.store === "assessments"
            )?.recordCount ?? null,
            cardTopicIds: card?.topicIds || [],
            retentionDecision: retentionDecision || null,
            retentionPolicyVersion: retentionDecision?.retentionRiskPolicyVersion ?? null
          };
        }""",
        seeded["cardId"]
    )
    assert evidence["assessmentCount"] == 1, evidence
    assert evidence["topicIds"] == [seeded["topicId"]], evidence
    assert evidence["sourceWatermarkCount"] == 1, evidence
    assert evidence["cardTopicIds"] == [seeded["topicId"]], evidence
    assert "Biology end-of-topic assessment" in await page.locator("#schedulerTopicRecommendations").inner_text()
    assert evidence["retentionDecision"] is not None, evidence
    assert evidence["retentionDecision"]["doesNotModifyLiveMemorySrs"] is True, evidence
    assert evidence["retentionDecision"]["forecastReason"] == "no-confident-retrieval-anchor", evidence
    assert evidence["retentionDecision"]["retentionRiskContribution"] == 0, evidence
    assert evidence["retentionPolicyVersion"] == 1, evidence

    severe = [error for error in browser_errors if "TypeError" in error or "ReferenceError" in error]
    assert severe == [], f"Browser errors: {severe[:5]}"
    print("PASS: Scheduler uses direct Topic associations, explicit assessment mappings and source-watermarked replanning")
    print("PASS: Topic-linked Memory remains eligible and retention diagnostics do not modify live SRS")
    await context.close()


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_scheduler_replan_prompt(browser, base_url)
                await test_scheduler_exam_attempt_roundtrip(browser, base_url)
                await test_scheduler_memory_retention_feedback(browser, base_url)
                await test_scheduler_deleted_memory_source(browser, base_url)
                await test_scheduler_topic_assessment_and_retention(browser, base_url)
                print("scheduler_replanning.py: PASS")
            finally:
                await browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
