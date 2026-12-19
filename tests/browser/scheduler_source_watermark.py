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

async def open_scheduler(page):
    await open_tool(page, "scheduler")
    planning_panel = page.locator("#schedulerPlanningControls")
    if not await planning_panel.evaluate("(node) => node.open"):
        await page.locator("#schedulerPlanningControls > summary").click()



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
          const subject = await db.addSubject("Biology");
          // Give the revision a stable starting availability profile so later
          // preference-only edits can be distinguished from actual constraints.
          if (!await db.getLearnerProfile()) {
            await db.saveLearnerProfile({
              schedulerAvailability: {
                timeZone: "Europe/London",
                weeklyWindows: [],
                fixedEvents: []
              }
            });
          }
          return subject;
        }"""
    )

    # Create a genuine Scheduler revision with the production source projection.
    await open_scheduler(page)
    await expect(page.locator("#schedulerTool")).to_be_visible()
    await page.locator("#schedulerBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30000)
    initial = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const revision = revisions[0];
          const policy = await import("/src/tools/schedulerSourceWatermarkPolicy.js");
          const watermarkStores = (revision?.sourceWatermarks?.sources || [])
            .map((item) => item.store);
          return {
            count: revisions.length,
            id: revision?.id || null,
            watermarkCount: watermarkStores.length,
            watermarkStores,
            policyStores: [...policy.SCHEDULER_SOURCE_WATERMARK_STORES],
            taskCount: revision?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null
          };
        }"""
    )
    assert initial["count"] == 1, initial
    assert initial["id"], initial
    assert initial["watermarkCount"] == 19, initial
    assert sorted(initial["watermarkStores"]) == sorted(initial["policyStores"]), initial
    assert not ({"learningTargets", "learningTargetLinks", "learningTargetPrerequisites"} &
                set(initial["watermarkStores"])), initial
    assert initial["taskCount"] == 0, initial

    # A profile save that changes no Scheduler input must not stale the saved plan.
    # This exercises the actual IndexedDB event/reopen path, not just the pure
    # watermark comparator.
    await open_tool(page, "tasks")
    await expect(page.locator("#tasksTool")).to_be_visible()
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const saved = await db.getLearnerProfile();
          const profile = saved?.profile && typeof saved.profile === "object"
            ? saved.profile
            : {};
          await db.saveLearnerProfile({
            ...profile,
            unrelatedDisplayPreference: "compact",
            updatedAt: Date.now()
          });
        }"""
    )
    await open_scheduler(page)
    await expect(page.locator("#schedulerTool")).to_be_visible()
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=15000)
    cosmetic = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          return { count: revisions.length, latestId: revisions[0]?.id || null };
        }"""
    )
    assert cosmetic == {"count": 1, "latestId": initial["id"]}, cosmetic

    # Leave Scheduler, then mutate the canonical Todo store while its listener is absent.
    await open_tool(page, "tasks")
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
    await open_scheduler(page)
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
            newestId: newest?.id || null,
            newestTaskCount: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null,
            newestTimerFingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "timerHistory")?.fingerprint ?? null,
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

    # Timer history has its own store subscription rather than a db-change
    # event. Simulate a cross-tab history update through the real storage
    # listener and prove Scheduler observes it while this view remains open.
    await page.evaluate(
        """() => {
          const key = "nn-timer-history-v1";
          const dateKey = new Date().toISOString().slice(0, 10);
          const history = { days: { [dateKey]: { sessions: 1, ms: 300000 } } };
          const value = JSON.stringify(history);
          localStorage.setItem(key, value);
          window.dispatchEvent(new StorageEvent("storage", {
            key,
            newValue: value
          }));
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "Observed learning-time history changed."
    )
    timer_before = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const newest = revisions.find((row) => row.id !== revisionId &&
            row.revisionNumber === Math.max(...revisions.map((entry) => entry.revisionNumber)));
          return {
            count: revisions.length,
            newestId: newest?.id || null,
            timerFingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "timerHistory")?.fingerprint ?? null
          };
        }""",
        initial["id"]
    )
    assert timer_before["count"] == 3, timer_before
    assert timer_before["newestId"] == remote_after["newestId"], timer_before
    assert timer_before["timerFingerprint"] == remote_after["newestTimerFingerprint"], timer_before

    await page.locator("#schedulerReplanBuild").click()
    await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30000)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=30000)
    timer_after = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const previous = revisions.find((row) => row.id === revisionId);
          const newest = revisions.find((row) => row.revisionNumber ===
            Math.max(...revisions.map((entry) => entry.revisionNumber)));
          return {
            count: revisions.length,
            previousTaskCount: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.recordCount ?? null,
            previousTimerFingerprint: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "timerHistory")?.fingerprint ?? null,
            newestTimerFingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "timerHistory")?.fingerprint ?? null,
            newestReasons: (newest?.replanTriggers || []).map((item) => item.reason)
          };
        }""",
        initial["id"]
    )
    assert timer_after["count"] == 4, timer_after
    assert timer_after["previousTaskCount"] == 0, timer_after
    assert timer_after["previousTimerFingerprint"] == remote_after["newestTimerFingerprint"], timer_after
    assert timer_after["newestTimerFingerprint"] != timer_after["previousTimerFingerprint"], timer_after
    assert "Observed learning-time history changed." in timer_after["newestReasons"], timer_after

    # A profile write unrelated to availability must not prompt for a new plan.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const saved = await db.getLearnerProfile();
          await db.saveLearnerProfile({
            ...(saved?.profile || {}),
            unrelatedDisplayPreference: "compact"
          });
        }"""
    )
    await page.wait_for_timeout(600)
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden()
    profile_noise = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length;
        }"""
    )
    assert profile_noise == 4, profile_noise

    # An actual weekly-window change must still be detected.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const saved = await db.getLearnerProfile();
          await db.saveLearnerProfile({
            ...(saved?.profile || {}),
            schedulerAvailability: {
              timeZone: "Europe/London",
              weeklyWindows: [{
                id: "availability-window-added",
                weekday: ({
                  Sun: 0, Mon: 1, Tue: 2, Wed: 3,
                  Thu: 4, Fri: 5, Sat: 6
                })[new Intl.DateTimeFormat("en-GB", {
                  timeZone: "Europe/London",
                  weekday: "short"
                }).format(new Date())],
                startTime: "00:00",
                endTime: "23:59",
                disambiguation: null
              }],
              fixedEvents: []
            }
          });
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "Availability or learner settings changed."
    )
    availability_before = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const newest = revisions.find((row) =>
            row.revisionNumber === Math.max(...revisions.map((entry) => entry.revisionNumber)));
          return {
            count: revisions.length,
            id: newest?.id || null,
            availabilityFingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null
          };
        }"""
    )
    assert availability_before["count"] == 4, availability_before

    replan_button = page.locator("#schedulerReplanBuild")
    assert await replan_button.is_enabled(), "Availability replan button was disabled before explicit rebuild."
    await replan_button.click()
    try:
        await page.wait_for_function(
            """async () => {
              const db = await import("/src/db.js");
              return (await db.getAllSchedulerPlanRevisions()).length === 5;
            }""",
            timeout=30000
        )
        await expect(page.locator("#schedulerPlanPanel")).to_be_visible(timeout=30000)
        await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=8000)
    except (AssertionError, Exception) as error:
        diagnostic = await page.evaluate(
            """async () => {
              const db = await import("/src/db.js");
              const revisions = await db.getAllSchedulerPlanRevisions();
              const newest = revisions.reduce((best, row) =>
                !best || row.revisionNumber > best.revisionNumber ? row : best, null);
              return {
                visibleReasons: document.querySelector("#schedulerReplanReasons")?.textContent || "",
                statusText: document.querySelector("#schedulerStatus")?.textContent || "",
                buttonDisabled: document.querySelector("#schedulerReplanBuild")?.disabled ?? null,
                revisionCount: revisions.length,
                newestRevision: newest?.revisionNumber ?? null,
                latestWatermarks: newest?.sourceWatermarks?.sources || []
              };
            }"""
        )
        raise AssertionError("Availability rebuild did not settle: " + str(diagnostic)) from error
    availability_after = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const previous = revisions.find((row) => row.id === revisionId);
          const newest = revisions.find((row) => row.revisionNumber ===
            Math.max(...revisions.map((entry) => entry.revisionNumber)));
          return {
            count: revisions.length,
            previousId: previous?.id || null,
            previousFingerprint: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null,
            newestFingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null,
            newestReasons: (newest?.replanTriggers || []).map((item) => item.reason)
          };
        }""",
        availability_before["id"]
    )
    assert availability_after["count"] == 5, availability_after
    assert availability_after["previousId"] == availability_before["id"], availability_after
    assert availability_after["previousFingerprint"] == availability_before["availabilityFingerprint"], availability_after
    assert availability_after["newestFingerprint"] != availability_after["previousFingerprint"], availability_after
    assert "Availability or learner settings changed." in availability_after["newestReasons"], availability_after

    # Add a learner-entered, confirmed fixed event tomorrow inside a permitted
    # weekly window. This must change the Scheduler watermark and trigger an
    # explicit rebuild while preserving the previous immutable revision.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const profile = await db.getLearnerProfile();
          const zone = "Europe/London";
          const todayParts = Object.fromEntries(
            new Intl.DateTimeFormat("en-GB", {
              timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit"
            }).formatToParts(new Date())
              .filter((part) => part.type !== "literal")
              .map((part) => [part.type, Number(part.value)])
          );
          const tomorrowDate = new Date(Date.UTC(
            todayParts.year, todayParts.month - 1, todayParts.day + 1, 12
          ));
          const dateKey = tomorrowDate.toISOString().slice(0, 10);
          const weekday = ({
            Sun: 0, Mon: 1, Tue: 2, Wed: 3,
            Thu: 4, Fri: 5, Sat: 6
          })[new Intl.DateTimeFormat("en-GB", {
            timeZone: zone, weekday: "short"
          }).format(tomorrowDate)];
          const current = profile?.profile?.schedulerAvailability || {
            timeZone: zone, weeklyWindows: [], fixedEvents: []
          };
          await db.saveLearnerProfile({
            ...(profile?.profile || {}),
            schedulerAvailability: {
              ...current,
              timeZone: zone,
              weeklyWindows: [
                ...(current.weeklyWindows || []),
                {
                  id: "fixed-event-test-tomorrow-window",
                  weekday,
                  startTime: "08:00",
                  endTime: "18:00",
                  disambiguation: null
                }
              ],
              fixedEvents: [
                ...(current.fixedEvents || []),
                {
                  id: "fixed-event-test-confirmed",
                  title: "Confirmed appointment",
                  dateKey,
                  startTime: "09:00",
                  endTime: "09:30",
                  timeZone: zone,
                  source: "learner-entered",
                  confirmed: true,
                  disambiguation: null
                }
              ]
            }
          });
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "Availability or learner settings changed."
    )
    fixed_before = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const newest = revisions.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          return {
            count: revisions.length,
            id: newest?.id || null,
            fingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null
          };
        }"""
    )
    assert fixed_before["count"] == 5, fixed_before

    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === 6;
        }""",
        timeout=30000
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=8000)
    fixed_after = await page.evaluate(
        """async (previousId) => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const previous = revisions.find((row) => row.id === previousId);
          const newest = revisions.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          return {
            count: revisions.length,
            previousId: previous?.id || null,
            previousFingerprint: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null,
            newestFingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null,
            newestReasons: (newest?.replanTriggers || []).map((item) => item.reason)
          };
        }""",
        fixed_before["id"]
    )
    assert fixed_after["count"] == 6, fixed_after
    assert fixed_after["previousId"] == fixed_before["id"], fixed_after
    assert fixed_after["previousFingerprint"] == fixed_before["fingerprint"], fixed_after
    assert fixed_after["newestFingerprint"] != fixed_after["previousFingerprint"], fixed_after
    assert "Availability or learner settings changed." in fixed_after["newestReasons"], fixed_after

    # Rescheduling the confirmed fixed event must also stale the current plan.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const profile = await db.getLearnerProfile();
          const availability = profile?.profile?.schedulerAvailability || {};
          await db.saveLearnerProfile({
            ...(profile?.profile || {}),
            schedulerAvailability: {
              ...availability,
              fixedEvents: (availability.fixedEvents || []).map((event) =>
                event.id === "fixed-event-test-confirmed"
                  ? { ...event, startTime: "10:00", endTime: "10:30" }
                  : event
              )
            }
          });
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "Availability or learner settings changed."
    )
    reschedule_before = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const rows = await db.getAllSchedulerPlanRevisions();
          const newest = rows.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          return {
            count: rows.length,
            id: newest?.id || null,
            fingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null
          };
        }"""
    )
    assert reschedule_before["count"] == 6, reschedule_before
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === 7;
        }""",
        timeout=30000
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=8000)
    reschedule_after = await page.evaluate(
        """async (previousId) => {
          const db = await import("/src/db.js");
          const rows = await db.getAllSchedulerPlanRevisions();
          const previous = rows.find((row) => row.id === previousId);
          const newest = rows.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          return {
            count: rows.length,
            previousId: previous?.id || null,
            previousFingerprint: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null,
            newestFingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null
          };
        }""",
        reschedule_before["id"]
    )
    assert reschedule_after["count"] == 7, reschedule_after
    assert reschedule_after["previousId"] == reschedule_before["id"], reschedule_after
    assert reschedule_after["previousFingerprint"] == reschedule_before["fingerprint"], reschedule_after
    assert reschedule_after["newestFingerprint"] != reschedule_after["previousFingerprint"], reschedule_after

    # Removing the fixed event is itself a changed temporal constraint.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const profile = await db.getLearnerProfile();
          const availability = profile?.profile?.schedulerAvailability || {};
          await db.saveLearnerProfile({
            ...(profile?.profile || {}),
            schedulerAvailability: {
              ...availability,
              fixedEvents: (availability.fixedEvents || [])
                .filter((event) => event.id !== "fixed-event-test-confirmed")
            }
          });
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "Availability or learner settings changed."
    )
    removal_before = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const rows = await db.getAllSchedulerPlanRevisions();
          const newest = rows.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          return {
            count: rows.length,
            id: newest?.id || null,
            fingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null
          };
        }"""
    )
    assert removal_before["count"] == 7, removal_before
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === 8;
        }""",
        timeout=30000
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=8000)
    removal_after = await page.evaluate(
        """async (previousId) => {
          const db = await import("/src/db.js");
          const rows = await db.getAllSchedulerPlanRevisions();
          const previous = rows.find((row) => row.id === previousId);
          const newest = rows.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          return {
            count: rows.length,
            previousId: previous?.id || null,
            previousFingerprint: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null,
            newestFingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "learnerProfiles")?.fingerprint ?? null
          };
        }""",
        removal_before["id"]
    )
    assert removal_after["count"] == 8, removal_after
    assert removal_after["previousId"] == removal_before["id"], removal_after
    assert removal_after["previousFingerprint"] == removal_before["fingerprint"], removal_after
    assert removal_after["newestFingerprint"] != removal_after["previousFingerprint"], removal_after

    # Editing an existing trusted Todo due date is a material scheduling
    # constraint change even when the task count and identity remain stable.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const task = (await db.getAllTasks()).find(
            (row) => row.id === "created-while-scheduler-closed"
          );
          if (!task) throw new Error("Expected the off-screen Todo task to exist.");
          await db.addTask({
            ...task,
            dueDate: new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10)
          });
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )
    deadline_before = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const rows = await db.getAllSchedulerPlanRevisions();
          const newest = rows.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          return {
            count: rows.length,
            id: newest?.id || null,
            fingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.fingerprint ?? null
          };
        }"""
    )
    assert deadline_before["count"] == 8, deadline_before
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === 9;
        }""",
        timeout=30000
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=8000)
    deadline_after = await page.evaluate(
        """async (previousId) => {
          const db = await import("/src/db.js");
          const rows = await db.getAllSchedulerPlanRevisions();
          const previous = rows.find((row) => row.id === previousId);
          const newest = rows.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          return {
            count: rows.length,
            previousId: previous?.id || null,
            previousFingerprint: previous?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.fingerprint ?? null,
            newestFingerprint: newest?.sourceWatermarks?.sources
              ?.find((item) => item.store === "tasks")?.fingerprint ?? null,
            newestReasons: (newest?.replanTriggers || []).map((item) => item.reason)
          };
        }""",
        deadline_before["id"]
    )
    assert deadline_after["count"] == 9, deadline_after
    assert deadline_after["previousId"] == deadline_before["id"], deadline_after
    assert deadline_after["previousFingerprint"] == deadline_before["fingerprint"], deadline_after
    assert deadline_after["newestFingerprint"] != deadline_after["previousFingerprint"], deadline_after
    assert "A Todo task, checklist or deadline changed." in deadline_after["newestReasons"], deadline_after

    # Promote the same canonical task to a high-importance due-today obligation,
    # then clear its deadline. The essential floor must respond to both changes.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const task = (await db.getAllTasks()).find(
            (row) => row.id === "created-while-scheduler-closed"
          );
          if (!task) throw new Error("Expected the off-screen Todo task to exist.");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          await db.addTask({
            ...task,
            importance: 5,
            dueDate: latest.todayDateKey
          });
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === 10;
        }""",
        timeout=30000
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=8000)
    due_today = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          const today = latest.dayPlans.find((day) => day.dateKey === latest.todayDateKey);
          return {
            revisionId: latest.id,
            essentialUnestimated: today?.candidateCounts?.todoEssentialUnestimated ?? null,
            taskDueDate: (await db.getAllTasks()).find(
              (row) => row.id === "created-while-scheduler-closed"
            )?.dueDate || ""
          };
        }"""
    )
    assert due_today["essentialUnestimated"] == 1, due_today
    assert due_today["taskDueDate"], due_today

    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const task = (await db.getAllTasks()).find(
            (row) => row.id === "created-while-scheduler-closed"
          );
          if (!task) throw new Error("Expected the due-today Todo task to exist.");
          await db.addTask({ ...task, dueDate: "" });
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === 11;
        }""",
        timeout=30000
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=8000)
    cleared = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          const today = latest.dayPlans.find((day) => day.dateKey === latest.todayDateKey);
          const task = (await db.getAllTasks()).find(
            (row) => row.id === "created-while-scheduler-closed"
          );
          return {
            revisionId: latest.id,
            essentialUnestimated: today?.candidateCounts?.todoEssentialUnestimated ?? null,
            taskDueDate: task?.dueDate || "",
            triggerReasons: (latest.replanTriggers || []).map((item) => item.reason)
          };
        }"""
    )
    assert cleared["essentialUnestimated"] == 0, cleared
    assert cleared["taskDueDate"] == "", cleared
    assert "A Todo task, checklist or deadline changed." in cleared["triggerReasons"], cleared

    # A learner override is also a workload input: it must promote an otherwise
    # non-urgent task, and a later discretionary override must remove it again.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const task = (await db.getAllTasks()).find(
            (row) => row.id === "created-while-scheduler-closed"
          );
          if (!task) throw new Error("Expected the Todo task to exist.");
          await db.addTask({
            ...task,
            importance: 1,
            dueDate: "",
            essentialOverride: "essential"
          });
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === 12;
        }""",
        timeout=30000
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=8000)
    promoted = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          const today = latest.dayPlans.find((day) => day.dateKey === latest.todayDateKey);
          const task = (await db.getAllTasks()).find(
            (row) => row.id === "created-while-scheduler-closed"
          );
          return {
            essentialUnestimated: today?.candidateCounts?.todoEssentialUnestimated ?? null,
            essentialOverride: task?.essentialOverride || null
          };
        }"""
    )
    assert promoted == {"essentialUnestimated": 1, "essentialOverride": "essential"}, promoted

    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const task = (await db.getAllTasks()).find(
            (row) => row.id === "created-while-scheduler-closed"
          );
          if (!task) throw new Error("Expected the explicitly essential Todo task to exist.");
          await db.addTask({ ...task, essentialOverride: "discretionary" });
        }"""
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=15000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A Todo task, checklist or deadline changed."
    )
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).length === 13;
        }""",
        timeout=30000
    )
    await expect(page.locator("#schedulerReplanNotice")).to_be_hidden(timeout=8000)
    demoted = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const revisions = await db.getAllSchedulerPlanRevisions();
          const latest = revisions.reduce((best, row) =>
            !best || row.revisionNumber > best.revisionNumber ? row : best, null);
          const today = latest.dayPlans.find((day) => day.dateKey === latest.todayDateKey);
          const task = (await db.getAllTasks()).find(
            (row) => row.id === "created-while-scheduler-closed"
          );
          return {
            essentialUnestimated: today?.candidateCounts?.todoEssentialUnestimated ?? null,
            essentialOverride: task?.essentialOverride || null
          };
        }"""
    )
    assert demoted == {"essentialUnestimated": 0, "essentialOverride": "discretionary"}, demoted
    print("PASS: learner workload overrides promote and remove a Todo task from the essential floor through explicit replanning")

    print("PASS: a due-today essential Todo obligation enters the floor and is removed when its deadline is cleared")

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
