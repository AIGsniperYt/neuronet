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
    await page.locator("#ltCreateForm button[type='submit']").click()
    await page.locator('.lt-target-row:has-text("Osmosis")').wait_for(
        state="visible", timeout=15_000
    )
    assert await page.locator("#ltSelectedTitle").inner_text() == "Osmosis"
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


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_learning_target_mapping(browser, base_url)
            finally:
                await browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    asyncio.run(main())
