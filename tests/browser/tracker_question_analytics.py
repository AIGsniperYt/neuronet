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


async def test_tracker_question_analytics(browser, base_url):
    account_id = "browser-e2e-tracker-question-analytics"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "tracker-analytics@example.test",
            "name": "Tracker Analytics Test",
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

    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const subject = await db.addSubject({ name: "Biology", level: "A-level" });
          const first = await db.saveExamQuestion({
            id: "tracker-analytics-q1",
            prompt: "Explain active transport.",
            totalMarks: 2,
            context: { subjectId: subject.id, topicIds: ["membranes"], questionNumber: "1" }
          });
          const second = await db.saveExamQuestion({
            id: "tracker-analytics-q2",
            prompt: "Define osmosis.",
            totalMarks: 1,
            context: { subjectId: subject.id, topicIds: ["membranes"], questionNumber: "2" }
          });
          const archived = await db.saveExamQuestion({
            id: "tracker-analytics-archived",
            prompt: "Archived question.",
            totalMarks: 2,
            status: "archived",
            context: { subjectId: subject.id, topicIds: ["transport"] }
          });
          const { createExamQuestionAttemptEvidence } =
            await import("/src/tools/examQuestionEvidence.js");
          const makeAttempt = (id, question, at, awarded, available) =>
            createExamQuestionAttemptEvidence({
              attemptId: id,
              occurredAt: at,
              sessionId: "tracker-analytics-session",
              questionId: question.id,
              questionVersion: question.contentVersion,
              mode: "topic-practice",
              exposure: "unknown",
              awardedMarks: awarded,
              availableMarks: available,
              markingStatus: awarded == null ? "unmarked" : "self-marked",
              markingSource: awarded == null ? "unknown" : "learner",
              context: { subjectId: subject.id }
            });
          await db.persistExamQuestionAttempt(makeAttempt(
            "tracker-analytics-q1-first", first, 1000, 1, 2
          ));
          await db.persistExamQuestionAttempt(makeAttempt(
            "tracker-analytics-q1-latest", first, 2000, 2, 2
          ));
          await db.persistExamQuestionAttempt(makeAttempt(
            "tracker-analytics-q2-unmarked", second, 3000, null, null
          ));
          await db.persistExamQuestionAttempt(makeAttempt(
            "tracker-analytics-archived-attempt", archived, 4000, 2, 2
          ));
        }"""
    )

    await page.locator('.tool-btn[data-tool="tracker"]').click()
    await page.locator("#trackerStatsBtn").wait_for(state="visible", timeout=15_000)
    await page.locator("#trackerStatsBtn").click()
    await page.locator("#trackerQuestionStats").wait_for(state="visible", timeout=15_000)
    await page.wait_for_function(
        """() => {
          const text = document.querySelector("#trackerQuestionStats")?.innerText || "";
          return text.includes("1 / 2") && text.includes("50%") &&
            text.includes("3 attempts") && text.includes("3 / 4") &&
            text.includes("First") && text.includes("Latest") && text.includes("Best");
        }""",
        timeout=15_000
    )
    content = await page.locator("#trackerQuestionStats").inner_text()
    assert "Archived question" not in content, content
    assert "Unknown" in content, content
    assert "By topic" in content and "membranes" in content, content
    assert not browser_errors, browser_errors

    print("PASS: unique question coverage stays separate from repeated attempt and marks totals")
    print("PASS: first/latest/best attempt outcomes are shown and unknown marks remain unknown")
    print("PASS: archived questions are excluded and canonical topic metadata drives topic summaries")
    await context.close()


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_tracker_question_analytics(browser, base_url)
            finally:
                await browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    asyncio.run(main())
