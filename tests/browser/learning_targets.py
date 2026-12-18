from __future__ import annotations

import asyncio

from playwright.async_api import async_playwright

from account_lifecycle import (
    BackendMock,
    TOKEN_A,
    assert_ready,
    configure_context,
    seed_account,
    start_static_server,
)


async def test_learning_target_mapping(browser, base_url):
    account_id = "browser-e2e-learning-targets"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "learning-targets@example.test",
            "name": "Learning Target Test",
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
          await db.addCard({
            id: "learning-target-card",
            front: "Define osmosis.",
            back: "Net movement of water across a partially permeable membrane.",
            deck: subject.key,
            tags: ["osmosis", "membranes"],
            meta: { nextReview: 0, U: 0.7, S: 0.5, D: 2, reviewCount: 1, recentGrades: [] }
          });
          const card = await db.getCard("learning-target-card");
          const { createMemoryAttemptEvidence } = await import("/src/learningEvidence.js");
          const memoryEvidence = createMemoryAttemptEvidence({
            attemptId: "learning-target-memory-attempt",
            occurredAt: 1000,
            sessionId: "learning-target-seed-session",
            targetKind: "card",
            targetId: card.id,
            grade: "easy",
            observedResponseTimeMs: 4200,
            responseTimeMsUsedForSrs: 4200,
            answerReviewDwellMs: 900,
            memoryBefore: card.meta,
            memoryAfter: card.meta,
            profileBefore: {},
            profileAfter: {},
            context: { subjectId: subject.id }
          });
          await db.persistMemoryAttempt({
            targetKind: "card",
            targetRecord: card,
            evidence: memoryEvidence,
            learnerProfile: {}
          });

          const question = await db.saveExamQuestion({
            id: "learning-target-question",
            prompt: "Explain osmosis in a plant cell.",
            totalMarks: 2,
            parts: [{
              id: "a",
              label: "(a)",
              prompt: "Explain the movement of water.",
              marks: 2,
              topicIds: ["osmosis"],
              skillIds: ["explanation"]
            }],
            context: {
              subjectId: subject.id,
              topicIds: ["membranes"],
              skillIds: ["explanation"]
            }
          });
          const { createExamQuestionAttemptEvidence } = await import("/src/tools/examQuestionEvidence.js");
          const examEvidence = createExamQuestionAttemptEvidence({
            attemptId: "learning-target-exam-attempt",
            sessionId: "learning-target-seed-session",
            questionId: question.id,
            questionVersion: question.contentVersion,
            mode: "topic-practice",
            exposure: "unknown",
            answeringTimeMs: 32000,
            markingDwellMs: 4000,
            confidence: 0.75,
            awardedMarks: 1,
            availableMarks: 2,
            parts: [{
              partId: "a",
              awardedMarks: 1,
              availableMarks: 2,
              skillIds: ["explanation"]
            }],
            markingStatus: "self-marked",
            markingSource: "learner",
            context: { subjectId: subject.id }
          });
          await db.persistExamQuestionAttempt(examEvidence);
          return { subjectId: subject.id, questionId: question.id };
        }"""
    )

    await page.locator('.tool-btn[data-tool="learningTargets"]').click()
    await page.locator("#ltCreateForm").wait_for(state="visible", timeout=15_000)
    await page.locator("#ltCreateSubject").select_option(seeded["subjectId"])
    await page.locator("#ltCreateKind").select_option("concept")
    await page.locator("#ltCreateTitle").fill("Osmosis")
    await page.locator("#ltCreateDescription").fill(
        "Understand and apply water movement across partially permeable membranes."
    )
    await page.locator("#ltCreateImportance").select_option("high")
    await page.locator("#ltCreateForm button[type='submit']").click()
    await page.locator('.lt-target-row:has-text("Osmosis")').wait_for(
        state="visible", timeout=15_000
    )
    assert await page.locator("#ltSelectedTitle").inner_text() == "Osmosis"
    assert await page.locator("#ltSelectedImportance").input_value() == "high"
    await page.locator("#ltSelectedImportance").select_option("low")
    await page.locator("#ltSaveImportance").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          const targets = await db.getAllLearningTargets();
          const target = targets.find((row) => row.title === "Osmosis");
          return target?.importance === "low";
        }""",
        timeout=15_000
    )
    assert "No practice items are linked" in await page.locator("#ltLinksList").inner_text()

    await page.locator("#ltSourceKind").select_option("exam-question")
    await page.locator("#ltSourceItem").select_option(seeded["questionId"])
    await page.locator("#ltSourcePart").select_option("a")
    clues = await page.locator("#ltMappingClues").inner_text()
    assert "osmosis" in clues and "explanation" in clues, clues
    assert "not target links" in clues, clues
    await page.locator("#ltRelationship").select_option("assesses")
    await page.locator("#ltDimension").select_option("application")
    await page.locator("#ltLinkForm button[type='submit']").click()
    await page.wait_for_function(
        "() => document.querySelector('#ltLinksList')?.innerText.includes('Part a')",
        timeout=15_000
    )

    await page.locator("#ltSourceKind").select_option("memory-card")
    await page.locator("#ltSourceItem").select_option("learning-target-card")
    memory_clues = await page.locator("#ltMappingClues").inner_text()
    assert "osmosis" in memory_clues, memory_clues
    await page.locator("#ltRelationship").select_option("practises")
    await page.locator("#ltDimension").select_option("retrieval")
    await page.locator("#ltLinkForm button[type='submit']").click()

    await page.wait_for_function(
        """() => {
          const text = document.querySelector("#ltEvidenceSummary")?.innerText || "";
          return text.includes("Independent retrieval") && text.includes("Application") &&
            text.includes("2 source event");
        }""",
        timeout=15_000
    )
    await page.wait_for_function(
        """() => {
          const text = document.querySelector("#ltLifecycleSummary")?.innerText || "";
          return text.includes("Overall diagnostic stage") &&
            text.includes("Acquisition") &&
            text.includes("Independent retrieval") &&
            text.includes("Consolidation") &&
            text.includes("Application");
        }""",
        timeout=15_000
    )
    lifecycle_text = await page.locator("#ltLifecycleSummary").inner_text()
    assert "does not change Scheduler order" in lifecycle_text, lifecycle_text

    state = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const targets = await db.getAllLearningTargets();
          const links = await db.getAllPracticeTargetLinks();
          const projection = await db.getLearningTargetEvidenceProjection();
          const target = targets.find((row) => row.title === "Osmosis");
          const profile = projection.profilesByTargetId.get(target.id);
          return {
            target,
            links: links.map((link) => ({
              targetId: link.targetId,
              practiceItem: link.practiceItem,
              dimension: link.dimension,
              relationship: link.relationship
            })),
            dimensions: Object.fromEntries(Object.entries(profile.byDimension)
              .map(([key, rows]) => [key, rows.length])),
            sourceEvidenceCount: profile.sourceEvidenceCount
          };
        }"""
    )
    assert len(state["links"]) == 2, state
    assert any(link["practiceItem"].get("partId") == "a" and
               link["dimension"] == "application" for link in state["links"]), state
    assert any(link["practiceItem"]["kind"] == "memory-card" and
               link["dimension"] == "retrieval" for link in state["links"]), state
    assert state["dimensions"]["application"] == 1, state
    assert state["dimensions"]["retrieval"] == 1, state
    assert state["sourceEvidenceCount"] == 2, state

    page.once("dialog", lambda dialog: asyncio.create_task(dialog.accept()))
    await page.locator("#ltDeleteTarget").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllLearningTargets()).length === 0 &&
            (await db.getAllPracticeTargetLinks()).length === 0;
        }""",
        timeout=15_000
    )
    preserved = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return {
            card: await db.getCard("learning-target-card"),
            question: await db.getExamQuestion("learning-target-question"),
            memoryEvidence: await db.getAllLearningEvidence(),
            examEvidence: await db.getAllExamQuestionAttempts()
          };
        }"""
    )
    assert preserved["card"] is not None, preserved
    assert preserved["question"] is not None, preserved
    assert any(row["id"] == "learning-target-memory-attempt" for row in preserved["memoryEvidence"]), preserved
    assert any(row["id"] == "learning-target-exam-attempt" for row in preserved["examEvidence"]), preserved
    assert not browser_errors, browser_errors

    print("PASS: target tool confirms Memory and question-part mappings and projects native evidence")
    print("PASS: deleting a target removes only its associations, preserving canonical items and attempts")
    await context.close()


async def test_learning_target_mapping_edits_and_lifecycle(browser, base_url):
    account_id = "browser-e2e-learning-targets-lifecycle"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "learning-targets-lifecycle@example.test",
            "name": "Learning Target Lifecycle Test",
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
          await db.addCard({
            id: "lt-lifecycle-card",
            front: "State the role of ATP in active transport.",
            back: "ATP hydrolysis supplies energy to move substances against a concentration gradient.",
            deck: subject.key,
            tags: ["transport", "atp"],
            meta: { nextReview: 0, U: 0.7, S: 0.5, D: 2, reviewCount: 1, recentGrades: [] }
          });
          const card = await db.getCard("lt-lifecycle-card");
          const { createMemoryAttemptEvidence } = await import("/src/learningEvidence.js");
          const memoryEvidence = createMemoryAttemptEvidence({
            attemptId: "lt-lifecycle-memory-attempt",
            occurredAt: 1000,
            sessionId: "lt-lifecycle-seed-session",
            targetKind: "card",
            targetId: card.id,
            grade: "easy",
            observedResponseTimeMs: 4200,
            responseTimeMsUsedForSrs: 4200,
            answerReviewDwellMs: 900,
            memoryBefore: card.meta,
            memoryAfter: card.meta,
            profileBefore: {},
            profileAfter: {},
            context: { subjectId: subject.id }
          });
          await db.persistMemoryAttempt({
            targetKind: "card",
            targetRecord: card,
            evidence: memoryEvidence,
            learnerProfile: {}
          });

          const question = await db.saveExamQuestion({
            id: "lt-lifecycle-question",
            prompt: "Explain how ATP powers active transport.",
            totalMarks: 2,
            parts: [{
              id: "a",
              label: "(a)",
              prompt: "Explain the movement of substances.",
              marks: 2,
              topicIds: ["transport"],
              skillIds: ["explanation"]
            }],
            context: {
              subjectId: subject.id,
              topicIds: ["membranes"],
              skillIds: ["explanation"]
            }
          });
          const { createExamQuestionAttemptEvidence } = await import("/src/tools/examQuestionEvidence.js");
          const examEvidence = createExamQuestionAttemptEvidence({
            attemptId: "lt-lifecycle-exam-attempt",
            sessionId: "lt-lifecycle-seed-session",
            questionId: question.id,
            questionVersion: question.contentVersion,
            mode: "topic-practice",
            exposure: "unknown",
            answeringTimeMs: 32000,
            markingDwellMs: 4000,
            confidence: 0.75,
            awardedMarks: 1,
            availableMarks: 2,
            parts: [{
              partId: "a",
              awardedMarks: 1,
              availableMarks: 2,
              skillIds: ["explanation"]
            }],
            markingStatus: "self-marked",
            markingSource: "learner",
            context: { subjectId: subject.id }
          });
          await db.persistExamQuestionAttempt(examEvidence);
          return { subjectId: subject.id, questionId: question.id, cardId: card.id };
        }"""
    )

    async def read_state():
        return await page.evaluate(
            """async () => {
              const db = await import("/src/db.js");
              const targets = await db.getAllLearningTargets();
              const links = await db.getAllPracticeTargetLinks();
              const projection = await db.getLearningTargetEvidenceProjection();
              const lifecycle = await db.getLearningTargetLifecycleProjection();
              const memoryEvidence = await db.getAllLearningEvidence();
              const examEvidence = await db.getAllExamQuestionAttempts();
              const card = await db.getCard("lt-lifecycle-card");
              const question = await db.getExamQuestion("lt-lifecycle-question");
              return {
                targets: targets.map((target) => {
                  const profile = projection.profilesByTargetId.get(target.id);
                  return {
                    id: target.id,
                    title: target.title,
                    status: target.status,
                    links: links.filter((link) => link.targetId === target.id).map((link) => ({
                      id: link.id,
                      practiceItem: link.practiceItem,
                      relationship: link.relationship,
                      dimension: link.dimension
                    })),
                    evidence: profile ? {
                      sourceEvidenceCount: profile.sourceEvidenceCount,
                      associationObservationCount: profile.associationObservationCount,
                      byDimension: Object.fromEntries(Object.entries(profile.byDimension)
                        .map(([key, rows]) => [key, rows.length])),
                      unassigned: profile.unassigned.length
                    } : null,
                    lifecycleActive: !!lifecycle.profilesByTargetId.get(target.id)
                  };
                }),
                linkCount: links.length,
                card: card ? { id: card.id, front: card.front } : null,
                question: question ? {
                  id: question.id,
                  prompt: question.prompt,
                  contentVersion: question.contentVersion,
                  contentHistory: (question.contentHistory || []).map((entry) => ({
                    prompt: entry.prompt,
                    version: entry.version
                  }))
                } : null,
                memoryEvidenceIds: memoryEvidence.map((row) => row.id),
                examAttempts: examEvidence.map((row) => ({
                  id: row.id,
                  questionVersion: row.questionVersion,
                  awardedMarks: row.outcome?.awardedMarks ?? null,
                  availableMarks: row.outcome?.availableMarks ?? null,
                  scoreRatio: row.outcome?.scoreRatio ?? null
                }))
              };
            }"""
        )

    def target_by_title(state, title):
        return next(item for item in state["targets"] if item["title"] == title)

    await page.locator('.tool-btn[data-tool="learningTargets"]').click()
    await page.locator("#ltCreateForm").wait_for(state="visible", timeout=15_000)
    for title, description in [
        ("Osmosis", "Water movement across partially permeable membranes."),
        ("Membrane Transport", "Explain how substances cross cell membranes.")
    ]:
        await page.locator("#ltCreateSubject").select_option(seeded["subjectId"])
        await page.locator("#ltCreateKind").select_option("concept")
        await page.locator("#ltCreateTitle").fill(title)
        await page.locator("#ltCreateDescription").fill(description)
        await page.locator("#ltCreateForm button[type='submit']").click()
        await page.locator(".lt-target-row", has_text=title).wait_for(
            state="visible", timeout=15_000
        )

    # Explicit prerequisite management is learner-confirmed, subject-local and cycle-safe.
    await page.locator('.lt-target-row:has-text("Membrane Transport")').click()
    await page.wait_for_function(
        "() => document.querySelector('#ltSelectedTitle')?.textContent === 'Membrane Transport'",
        timeout=15_000
    )
    await page.locator("#ltPrerequisiteTarget").select_option(label="Osmosis")
    await page.locator("#ltPrerequisiteDimension").select_option("retrieval")
    await page.locator("#ltPrerequisitePhase").select_option("consolidation")
    await page.locator("#ltPrerequisiteEnforcement").select_option("gate")
    await page.locator("#ltPrerequisiteConfirm").check()
    await page.locator("#ltPrerequisiteForm button[type='submit']").click()
    await page.wait_for_function(
        """() => {
          const text = document.querySelector("#ltPrerequisiteList")?.innerText || "";
          return text.includes("Requires Osmosis") && text.includes("Gate");
        }""",
        timeout=15_000
    )
    prerequisite_state = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return db.getAllLearningTargetPrerequisites();
        }"""
    )
    assert len(prerequisite_state) == 1, prerequisite_state
    assert prerequisite_state[0]["prerequisiteTargetId"] != prerequisite_state[0]["dependentTargetId"], prerequisite_state
    assert prerequisite_state[0]["dimension"] == "retrieval", prerequisite_state
    assert prerequisite_state[0]["minimumPhase"] == "consolidation", prerequisite_state
    assert prerequisite_state[0]["enforcement"] == "gate", prerequisite_state
    assert prerequisite_state[0]["learnerConfirmed"] is True, prerequisite_state

    # The reverse edge would form a cycle and must be rejected by the storage boundary.
    await page.locator('.lt-target-row:has-text("Osmosis")').click()
    await page.wait_for_function(
        "() => document.querySelector('#ltSelectedTitle')?.textContent === 'Osmosis'",
        timeout=15_000
    )
    await page.locator("#ltPrerequisiteTarget").select_option(label="Membrane Transport")
    await page.locator("#ltPrerequisiteDimension").select_option("retrieval")
    await page.locator("#ltPrerequisitePhase").select_option("consolidation")
    await page.locator("#ltPrerequisiteEnforcement").select_option("gate")
    await page.locator("#ltPrerequisiteConfirm").check()
    await page.locator("#ltPrerequisiteForm button[type='submit']").click()
    await page.wait_for_function(
        "() => (document.querySelector('#ltStatus')?.innerText || '').toLowerCase().includes('cycle')",
        timeout=15_000
    )
    after_cycle_attempt = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return db.getAllLearningTargetPrerequisites();
        }"""
    )
    assert len(after_cycle_attempt) == 1, after_cycle_attempt

    await page.locator('.lt-target-row:has-text("Osmosis")').click()
    await page.wait_for_function(
        "() => document.querySelector('#ltSelectedTitle')?.textContent === 'Osmosis'",
        timeout=15_000
    )

    # One target mapped to both an exam-question part and a Memory card.
    await page.locator("#ltSourceKind").select_option("exam-question")
    await page.locator("#ltSourceItem").select_option(seeded["questionId"])
    await page.locator("#ltSourcePart").select_option("a")
    await page.locator("#ltRelationship").select_option("assesses")
    await page.locator("#ltDimension").select_option("application")
    await page.locator("#ltLinkForm button[type='submit']").click()
    await page.wait_for_function(
        """() => {
          const text = document.querySelector('#ltLinksList')?.innerText || '';
          return text.includes('Part a') && text.includes('v1');
        }""",
        timeout=15_000
    )

    await page.locator("#ltSourceKind").select_option("memory-card")
    await page.locator("#ltSourceItem").select_option(seeded["cardId"])
    await page.locator("#ltRelationship").select_option("practises")
    await page.locator("#ltDimension").select_option("retrieval")
    await page.locator("#ltLinkForm button[type='submit']").click()
    await page.wait_for_function(
        """() => {
          const list = document.querySelector('#ltLinksList');
          return (list?.querySelectorAll('.lt-link-row').length || 0) === 2;
        }""",
        timeout=15_000
    )
    await page.wait_for_function(
        """() => {
          const text = document.querySelector('#ltEvidenceSummary')?.innerText || '';
          return text.includes('Independent retrieval') && text.includes('Application') &&
            text.includes('2 source event');
        }""",
        timeout=15_000
    )

    # One practice item mapped to a second target with its own dimension.
    await page.locator('.lt-target-row:has-text("Membrane Transport")').click()
    await page.wait_for_function(
        "() => document.querySelector('#ltSelectedTitle')?.textContent === 'Membrane Transport'",
        timeout=15_000
    )
    await page.locator("#ltSourceKind").select_option("memory-card")
    await page.locator("#ltSourceItem").select_option(seeded["cardId"])
    await page.locator("#ltRelationship").select_option("practises")
    await page.locator("#ltDimension").select_option("understanding")
    await page.locator("#ltLinkForm button[type='submit']").click()
    await page.wait_for_function(
        """() => {
          const list = document.querySelector('#ltLinksList');
          return (list?.querySelectorAll('.lt-link-row').length || 0) === 1 &&
            (list?.innerText || '').includes('Memory card');
        }""",
        timeout=15_000
    )

    state = await read_state()
    osmosis = target_by_title(state, "Osmosis")
    transport = target_by_title(state, "Membrane Transport")
    assert len(osmosis["links"]) == 2, osmosis
    assert len(transport["links"]) == 1, transport
    assert any(link["practiceItem"]["kind"] == "exam-question" and
               link["practiceItem"].get("partId") == "a" and
               link["practiceItem"].get("contentVersion") == 1 and
               link["dimension"] == "application" for link in osmosis["links"]), osmosis
    assert any(link["practiceItem"]["kind"] == "memory-card" and
               link["dimension"] == "retrieval" for link in osmosis["links"]), osmosis
    assert transport["links"][0]["practiceItem"]["kind"] == "memory-card", transport
    assert transport["links"][0]["practiceItem"]["id"] == seeded["cardId"], transport
    assert transport["links"][0]["dimension"] == "understanding", transport
    assert osmosis["evidence"]["sourceEvidenceCount"] == 2, osmosis
    assert osmosis["evidence"]["byDimension"]["application"] == 1, osmosis
    assert osmosis["evidence"]["byDimension"]["retrieval"] == 1, osmosis
    assert transport["evidence"]["sourceEvidenceCount"] == 1, transport
    assert transport["evidence"]["byDimension"]["understanding"] == 1, transport
    card_before = state["card"]
    exam_attempts_before = state["examAttempts"]
    old_memory_link = next(link for link in osmosis["links"] if
                           link["practiceItem"]["kind"] == "memory-card")
    exam_link_before = next(link for link in osmosis["links"] if
                            link["practiceItem"]["kind"] == "exam-question")

    # Removing a mapping updates only the current projection.
    await page.locator('.lt-target-row:has-text("Osmosis")').click()
    await page.wait_for_function(
        "() => document.querySelector('#ltSelectedTitle')?.textContent === 'Osmosis'",
        timeout=15_000
    )
    await page.locator('#ltLinksList .lt-link-row:has-text("Memory card") button[data-remove-link]').click()
    await page.wait_for_function(
        """() => {
          const list = document.querySelector('#ltLinksList');
          const text = document.querySelector('#ltEvidenceSummary')?.innerText || '';
          return (list?.querySelectorAll('.lt-link-row').length || 0) === 1 &&
            !(list?.innerText || '').includes('Memory card') &&
            text.includes('1 source event');
        }""",
        timeout=15_000
    )

    state = await read_state()
    osmosis = target_by_title(state, "Osmosis")
    transport = target_by_title(state, "Membrane Transport")
    assert len(osmosis["links"]) == 1, osmosis
    assert osmosis["evidence"]["sourceEvidenceCount"] == 1, osmosis
    assert osmosis["evidence"]["byDimension"]["retrieval"] == 0, osmosis
    assert osmosis["evidence"]["byDimension"]["application"] == 1, osmosis
    assert transport["evidence"]["sourceEvidenceCount"] == 1, transport
    assert state["card"] == card_before, state
    assert state["examAttempts"] == exam_attempts_before, state
    assert "lt-lifecycle-memory-attempt" in state["memoryEvidenceIds"], state

    # The tool has no inline mapping edit, so editing is remove + re-link with a
    # new relationship/dimension; the old link ID must not survive.
    await page.locator("#ltSourceKind").select_option("memory-card")
    await page.locator("#ltSourceItem").select_option(seeded["cardId"])
    await page.locator("#ltRelationship").select_option("supports")
    await page.locator("#ltDimension").select_option("understanding")
    await page.locator("#ltLinkForm button[type='submit']").click()
    await page.wait_for_function(
        """() => {
          const text = document.querySelector('#ltEvidenceSummary')?.innerText || '';
          return text.includes('2 source event');
        }""",
        timeout=15_000
    )

    state = await read_state()
    osmosis = target_by_title(state, "Osmosis")
    assert len(osmosis["links"]) == 2, osmosis
    new_memory_link = next(link for link in osmosis["links"] if
                           link["practiceItem"]["kind"] == "memory-card")
    assert new_memory_link["id"] != old_memory_link["id"], osmosis
    assert new_memory_link["relationship"] == "supports", osmosis
    assert new_memory_link["dimension"] == "understanding", osmosis
    assert osmosis["evidence"]["byDimension"]["retrieval"] == 0, osmosis
    assert osmosis["evidence"]["byDimension"]["understanding"] == 1, osmosis
    assert osmosis["evidence"]["sourceEvidenceCount"] == 2, osmosis
    assert state["card"] == card_before, state
    assert state["examAttempts"] == exam_attempts_before, state
    evidence_before_archive = osmosis["evidence"]
    links_before_archive = osmosis["links"]

    # Archiving excludes the target from the active lifecycle while retaining
    # its links and the projection of historical evidence.
    await page.locator("#ltArchiveTarget").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          const targets = await db.getAllLearningTargets();
          const target = targets.find((row) => row.title === 'Osmosis');
          return target?.status === 'archived' &&
            document.querySelector('#ltArchiveTarget')?.textContent === 'Reactivate target' &&
            (document.querySelector('#ltLifecycleSummary')?.innerText || '')
              .includes('Archived targets are excluded');
        }""",
        timeout=15_000
    )
    state = await read_state()
    osmosis = target_by_title(state, "Osmosis")
    assert osmosis["status"] == "archived", osmosis
    assert osmosis["lifecycleActive"] is False, osmosis
    assert osmosis["links"] == links_before_archive, osmosis
    assert osmosis["evidence"] == evidence_before_archive, osmosis
    assert state["card"] == card_before, state
    assert state["examAttempts"] == exam_attempts_before, state

    # The UI disables all mapping controls for archived targets and explains why.
    archived_form_state = await page.evaluate(
        """() => {
          const form = document.querySelector("#ltLinkForm");
          const controls = [...(form?.querySelectorAll("button, input, select, textarea") || [])];
          return {
            ariaDisabled: form?.getAttribute("aria-disabled"),
            allControlsDisabled: controls.length > 0 && controls.every((control) => control.disabled),
            submitDisabled: form?.querySelector("button[type='submit']")?.disabled,
            mappingClue: document.querySelector("#ltMappingClues")?.textContent || ""
          };
        }"""
    )
    assert archived_form_state["ariaDisabled"] == "true", archived_form_state
    assert archived_form_state["allControlsDisabled"] is True, archived_form_state
    assert archived_form_state["submitDisabled"] is True, archived_form_state
    assert "Archived targets cannot receive new practice links" in archived_form_state["mappingClue"], archived_form_state

    # The persistence boundary must reject an attempted new mapping too, even
    # when called directly or from a stale tab that bypasses the disabled UI.
    rejected_archived_link = await page.evaluate(
        """async (targetId) => {
          const db = await import("/src/db.js");
          const before = await db.getAllPracticeTargetLinks();
          let rejected = false;
          let message = "";
          try {
            await db.savePracticeTargetLink({
              targetId,
              practiceItem: { kind: "memory-card", id: "lt-lifecycle-card" },
              relationship: "supports",
              dimension: "fluency",
              provenance: { kind: "manual", referenceId: "archived-target-rejection-test" }
            });
          } catch (error) {
            rejected = true;
            message = error?.message || String(error);
          }
          const after = await db.getAllPracticeTargetLinks();
          return {
            rejected,
            message,
            beforeCount: before.length,
            afterCount: after.length,
            newLinkExists: after.some((link) =>
              link.targetId === targetId && link.dimension === "fluency")
          };
        }""",
        arg=osmosis["id"]
    )
    assert rejected_archived_link["rejected"] is True, rejected_archived_link
    assert "Archived learning targets cannot receive new practice associations" in rejected_archived_link["message"], rejected_archived_link
    assert rejected_archived_link["beforeCount"] == rejected_archived_link["afterCount"], rejected_archived_link
    assert rejected_archived_link["newLinkExists"] is False, rejected_archived_link

    # Reload preserves explicit mappings and the archived lifecycle state.
    await page.reload()
    await assert_ready(page, account_id)
    await page.locator('.tool-btn[data-tool="learningTargets"]').click()
    await page.locator("#ltCreateForm").wait_for(state="visible", timeout=15_000)
    await page.locator(".lt-target-row", has_text="Osmosis").wait_for(
        state="visible", timeout=15_000
    )
    await page.locator('.lt-target-row:has-text("Osmosis")').click()
    await page.wait_for_function(
        """() => document.querySelector('#ltSelectedTitle')?.textContent === 'Osmosis' &&
          document.querySelector('#ltArchiveTarget')?.textContent === 'Reactivate target' &&
          (document.querySelector('#ltLifecycleSummary')?.innerText || '')
            .includes('Archived targets are excluded') &&
          (document.querySelector('#ltLinksList')?.querySelectorAll('.lt-link-row').length || 0) === 2""",
        timeout=15_000
    )
    reloaded = await read_state()
    reloaded_osmosis = target_by_title(reloaded, "Osmosis")
    reloaded_transport = target_by_title(reloaded, "Membrane Transport")
    assert reloaded["linkCount"] == 3, reloaded
    assert reloaded_osmosis["status"] == "archived", reloaded
    assert reloaded_osmosis["lifecycleActive"] is False, reloaded
    assert reloaded_osmosis["links"] == links_before_archive, reloaded
    assert reloaded_osmosis["evidence"] == evidence_before_archive, reloaded
    assert len(reloaded_transport["links"]) == 1, reloaded
    assert reloaded_transport["links"][0]["practiceItem"]["id"] == seeded["cardId"], reloaded

    # Reactivation restores lifecycle participation without rewriting evidence.
    await page.locator("#ltArchiveTarget").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          const targets = await db.getAllLearningTargets();
          const target = targets.find((row) => row.title === 'Osmosis');
          return target?.status === 'active' &&
            document.querySelector('#ltArchiveTarget')?.textContent === 'Archive target' &&
            document.querySelector('#ltLinkForm button[type="submit"]')?.disabled === false &&
            document.querySelector("#ltSourceKind")?.disabled === false &&
            (document.querySelector('#ltLifecycleSummary')?.innerText || '')
              .includes('Overall diagnostic stage');
        }""",
        timeout=15_000
    )
    state = await read_state()
    osmosis = target_by_title(state, "Osmosis")
    assert osmosis["status"] == "active", osmosis
    assert osmosis["lifecycleActive"] is True, osmosis
    assert osmosis["links"] == links_before_archive, osmosis
    assert osmosis["evidence"] == evidence_before_archive, osmosis

    # Change the canonical question content version through the existing exam UI.
    await page.locator('.tool-btn[data-tool="exam"]').click()
    await page.locator("#eqSubjectFilter").wait_for(state="visible", timeout=15_000)
    await page.locator("#eqSubjectFilter").select_option(seeded["subjectId"])
    await page.locator(
        '.eq-question-row[data-question-id="' + seeded["questionId"] + '"]'
    ).click()
    await page.locator('#eqDetail [data-action="edit"]').wait_for(state="visible", timeout=15_000)
    await page.locator('#eqDetail [data-action="edit"]').click()
    await page.locator("#eqEditor").wait_for(state="visible", timeout=15_000)
    updated_prompt = "Describe how ATP hydrolysis powers membrane transport."
    await page.locator("#eqPrompt").fill(updated_prompt)
    await page.locator('#eqEditorForm button[name="saveAction"][value="save-only"]').click()
    await page.wait_for_function(
        """async (id) => {
          const db = await import("/src/db.js");
          const question = await db.getExamQuestion(id);
          return question?.contentVersion === 2;
        }""",
        arg=seeded["questionId"],
        timeout=15_000
    )

    # Reload and confirm the older version-pinned mapping and attempt remain intact.
    await page.reload()
    await assert_ready(page, account_id)
    await page.locator('.tool-btn[data-tool="learningTargets"]').click()
    await page.locator("#ltCreateForm").wait_for(state="visible", timeout=15_000)
    await page.locator(".lt-target-row", has_text="Osmosis").wait_for(
        state="visible", timeout=15_000
    )
    await page.locator('.lt-target-row:has-text("Osmosis")').click()
    await page.wait_for_function(
        """() => {
          const list = document.querySelector('#ltLinksList');
          const text = list?.innerText || '';
          return (list?.querySelectorAll('.lt-link-row').length || 0) === 2 &&
            text.includes('Part a') && text.includes('· v1') && text.includes('Memory card');
        }""",
        timeout=15_000
    )
    state = await read_state()
    osmosis = target_by_title(state, "Osmosis")
    assert state["question"]["contentVersion"] == 2, state
    assert state["question"]["prompt"] == updated_prompt, state
    assert any(entry["prompt"] == "Explain how ATP powers active transport." and
               entry["version"] == 1 for entry in state["question"]["contentHistory"]), state
    assert state["examAttempts"] == exam_attempts_before, state
    exam_link_after = next(link for link in osmosis["links"] if
                           link["practiceItem"]["kind"] == "exam-question")
    assert exam_link_after == exam_link_before, osmosis
    assert exam_link_after["practiceItem"]["contentVersion"] == 1, osmosis
    assert osmosis["links"] == links_before_archive, osmosis
    assert osmosis["evidence"] == evidence_before_archive, osmosis
    assert state["card"] == card_before, state
    assert not browser_errors, browser_errors

    print("PASS: learner-set target importance persists and can be changed independently of evidence and mappings")
    print("PASS: one target maps to Memory and exam practice, and one practice item maps to multiple targets and dimensions")
    print("PASS: removing and re-adding a mapping updates the current projection without deleting canonical content or attempts")
    print("PASS: archived targets are excluded as new mapping destinations in both the UI and IndexedDB write boundary")
    print("PASS: archiving and reactivating a target changes active lifecycle participation without rewriting links or evidence")
    print("PASS: browser reload preserves explicit mappings and target lifecycle state")
    print("PASS: editing question content version keeps the historical attempt and older version-pinned mapping unchanged")
    await context.close()


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_learning_target_mapping(browser, base_url)
                await test_learning_target_mapping_edits_and_lifecycle(browser, base_url)
            finally:
                await browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    asyncio.run(main())
