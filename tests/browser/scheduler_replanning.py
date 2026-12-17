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
)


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

    await page.locator('.tool-btn[data-tool="scheduler"]').click()
    await expect(page.locator("#schedulerTool")).to_be_visible()
    await page.locator("#schedulerSubject").select_option(seeded["subjectId"])
    await page.locator("#schedulerActivities").select_option("mixed")
    await page.locator("#schedulerExamMode").select_option("mixed")
    await page.locator("#schedulerAvailable").fill("20")
    await page.locator("#schedulerTarget").fill("10")
    # Build a genuine empty plan through Scheduler so the immutable revision
    # carries the full current source-watermark baseline used by production.
    await page.locator("#schedulerBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30_000)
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

    # A newer legacy revision without watermarks must not hide the latest
    # comparable revision. Reconciliation must use the same filtered baseline
    # as source-change detection, otherwise queued changes are silently dropped.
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
          return { legacyId: legacy.id, seriesKey: legacy.seriesKey };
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
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=20_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )

    severe = [error for error in browser_errors
              if error.startswith("[pageerror]") or "TypeError" in error or "ReferenceError" in error]
    assert severe == [], f"Browser errors: {severe[:5]}"
    print("PASS: meaningful source changes request a new revision without mutating the saved plan")

    await context.close()


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_scheduler_replan_prompt(browser, base_url)
                print("scheduler_replanning.py: PASS")
            finally:
                await browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
