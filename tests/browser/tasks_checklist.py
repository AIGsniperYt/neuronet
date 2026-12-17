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


async def open_tasks(page):
    await page.locator('.tool-btn[data-tool="tasks"]').click()
    await expect(page.locator("#tasksTool")).to_be_visible()


async def task_row(page, task_id):
    return page.locator(f'article.task-row[data-task-id="{task_id}"]')


async def checklist_details(page, task_id):
    return page.locator(f'details[data-task-checklist="{task_id}"]')


async def ensure_checklist_open(page, task_id):
    details = await checklist_details(page, task_id)
    await expect(details).to_be_visible()
    if not await details.evaluate("el => el.open"):
        await details.locator("summary").click()
    await expect(details).to_have_attribute("open", "")


async def get_task(page, task_id):
    return await page.evaluate(
        """async (id) => {
          const db = await import('/src/db.js');
          const tasks = await db.getAllTasks();
          return tasks.find((t) => t.id === id) || null;
        }""",
        task_id,
    )


async def get_all_tasks(page):
    return await page.evaluate(
        """async () => {
          const db = await import('/src/db.js');
          return await db.getAllTasks();
        }"""
    )


async def test_tasks_checklist_flow(browser, base_url):
    account_id = "browser-e2e-tasks-checklist"
    backend = BackendMock({TOKEN_A: {"id": account_id, "email": "tasks@example.test", "name": "Tasks Test", "picture": ""}})
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    browser_errors = []
    page.on("pageerror", lambda error: browser_errors.append(str(error)))
    page.on("console", lambda msg: browser_errors.append(f"[{msg.type}]{msg.text}") if msg.type in ("error", "assert") else None)

    await seed_account(page, base_url, account_id, TOKEN_A)
    await page.goto(base_url + "/")
    await assert_ready(page, account_id)

    # Seed two parent tasks with checklist children via the real DB API.
    seeded = await page.evaluate(
        """async () => {
          const db = await import('/src/db.js');
          const { createTaskChecklistItem } = await import('/src/tools/taskChecklistModel.js');
          const now = Date.now() - 600000;
          const checklist = [
            createTaskChecklistItem({ id: 'child-a', title: 'Step A', createdAt: now }, { now, id: 'child-a' }),
            createTaskChecklistItem({ id: 'child-b', title: 'Step B', createdAt: now + 1 }, { now: now + 1, id: 'child-b' }),
          ];
          await db.addTask({
            id: 'task-parent',
            title: 'Parent task',
            createdAt: now,
            done: false,
            checklist,
            subject: 'Biology',
            subjectId: 'bio',
            importance: 3,
            effortGroupKey: 'bio-practice'
          });
          const triageChecklist = [
            createTaskChecklistItem({ id: 'triage-small', title: 'Small step', createdAt: now + 2, effortGroupKey: 'bio-small' }, { now: now + 2, id: 'triage-small' })
          ];
          // Add completed comparable history so estimates are reliable (>=3 confirmed, low variability).
          const historyChildren = [];
          for (let i = 0; i < 3; i++) {
            const mins = 10;
            const id = 'hist-small-' + i;
            historyChildren.push({
              id,
              title: 'History small ' + i,
              done: true,
              completedAt: now - (i + 1) * 86400000,
              effortGroupKey: 'bio-small',
              completedWorkMs: mins * 60000,
              activeWorkStartedAt: null,
              workIntervals: [{
                id: 'hist-small-int-' + i,
                status: 'confirmed',
                startedAt: now - (i + 1) * 86400000 - mins * 60000,
                stoppedAt: now - (i + 1) * 86400000,
                rawElapsedMs: mins * 60000,
                confirmedDurationMs: mins * 60000,
                confirmedAt: now - (i + 1) * 86400000,
                interruptedAt: null,
                interruptionReason: '',
                correctionNote: '',
                capturedBy: 'neuronet-task-timer',
                policyVersion: 1,
                events: [
                  { id: 'hist-small-int-' + i + ':started:1', type: 'started', occurredAt: now - (i + 1) * 86400000 - mins * 60000 },
                  { id: 'hist-small-int-' + i + ':stopped:2', type: 'stopped', occurredAt: now - (i + 1) * 86400000, rawElapsedMs: mins * 60000 },
                  { id: 'hist-small-int-' + i + ':confirmed:3', type: 'confirmed', occurredAt: now - (i + 1) * 86400000, confirmedDurationMs: mins * 60000 }
                ]
              }]
            });
          }
          await db.addTask({
            id: 'task-triage',
            title: 'Triage parent',
            createdAt: now + 10,
            done: false,
            checklist: [...triageChecklist, ...historyChildren],
            subject: 'Biology',
            subjectId: 'bio',
            importance: 2,
            dueDate: new Date(Date.now() + 86400000).toISOString().slice(0,10),
            effortGroupKey: 'bio-practice'
          });
          return { ok: true };
        }"""
    )
    assert seeded["ok"] is True

    await open_tasks(page)

    # 1) Parent has multiple checklist children with independent completion; parent completion blocked.
    parent = await task_row(page, "task-parent")
    await expect(parent).to_be_visible()
    await ensure_checklist_open(page, "task-parent")
    checks = parent.locator('.task-checklist-item[data-child-id]')
    await expect(checks).to_have_count(2)

    # complete only child A
    await parent.locator('[data-action="toggle-checklist-child"][data-child-id="child-a"]').click()
    await page.wait_for_timeout(300)
    state = await get_task(page, "task-parent")
    assert state["checklist"][0]["done"] is True
    assert state["checklist"][1]["done"] is False
    assert state["done"] is False

    # try to complete parent while child B incomplete -> blocked
    await parent.locator('.task-check[data-action="toggle"]').click()
    await page.wait_for_timeout(300)
    state = await get_task(page, "task-parent")
    assert state["done"] is False
    await expect(page.locator("#tasksStatus")).to_contain_text("Complete every checklist step")

    # 2) Start child B creates persisted active interval attributed to correct parent/child.
    # (child A is done so use child B; first reopen child A not needed; start on B)
    # Need child B not done - it's not done.
    await parent.locator('[data-action="start-checklist-work"][data-child-id="child-b"]').click()
    await page.wait_for_timeout(400)
    state = await get_task(page, "task-parent")
    child_b = next(c for c in state["checklist"] if c["id"] == "child-b")
    active = [i for i in child_b.get("workIntervals", []) if i["status"] == "active"]
    assert len(active) == 1
    active_id = active[0]["id"]

    # 3) Stop creates provisional wall-clock observation, not estimator-confirmed duration.
    await parent.locator(f'[data-action="stop-checklist-work"][data-child-id="child-b"][data-interval-id="{active_id}"]').click()
    await page.wait_for_timeout(400)
    state = await get_task(page, "task-parent")
    child_b = next(c for c in state["checklist"] if c["id"] == "child-b")
    pending = [i for i in child_b.get("workIntervals", []) if i["status"] == "pending-confirmation"]
    assert len(pending) == 1
    assert pending[0]["rawElapsedMs"] >= 0
    assert pending[0].get("confirmedDurationMs") is None

    # 4) Learner can confirm/adjust the observation; raw elapsed history remains visible/preserved.
    pending_id = pending[0]["id"]
    confirm_form = parent.locator(f'.task-work-confirm[data-child-id="child-b"][data-interval-id="{pending_id}"]')
    await expect(confirm_form).to_be_visible()
    minutes_input = confirm_form.locator('input[name="confirmedMinutes"]')
    await minutes_input.fill("12.5")
    await confirm_form.locator('button[type="submit"]').click()
    await page.wait_for_timeout(400)
    state = await get_task(page, "task-parent")
    child_b = next(c for c in state["checklist"] if c["id"] == "child-b")
    confirmed = next(i for i in child_b.get("workIntervals", []) if i["id"] == pending_id)
    assert confirmed["status"] in ("confirmed", "adjusted")
    assert confirmed["confirmedDurationMs"] == 750000
    assert confirmed["rawElapsedMs"] >= 0  # raw preserved

    # 5) Starting work on another child closes previous active interval (no overlap).
    # Reopen child A so it can be started.
    await parent.locator('[data-action="toggle-checklist-child"][data-child-id="child-a"]').click()
    await page.wait_for_timeout(300)
    state = await get_task(page, "task-parent")
    assert next(c for c in state["checklist"] if c["id"] == "child-a")["done"] is False

    await parent.locator('[data-action="start-checklist-work"][data-child-id="child-a"]').click()
    await page.wait_for_timeout(400)
    state = await get_task(page, "task-parent")
    child_a = next(c for c in state["checklist"] if c["id"] == "child-a")
    a_active = [i for i in child_a.get("workIntervals", []) if i["status"] == "active"]
    assert len(a_active) == 1

    # Start child B (different child) -> A's active interval must be closed, not overlapping.
    await parent.locator('[data-action="start-checklist-work"][data-child-id="child-b"]').click()
    await page.wait_for_timeout(500)
    state = await get_task(page, "task-parent")
    child_a = next(c for c in state["checklist"] if c["id"] == "child-a")
    child_b = next(c for c in state["checklist"] if c["id"] == "child-b")
    a_active = [i for i in child_a.get("workIntervals", []) if i["status"] == "active"]
    b_active = [i for i in child_b.get("workIntervals", []) if i["status"] == "active"]
    a_pending = [i for i in child_a.get("workIntervals", []) if i["status"] == "pending-confirmation"]
    assert len(a_active) == 0
    assert len(a_pending) >= 1
    assert len(b_active) == 1
    # No overlapping active intervals anywhere.
    all_active = [i for t in await get_all_tasks(page) for c in (t.get("checklist") or []) for i in (c.get("workIntervals") or []) if i.get("status") == "active"]
    assert len(all_active) == 1

    # 6) Reload/page close does not manufacture focused time from stale active interval; recovery keeps it explicitly interrupted.
    # Leave child B active, then reload.
    await page.reload()
    await assert_ready(page, account_id)
    await open_tasks(page)
    await page.wait_for_timeout(500)
    state = await get_task(page, "task-parent")
    child_b = next(c for c in state["checklist"] if c["id"] == "child-b")
    b_active = [i for i in child_b.get("workIntervals", []) if i["status"] == "active"]
    b_interrupted = [i for i in child_b.get("workIntervals", []) if i["status"] == "interrupted"]
    assert len(b_active) == 0
    assert len(b_interrupted) >= 1
    # No confirmed duration fabricated by reload/interruption recovery.
    interrupted = b_interrupted[-1]
    assert interrupted.get("confirmedDurationMs") is None
    assert interrupted.get("status") == "interrupted" 

    # 7) Flow survives normal reload and persisted task/child state remains intact.
    state = await get_task(page, "task-parent")
    assert state["title"] == "Parent task"
    ids = [c["id"] for c in state["checklist"]]
    assert "child-a" in ids and "child-b" in ids
    # child A still has its pending/interval history
    child_a = next(c for c in state["checklist"] if c["id"] == "child-a")
    assert len(child_a.get("workIntervals", [])) >= 1

    # 8) Learner-declared minutes filters suggested small finishes; no estimate shrunk/fabricated.
    triage = await task_row(page, "task-triage")
    await expect(triage).to_be_visible()
    await ensure_checklist_open(page, "task-triage")
    # There should be reliable estimates based on 3 comparable confirmed history children.
    # Set available minutes too small for any fitting candidate (1 minute) -> no forced match.
    minutes_input = page.locator("#tasksTriageAvailableMinutes")
    await expect(minutes_input).to_be_visible()
    await minutes_input.fill("1")
    await minutes_input.dispatch_event("input")
    await minutes_input.dispatch_event("change")
    await page.wait_for_timeout(400)
    triage_list = page.locator("#tasksTriageList")
    await expect(triage_list).to_contain_text("No reliably estimated")
    # No estimate was shrunk/fabricated - check DB history intervals unchanged.
    triage_task = await get_task(page, "task-triage")
    hist = [c for c in triage_task["checklist"] if c["id"].startswith("hist-small-")]
    assert len(hist) == 3
    for c in hist:
        intervals = c.get("workIntervals") or []
        assert any(i.get("confirmedDurationMs") == 600000 for i in intervals)

    # A fitting window (15 minutes) should offer a candidate.
    await minutes_input.fill("15")
    await minutes_input.dispatch_event("input")
    await minutes_input.dispatch_event("change")
    await page.wait_for_timeout(400)
    content = await triage_list.text_content()
    assert "No reliably estimated" not in (content or "")
    assert "Small step" in (content or "") or "Triage parent" in (content or "")

    # 9) Learner workload overrides are editable, persisted and visible on the task.
    parent = await task_row(page, "task-parent")
    await parent.locator('[data-action="edit"]').first.click()
    edit_form = page.locator('.task-edit-form[data-task-id="task-parent"]')
    await expect(edit_form).to_be_visible()
    await edit_form.locator('[name="essentialOverride"]').select_option("essential")
    await edit_form.locator('button[type="submit"]').click()
    await expect(await task_row(page, "task-parent")).to_contain_text("Essential override")
    state = await get_task(page, "task-parent")
    assert state["essentialOverride"] == "essential"

    parent = await task_row(page, "task-parent")
    await parent.locator('[data-action="edit"]').first.click()
    edit_form = page.locator('.task-edit-form[data-task-id="task-parent"]')
    await expect(edit_form).to_be_visible()
    await edit_form.locator('[name="essentialOverride"]').select_option("discretionary")
    await edit_form.locator('button[type="submit"]').click()
    await expect(await task_row(page, "task-parent")).to_contain_text("Discretionary override")
    state = await get_task(page, "task-parent")
    assert state["essentialOverride"] == "discretionary"

    parent = await task_row(page, "task-parent")
    await parent.locator('[data-action="edit"]').first.click()
    edit_form = page.locator('.task-edit-form[data-task-id="task-parent"]')
    await edit_form.locator('[name="essentialOverride"]').select_option("")
    await edit_form.locator('button[type="submit"]').click()
    state = await get_task(page, "task-parent")
    assert state["essentialOverride"] is None

    # No critical page errors.
    severe = [e for e in browser_errors if e.startswith("[pageerror]") or "TypeError" in e or "ReferenceError" in e]
    assert severe == [], f"Browser errors: {severe[:5]}"


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            try:
                await test_tasks_checklist_flow(browser, base_url)
                print("tasks_checklist.py: PASS")
            finally:
                await browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
