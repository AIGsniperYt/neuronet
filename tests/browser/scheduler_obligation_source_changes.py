from __future__ import annotations

import asyncio
import json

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

async def open_scheduler(page):
    await open_tool(page, "scheduler")
    planning_panel = page.locator("#schedulerPlanningControls")
    if not await planning_panel.evaluate("(node) => node.open"):
        await page.locator("#schedulerPlanningControls > summary").click()



async def revisions(page):
    return await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions())
            .slice().sort((a, b) => a.revisionNumber - b.revisionNumber);
        }"""
    )


async def assert_stale(page, reason):
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(reason)
    await expect(page.locator("#schedulerPlanPanel")).to_be_hidden()
    current = await revisions(page)
    return current


def assert_trigger(revision, reason):
    reasons = [item["reason"] for item in revision.get("replanTriggers", [])]
    assert reason in reasons, revision


async def rebuild(page, expected_count, previous_revisions):
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """async (count) => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === count;
        }""",
        arg=expected_count,
        timeout=30000,
    )
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30000)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=15000)
    current = await revisions(page)
    assert len(current) == expected_count, current
    assert current[:len(previous_revisions)] == previous_revisions, (
        "A rebuild modified or removed an earlier immutable revision."
    )
    return current


async def test_todo_and_commitment_source_lifecycle_replanning(browser, base_url):
    account_id = "browser-e2e-scheduler-obligation-sources"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "scheduler-obligations@example.test",
            "name": "Scheduler Obligation Test",
            "picture": "",
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    browser_errors = []
    page.on("pageerror", lambda error: browser_errors.append(str(error)))
    page.on(
        "console",
        lambda msg: browser_errors.append(msg.text)
        if msg.type in ("error", "assert") else None,
    )

    await seed_account(page, base_url, account_id, TOKEN_A)
    await page.goto(base_url + "/")
    await assert_ready(page, account_id)

    setup = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const dates = await import("/src/tools/commitmentsModel.js");
          const tasks = await import("/src/tools/tasksModel.js");
          const subject = await db.addSubject("Biology");
          const todayKey = tasks.toDateKey();
          const task = await db.addTask({
            id: "scheduler-retiring-deadline",
            title: "Biology deadline source",
            subject: "Biology",
            subjectId: subject.id,
            createdAt: Date.now(),
            done: false,
            importance: 4,
            dueDate: dates.addDays(todayKey, 1),
          });
          return {
            subjectId: subject.id,
            todayKey,
            tomorrowKey: dates.addDays(todayKey, 1),
            taskId: task.id,
          };
        }"""
    )

    await open_scheduler(page)
    await expect(page.locator("#schedulerBuild")).to_be_visible()
    subject_select = page.locator("#schedulerSubject")
    if await subject_select.count():
        await subject_select.select_option(setup["subjectId"])
    await page.locator("#schedulerBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30000)

    initial = await revisions(page)
    assert len(initial) == 1, initial
    initial_id = initial[0]["id"]
    initial_task_count = next(
        row["recordCount"] for row in initial[0]["sourceWatermarks"]["sources"]
        if row["store"] == "tasks"
    )
    assert initial_task_count == 1, initial[0]

    # Retiring a due date is a material Todo source change, not a silent edit
    # to the already-saved planning snapshot.
    await page.evaluate(
        """async (taskId) => {
          const db = await import("/src/db.js");
          const task = (await db.getAllTasks()).find((row) => row.id === taskId);
          await db.addTask({ ...task, dueDate: "" });
        }""",
        setup["taskId"],
    )
    stale = await assert_stale(page, "A Todo task, checklist or deadline changed.")
    assert len(stale) == 1, stale
    after_retirement = await rebuild(page, 2, initial)
    assert after_retirement[0] == initial[0]
    assert_trigger(after_retirement[-1], "A Todo task, checklist or deadline changed.")
    assert "A Todo task, checklist or deadline changed." in [
        item["reason"] for item in after_retirement[-1].get("replanTriggers", [])
    ]

    # Completing an open task is material. Rebuild explicitly, then prove the
    # original revision remains byte-for-byte equivalent as a stored record.
    await page.evaluate(
        """async (taskId) => {
          const db = await import("/src/db.js");
          const task = (await db.getAllTasks()).find((row) => row.id === taskId);
          await db.addTask({ ...task, done: true, completedAt: Date.now() });
        }""",
        setup["taskId"],
    )
    stale = await assert_stale(page, "A Todo task, checklist or deadline changed.")
    assert len(stale) == 2, stale
    after_completion = await rebuild(page, 3, after_retirement)
    assert after_completion[0] == initial[0]
    assert_trigger(after_completion[-1], "A Todo task, checklist or deadline changed.")

    # The selected subject's source watermark is scoped. A different
    # subject's Todo task must not create unnecessary replanning churn.
    await page.evaluate(
        """async (dueDate) => {
          const db = await import("/src/db.js");
          const chemistry = await db.addSubject("Chemistry");
          const otherTask = await db.addTask({
            id: "scheduler-off-scope-task",
            title: "Chemistry deadline",
            subject: "Chemistry",
            subjectId: chemistry.id,
            createdAt: Date.now(),
            done: false,
            importance: 3,
            dueDate
          });
          await db.addTask({ ...otherTask, dueDate: "" });
        }""",
        setup["tomorrowKey"],
    )
    await page.wait_for_timeout(700)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden()
    after_off_scope_noise = await revisions(page)
    assert after_off_scope_noise == after_completion

    # Completed tasks no longer contribute their due date or importance to
    # selection. Editing only that retired metadata must not cause replan churn.
    task_id = json.dumps(setup["taskId"])
    due_date = json.dumps(setup["tomorrowKey"])
    await page.evaluate(
        f"""async () => {{
          const db = await import("/src/db.js");
          const task = (await db.getAllTasks()).find((row) => row.id === {task_id});
          if (!task?.done) throw new Error("Expected the Todo task to be completed.");
          await db.addTask({{ ...task, dueDate: {due_date} }});
        }}"""
    )
    await page.wait_for_timeout(700)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden()
    after_completed_noise = await revisions(page)
    assert after_completed_noise == after_completion

    # Add a genuine recurring commitment through Todo's canonical database API.
    # The recurrence is date-level and deliberately has no clock-time fields.
    commitment = await page.evaluate(
        """async ({ subjectId, todayKey, tomorrowKey }) => {
          const db = await import("/src/db.js");
          return await db.addCommitment({
            id: "scheduler-daily-commitment",
            title: "Daily Biology review",
            subject: "Biology",
            subjectId,
            recurrence: {
              frequency: "daily",
              weekdays: [],
              startDate: todayKey,
              endDate: tomorrowKey
            }
          });
        }""",
        setup,
    )
    stale = await assert_stale(page, "A recurring commitment changed.")
    assert len(stale) == 3, stale
    after_add = await rebuild(page, 4, after_completion)
    assert after_add[0] == initial[0]
    assert_trigger(after_add[-1], "A recurring commitment changed.")

    # Non-scheduling display metadata is deliberately excluded from the
    # commitment watermark. It should not prompt for a rebuild.
    await page.evaluate(
        """async (commitment) => {
          const db = await import("/src/db.js");
          await db.addCommitment({ ...commitment, title: "Renamed display label" });
        }""",
        commitment,
    )
    await page.wait_for_timeout(700)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden()
    after_display_edit = await revisions(page)
    assert after_display_edit == after_add

    # Use the exact model helpers used by Todo for completion, skip and undo,
    # persisting each result through addCommitment (the canonical DB API).
    completed = await page.evaluate(
        """async ({ commitmentId, todayKey }) => {
          const db = await import("/src/db.js");
          const model = await import("/src/tools/commitmentsModel.js");
          const current = (await db.getAllCommitments()).find((row) => row.id === commitmentId);
          return await db.addCommitment(model.completeOccurrence(current, todayKey));
        }""",
        {"commitmentId": commitment["id"], "todayKey": setup["todayKey"]},
    )
    stale = await assert_stale(page, "A recurring commitment changed.")
    assert len(stale) == 4, stale
    after_complete = await rebuild(page, 5, after_add)
    assert_trigger(after_complete[-1], "A recurring commitment changed.")

    skipped = await page.evaluate(
        """async ({ commitmentId, tomorrowKey }) => {
          const db = await import("/src/db.js");
          const model = await import("/src/tools/commitmentsModel.js");
          const current = (await db.getAllCommitments()).find((row) => row.id === commitmentId);
          return await db.addCommitment(model.skipOccurrence(current, tomorrowKey));
        }""",
        {"commitmentId": commitment["id"], "tomorrowKey": setup["tomorrowKey"]},
    )
    stale = await assert_stale(page, "A recurring commitment changed.")
    assert len(stale) == 5, stale
    after_skip = await rebuild(page, 6, after_complete)
    assert_trigger(after_skip[-1], "A recurring commitment changed.")

    await page.evaluate(
        """async ({ commitmentId, tomorrowKey }) => {
          const db = await import("/src/db.js");
          const model = await import("/src/tools/commitmentsModel.js");
          const current = (await db.getAllCommitments()).find((row) => row.id === commitmentId);
          await db.addCommitment(model.undoOccurrence(current, tomorrowKey));
        }""",
        {"commitmentId": commitment["id"], "tomorrowKey": setup["tomorrowKey"]},
    )
    stale = await assert_stale(page, "A recurring commitment changed.")
    assert len(stale) == 6, stale
    after_undo = await rebuild(page, 7, after_skip)
    assert_trigger(after_undo[-1], "A recurring commitment changed.")

    # Assert the canonical source adapter continues to represent commitments
    # as dated obligations, never timed or hard-blocking intervals.
    projection = await page.evaluate(
        """async ({ subjectId, todayKey, tomorrowKey }) => {
          const db = await import("/src/db.js");
          const adapter = await import("/src/tools/schedulerSourceAdapter.js");
          const commitments = await db.getAllCommitments();
          return adapter.buildSchedulerSourceSnapshot({
            commitments,
            todayKey,
            endDateKey: tomorrowKey,
            subjectId
          }).commitments;
        }""",
        setup,
    )
    assert projection["hardBlockCount"] == 0, projection
    assert projection["occurrenceCount"] == 2, projection
    assert all(
        row["temporalMeaning"] == "dated-recurring-obligation"
        and row["timeOfDay"] is None
        and row["fixedInterval"] is None
        and row["mayCreateHardBlock"] is False
        for row in projection["occurrences"]
    ), projection

    assert after_undo[0] == initial[0]
    severe = [
        error for error in browser_errors
        if "TypeError" in error or "ReferenceError" in error
    ]
    assert severe == [], f"Browser errors: {severe[:5]}"
    print(
        "PASS: Todo deadline retirement/completion and recurring commitment "
        "add/complete/skip/undo create explicit append-only replans; "
        "non-material completed-task/display edits do not."
    )
    await context.close()


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_todo_and_commitment_source_lifecycle_replanning(browser, base_url)
                print("scheduler_obligation_source_changes.py: PASS")
            finally:
                await browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    asyncio.run(main())
