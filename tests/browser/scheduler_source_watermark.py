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


async def test_offscreen_source_change_creates_append_only_replan(browser, base_url):
    account_id = "browser-e2e-scheduler-source-watermark"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "scheduler-watermark@example.test",
            "name": "Scheduler Watermark Test",
            "picture": ""
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    browser_errors = []
    page.on("pageerror", lambda error: browser_errors.append(str(error)))
    page.on("console", lambda msg: browser_errors.append(msg.text)
            if msg.type in ("error", "assert") else None)

    await seed_account(page, base_url, account_id, TOKEN_A)
    await page.goto(base_url + "/")
    await assert_ready(page, account_id)
    subject = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return await db.addSubject("Biology");
        }"""
    )

    # Create a genuine Scheduler revision with the production source projection.
    await page.locator('.tool-btn[data-tool="scheduler"]').click()
    await expect(page.locator("#schedulerTool")).to_be_visible()
    await page.locator("#schedulerBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30000)
    initial = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const revision = revisions[0];
          return {
            count: revisions.length,
            id: revision?.id || null,
            watermarkCount: revision?.sourceWatermarks?.sources?.length || 0,
            taskCount: revision?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null
          };
        }"""
    )
    assert initial["count"] == 1, initial
    assert initial["id"], initial
    assert initial["watermarkCount"] == 18, initial
    assert initial["taskCount"] == 0, initial

    # Leave Scheduler, then mutate the canonical Todo store while its listener is absent.
    await page.locator('.tool-btn[data-tool="tasks"]').click()
    await expect(page.locator("#tasksTool")).to_be_visible()
    await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          await db.addTask({
            id: "created-while-scheduler-closed",
            title: "Private Todo title",
            subject: "Biology",
            subjectId,
            createdAt: Date.now(),
            done: false,
            importance: 3,
            dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10)
          });
        }""",
        subject["id"]
    )

    # Reopening Scheduler must compare the stored source fingerprint and show
    # the same explicit rebuild prompt as a live db-change event.
    await page.locator('.tool-btn[data-tool="scheduler"]').click()
    await expect(page.locator("#schedulerTool")).to_be_visible()
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )
    await expect(page.locator("#schedulerPlanPanel")).to_be_hidden()

    before = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const previous = revisions.find((row) => row.id === revisionId);
          return {
            count: revisions.length,
            previousId: previous?.id || null,
            taskCount: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null
          };
        }""",
        initial["id"]
    )
    assert before == {"count": 1, "previousId": initial["id"], "taskCount": 0}, before

    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30000)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=30000)
    after = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const previous = revisions.find((row) => row.id === revisionId);
          const current = revisions.find((row) => row.id !== revisionId);
          return {
            count: revisions.length,
            previousId: previous?.id || null,
            previousTaskCount: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null,
            currentTaskCount: current?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null,
            triggerReasons: (current?.replanTriggers || []).map((item) => item.reason)
          };
        }""",
        initial["id"]
    )
    assert after["count"] == 2, after
    assert after["previousId"] == initial["id"], after
    assert after["previousTaskCount"] == 0, after
    assert after["currentTaskCount"] == 1, after
    assert "A Todo task, checklist or deadline changed." in after["triggerReasons"], after

    # A remote pull while Scheduler remains open emits only an aggregate sync
    # notification. Scheduler must reload canonical stores and compare the
    # saved watermarks rather than ignoring the event or guessing from count.
    await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          const now = Date.now();
          const record = {
            id: "created-through-remote-sync",
            type: "task",
            title: "Remote biology deadline",
            notes: "",
            subject: "Biology",
            subjectId,
            importance: 3,
            dueDate: new Date(now + 2 * 86400000).toISOString().slice(0, 10),
            done: false,
            completedAt: null,
            source: "local",
            createdAt: now,
            updatedAt: now,
            checklist: undefined
          };
          await db.applyRemoteSyncChanges([{
            collection: "tasks",
            recordId: record.id,
            type: "upsert",
            payload: record,
            version: 1,
            revision: 201
          }], 201, 201);
        }""",
        subject["id"]
    )

    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )
    remote_before = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const previous = revisions.find((row) => row.id === revisionId);
          return {
            count: revisions.length,
            previousId: previous?.id || null,
            previousTaskCount: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null
          };
        }""",
        initial["id"]
    )
    assert remote_before == {
        "count": 2,
        "previousId": initial["id"],
        "previousTaskCount": 0
    }, remote_before

    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30000)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=30000)
    remote_after = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const previous = revisions.find((row) => row.id === revisionId);
          const newest = revisions.find((row) => row.id !== revisionId &&
            row.revisionNumber === Math.max(...revisions.map((entry) => entry.revisionNumber)));
          return {
            count: revisions.length,
            previousId: previous?.id || null,
            previousTaskCount: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null,
            newestTaskCount: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null,
            newestReasons: (newest?.replanTriggers || []).map((item) => item.reason)
          };
        }""",
        initial["id"]
    )
    assert remote_after["count"] == 3, remote_after
    assert remote_after["previousId"] == initial["id"], remote_after
    assert remote_after["previousTaskCount"] == 0, remote_after
    assert remote_after["newestTaskCount"] == 2, remote_after
    assert "A Todo task, checklist or deadline changed." in remote_after["newestReasons"], remote_after

    severe = [error for error in browser_errors
              if "TypeError" in error or "ReferenceError" in error]
    assert severe == [], f"Browser errors: {severe[:5]}"
    print("PASS: source changes made while Scheduler was closed create a new immutable revision")
    await context.close()


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_offscreen_source_change_creates_append_only_replan(browser, base_url)
                print("scheduler_source_watermark.py: PASS")
            finally:
                await browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
