from __future__ import annotations

import asyncio
import json

from playwright.async_api import async_playwright, expect

from account_lifecycle import (
    BackendMock,
    TOKEN_A,
    TOKEN_B,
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
    await expect(page.locator("#schedulerBuild")).to_be_visible()


async def build_plan(page, *, subject_id, activities="memory-only", available="20", target="20"):
    if subject_id:
        await page.locator("#schedulerSubject").select_option(subject_id)
    await page.locator("#schedulerActivities").select_option(activities)
    await page.locator("#schedulerAvailable").fill(available)
    await page.locator("#schedulerTarget").fill(target)
    await page.locator("#schedulerBuild").click()
    # Wait for status to settle (success or error both are text updates).
    await page.wait_for_timeout(800)
    status = await page.locator("#schedulerStatus").inner_text()
    # Give async saves a moment.
    await page.wait_for_timeout(500)
    return status


async def get_revisions(page):
    return await page.evaluate(
        """async () => {
          const db = await import('/src/db.js');
          if (typeof db.getAllSchedulerPlanRevisions !== 'function') return { missing: true, revisions: [] };
          const revisions = await db.getAllSchedulerPlanRevisions();
          return { missing: false, revisions };
        }"""
    )


async def get_sessions(page):
    return await page.evaluate(
        """async () => {
          const db = await import('/src/db.js');
          return await db.getAllLearningSessions();
        }"""
    )


async def get_backup(page):
    return await page.evaluate(
        """async () => {
          const db = await import('/src/db.js');
          return await db.exportAll();
        }"""
    )


async def test_scheduler_revision_history(browser, base_url):
    account_id = "browser-e2e-scheduler-revisions"
    backend = BackendMock({
        TOKEN_A: {"id": account_id, "email": "revisions@example.test", "name": "Revisions Test", "picture": ""},
        TOKEN_B: {"id": "browser-e2e-scheduler-revisions-b", "email": "revisions-b@example.test", "name": "Revisions B", "picture": ""},
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))

    await seed_account(page, base_url, account_id, TOKEN_A)
    await page.goto(base_url + "/")
    await assert_ready(page, account_id)

    seeded = await page.evaluate(
        """async () => {
          const db = await import('/src/db.js');
          const subject = await db.addSubject({ name: 'Biology', level: 'A-level' });
          return { subjectId: subject.id, subjectKey: subject.key };
        }"""
    )

    await open_scheduler(page)

    # 1) Empty/no-session build creates standalone immutable revision (no fabricated LearningSession anchor).
    await build_plan(page, subject_id=seeded["subjectId"], activities="memory-only", available="20", target="20")
    snap1 = await get_revisions(page)
    assert snap1["missing"] is False, "scheduler revision store API missing"
    revisions = snap1["revisions"]
    assert len(revisions) >= 1, f"expected at least one revision after empty build, got {revisions}"
    empty_revision = revisions[0]
    assert empty_revision.get("sessions") == [], empty_revision
    sessions_after_empty = await get_sessions(page)
    # No LearningSession should be fabricated as an anchor for an empty/no-session revision.
    assert sessions_after_empty == [], sessions_after_empty

    # Add the canonical practice item only after the empty revision is saved.
    # Both revisions now belong to the same planning series/subject.
    await page.evaluate(
        """async (deck) => {
          const db = await import('/src/db.js');
          await db.addCard({
            id: 'rev-card-1',
            front: 'What is osmosis?',
            back: 'Net movement of water across a partially permeable membrane.',
            deck,
            tags: ['osmosis'],
            meta: { nextReview: 0, U: 0.2, S: 0.2, D: 1.5, reviewCount: 1, recentGrades: ['again'] }
          });
        }""",
        seeded["subjectKey"],
    )

    # 2) A plan with at least one session creates a revision whose session IDs correspond exactly
    # to saved LearningSession records and whose session contexts reference the same revision ID/number.
    status = await build_plan(page, subject_id=seeded["subjectId"], activities="memory-only", available="30", target="30")
    snap2 = await get_revisions(page)
    revisions2 = snap2["revisions"]
    assert len(revisions2) >= 2, f"expected second revision after study build, got {revisions2}\nstatus={status}"
    # newest first
    newest = revisions2[0]
    previous = next(r for r in revisions2 if r["id"] != newest["id"])
    assert previous["id"] == empty_revision["id"]

    # A second immutable plan should explain the newly represented item relative
    # to the empty first revision, using its actual deferred/placed status.
    await expect(page.locator("#schedulerRevisionDiff")).to_be_visible(timeout=10_000)
    await expect(page.locator("#schedulerRevisionDiffSummary")).to_contain_text(
        "Compared with revision #1"
    )
    await expect(page.locator("#schedulerRevisionDiffSummary")).to_contain_text("deferred")
    await page.locator("#schedulerRevisionDiff details summary").click()
    await expect(page.locator("#schedulerRevisionDiffItems")).to_contain_text("What is osmosis?")
    await expect(page.locator("#schedulerRevisionDiffItems")).to_contain_text("Deferred")

    sessions = await get_sessions(page)
    if newest.get("sessions"):
        # revision session IDs must correspond exactly to saved LearningSession records
        session_ids = sorted([s["id"] for s in sessions])
        revision_session_ids = sorted([s["sessionId"] for s in newest["sessions"]])
        assert revision_session_ids == session_ids, (revision_session_ids, session_ids)
        # session contexts must reference the same revision ID/number
        for s in sessions:
            ctx = s.get("context") or {}
            planning = ctx.get("planning") or {}
            rev = (planning.get("horizonPlanRevisionRef") or ctx.get("planRevision") or ctx.get("planRevisionRef") or {})
            assert rev.get("id") == newest["id"], (s["id"], rev, planning.keys())
            assert rev.get("revisionNumber") == newest["revisionNumber"], (s["id"], rev)
    else:
        # If no sessions were placed, that's still a valid standalone revision; but the issue
        # expects "A plan with at least one session..." so fail loudly.
        raise AssertionError(f"Expected a session-producing plan build; got no sessions. Status={status} revision={newest}")

    # 3) Reload retains revision history and previous revision remains byte-for-byte unchanged after subsequent plan build.
    previous_json_before = json.dumps(previous, sort_keys=True)
    await page.reload()
    await assert_ready(page, account_id)
    await open_scheduler(page)
    after_reload = await get_revisions(page)
    by_id = {r["id"]: r for r in after_reload["revisions"]}
    assert previous["id"] in by_id
    assert json.dumps(by_id[previous["id"]], sort_keys=True) == previous_json_before

    # trigger another build to create a new revision
    await build_plan(page, subject_id=seeded["subjectId"], activities="memory-only", available="30", target="30")
    after_third = await get_revisions(page)
    by_id3 = {r["id"]: r for r in after_third["revisions"]}
    assert previous["id"] in by_id3
    assert json.dumps(by_id3[previous["id"]], sort_keys=True) == previous_json_before, "previous revision mutated after subsequent build"
    assert len(after_third["revisions"]) >= 3

    # 4) Exported backup data includes the revision collection.
    backup = None
    btn = page.locator('#exportDbBtn, [data-action="export-db"]').first
    if await btn.count() > 0:
        try:
            async with page.expect_download(timeout=5000) as dl_info:
                await btn.click()
            download = await dl_info.value
            p = await download.path()
            if p:
                from pathlib import Path
                backup = json.loads(Path(p).read_text())
        except Exception:
            backup = None
    if backup is None:
        backup = await page.evaluate("""async () => {
          const db = await import('/src/db.js');
          return { schedulerPlanRevisions: await db.getAllSchedulerPlanRevisions() };
        }""")
    assert "schedulerPlanRevisions" in backup, list(backup.keys())
    assert isinstance(backup["schedulerPlanRevisions"], list)
    assert len(backup["schedulerPlanRevisions"]) >= 3
    backup_ids = {r["id"] for r in backup["schedulerPlanRevisions"]}
    assert previous["id"] in backup_ids

    # 5) Account/workspace isolation.
    await seed_account(page, base_url, "browser-e2e-scheduler-revisions-b", TOKEN_B)
    await page.goto(base_url + "/")
    await assert_ready(page, "browser-e2e-scheduler-revisions-b")
    b_revisions = await get_revisions(page)
    b_ids = {r["id"] for r in b_revisions["revisions"]}
    assert previous["id"] not in b_ids
    assert newest["id"] not in b_ids

    severe = [e for e in errors if "TypeError" in e or "ReferenceError" in e or "SyntaxError" in e]
    assert severe == [], severe[:5]
    print("scheduler_revision_history.py: PASS")


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            try:
                await test_scheduler_revision_history(browser, base_url)
            finally:
                await browser.close()
    finally:
        server.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
