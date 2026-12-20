from __future__ import annotations

import asyncio
import json
import socket
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
TOKEN_A = "A" * 43
TOKEN_B = "B" * 43
ACTIVE_DB_KEY = "neuronet.active-db-name.v1"
AUTH_TOKEN_KEY = "neuronet.auth-token.v1"
PENDING_RESTORE_KEY = "neuronet.pending-cloud-restore.v1"
DEVICE_MODES_KEY = "neuronet.device-modes.v1"


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def start_static_server():
    handler = partial(QuietHandler, directory=str(ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, f"http://127.0.0.1:{server.server_port}"


class BackendMock:
    def __init__(self, users, *, hold_device_registration=False,
                 fail_snapshot_pages=0, snapshot_records=None):
        self.users = users
        self.hold_device_registration = hold_device_registration
        self.registration_started = asyncio.Event()
        self.release_registration = asyncio.Event()
        if not hold_device_registration:
            self.release_registration.set()

        self.fail_snapshot_pages = fail_snapshot_pages
        self.snapshot_records = snapshot_records or []
        self.snapshot_pages = 0
        self.snapshot_starts = 0
        self.snapshot_finishes = 0
        self.device_registrations = 0
        self.push_batches = []
        self.request_paths = []

    async def handle(self, route):
        request = route.request
        path = urlparse(request.url).path
        self.request_paths.append(path)

        async def reply(value, status=200):
            await route.fulfill(
                status=status,
                content_type="application/json",
                body=json.dumps(value)
            )

        if path == "/health":
            await reply({
                "service": "neuronet-backend",
                "status": "ok",
                "database": "connected"
            })
            return

        if path == "/auth/config":
            await reply({"clientId": "browser-test-client.apps.googleusercontent.com"})
            return

        if path == "/auth/user":
            token = request.headers.get("authorization", "").removeprefix("Bearer ")
            user = self.users.get(token)
            if user:
                await reply(user)
            else:
                await reply({"error": "Invalid test session"}, 401)
            return

        if path == "/auth/logout":
            await reply({"success": True})
            return

        if path == "/api/devices/register":
            self.device_registrations += 1
            self.registration_started.set()
            if self.hold_device_registration:
                await self.release_registration.wait()
            try:
                body = json.loads(request.post_data or "{}")
            except json.JSONDecodeError:
                body = {}
            mode = body.get("mode") or "personal"
            await reply({"device": {"mode": mode}})
            return

        if path == "/api/sync/bootstrap":
            await reply({
                "recordCount": len(self.snapshot_records),
                "revision": 3 if self.snapshot_records else 0,
                "baselineRevision": 0
            })
            return

        if path == "/api/sync/pull":
            try:
                body = json.loads(request.post_data or "{}")
            except json.JSONDecodeError:
                body = {}
            cursor = int(body.get("cursor") or 0)
            await reply({
                "changes": [],
                "nextCursor": cursor,
                "revision": 3 if self.snapshot_records else 0,
                "baselineRevision": 0,
                "hasMore": False
            })
            return

        if path == "/api/sync/push":
            try:
                body = json.loads(request.post_data or "{}")
            except json.JSONDecodeError:
                body = {}
            operations = body.get("operations") or []
            self.push_batches.append(operations)
            await reply({
                "results": [
                    {
                        "operationId": operation.get("operationId"),
                        "status": "applied",
                        "version": 1,
                        "revision": 3
                    }
                    for operation in operations
                ]
            })
            return

        if path == "/api/sync/snapshot/start":
            self.snapshot_starts += 1
            await reply({
                "snapshotId": f"browser-e2e-snapshot-{self.snapshot_starts}",
                "revision": 3,
                "baselineRevision": 0,
                "recordCount": len(self.snapshot_records),
                "lastCompactedAt": 0
            })
            return

        if path == "/api/sync/snapshot/page":
            self.snapshot_pages += 1
            if self.fail_snapshot_pages:
                self.fail_snapshot_pages -= 1
                await reply({"error": "Simulated interrupted snapshot"}, 500)
                return
            try:
                body = json.loads(request.post_data or "{}")
            except json.JSONDecodeError:
                body = {}
            await reply({
                "snapshotId": body.get("snapshotId"),
                "revision": 3,
                "records": self.snapshot_records,
                "hasMore": False,
                "nextCursor": None
            })
            return

        if path == "/api/sync/snapshot/finish":
            self.snapshot_finishes += 1
            await reply({"finished": True})
            return

        if path == "/api/sync/inspect":
            await reply({
                "revision": 3 if self.snapshot_records else 0,
                "liveRecordCount": len(self.snapshot_records),
                "replacementCheckpoint": None
            })
            return

        await reply({"error": f"Unexpected backend request: {path}"}, 404)


async def configure_context(context, backend):
    await context.route(
        "https://neuronet-backend.onrender.com/**",
        backend.handle
    )
    async def google_identity_stub(route):
        await route.fulfill(
            status=200,
            content_type="application/javascript",
            body=(
                "window.google={accounts:{oauth2:{"
                "initCodeClient:()=>({requestCode:()=>{}})"
                "}}};"
            )
        )

    await context.route(
        "https://accounts.google.com/gsi/client",
        google_identity_stub
    )


async def seed_account(page, base_url, account_id, token, *,
                       mode="personal", records=None, pending_restore=False):
    await page.goto(base_url + "/__browser_test_seed__")
    await page.evaluate(
        """async (config) => {
          window.DEMO_MODE = false;
          window.APP_VERSION = "v10";
          const db = await import("/src/db.js");
          const databaseName = "neuronet-account-" + config.accountId;
          await db.initDB(databaseName);
          await db.setSyncState("activeAccount", config.accountId);
          for (const record of config.records) await db.addNode(record);
          db.closeDB();

          localStorage.setItem("neuronet.active-db-name.v1", databaseName);
          localStorage.setItem("neuronet.auth-token.v1", config.token);
          localStorage.setItem("neuronet.device-modes.v1",
            JSON.stringify({ [config.accountId]: config.mode }));
          localStorage.setItem("nn-first-visit", "1");
          localStorage.setItem("nn-data-hint-dismissed", "1");

          if (config.pendingRestore) {
            localStorage.setItem("neuronet.pending-cloud-restore.v1", config.accountId);
          } else {
            localStorage.removeItem("neuronet.pending-cloud-restore.v1");
          }
        }""",
        {
            "accountId": account_id,
            "token": token,
            "mode": mode,
            "records": records or [],
            "pendingRestore": pending_restore
        }
    )


async def assert_ready(page, account_id):
    await page.wait_for_function(
        "(id) => window.neuronetAccountReady === true && window.currentUser?.id === id",
        arg=account_id,
        timeout=45_000
    )


async def open_tool(page, tool_id: str):
    """Open a tool through the real catalogue when it is not already pinned."""
    await page.locator("#browseToolsBtn").wait_for(state="visible", timeout=15_000)
    await page.wait_for_timeout(250)
    onboarding = page.locator(".nn-onboard:not([hidden])")
    if await onboarding.count():
        await onboarding.locator("[data-skip]").click()

    pinned = page.locator(f'.tool-btn[data-tool="{tool_id}"]')
    if await pinned.count():
        await pinned.click()
        return

    await page.locator("#browseToolsBtn").click()
    direct_open = page.locator(f'.nn-catalogue [data-open="{tool_id}"]')
    await direct_open.wait_for(state="visible", timeout=15_000)
    await direct_open.click()


async def open_scheduler(page, *, planning=False):
    await open_tool(page, "scheduler")
    if planning:
        planning_panel = page.locator("#schedulerPlanningControls")
        if not await planning_panel.evaluate("(node) => node.open"):
            await page.locator("#schedulerPlanningControls > summary").click()


async def test_account_activation(browser, base_url):
    account_id = "browser-e2e-activation"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "activation@example.test",
            "name": "Activation Test",
            "picture": ""
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    page_errors = []
    request_failures = []
    console_errors = []
    page.on("pageerror", lambda error: page_errors.append(str(error)))
    page.on("requestfailed", lambda request: request_failures.append(
        request.url + " :: " + str(request.failure)
    ))
    page.on("console", lambda message: console_errors.append(message.text)
            if message.type == "error" else None)

    await seed_account(
        page, base_url, account_id, TOKEN_A,
        records=[{
            "id": "activation-local-record",
            "type": "definition",
            "text": "Existing local study data",
            "subject": "Biology"
        }]
    )
    await page.goto(base_url + "/")
    try:
        await assert_ready(page, account_id)
    except Exception:
        try:
            browser_state = await page.evaluate("""() => ({
                readyState: document.readyState,
                accountReady: window.neuronetAccountReady,
                initialSyncSucceeded: window.neuronetInitialSyncSucceeded,
                currentUserId: window.currentUser?.id || null,
                authTokenPresent: Boolean(localStorage.getItem("neuronet.auth-token.v1")),
                activeDatabase: localStorage.getItem("neuronet.active-db-name.v1"),
                loadingDisplay: document.querySelector("#loadingOverlay")?.style.display || null,
                pageTitle: document.title
            })""")
        except Exception as diagnostic_error:
            browser_state = {"diagnosticError": str(diagnostic_error)}
        print("ACCOUNT ACTIVATION DIAGNOSTICS:", {
            "browser": browser_state,
            "backendRequestPaths": backend.request_paths,
            "deviceRegistrations": backend.device_registrations,
            "pageErrors": page_errors,
            "requestFailures": request_failures,
            "consoleErrors": console_errors,
        })
        raise

    selected_db = await page.evaluate(
        "(key) => localStorage.getItem(key)",
        ACTIVE_DB_KEY
    )
    assert selected_db == "neuronet-account-" + account_id, selected_db
    assert backend.device_registrations >= 1
    print("PASS: authenticated startup activates the correct account workspace")

    await context.close()


async def test_exam_question_capture_and_attempt_history(browser, base_url):
    account_id = "browser-e2e-exam-questions"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "exam-questions@example.test",
            "name": "Exam Question Test",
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
    subject = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const biology = await db.addSubject({ name: "Biology", level: "A-level" });
          const membranesTopic = await db.saveTopic({
            id: "biology-membranes-topic",
            subjectId: biology.id,
            title: "Cell membranes"
          });
          await db.addCard({
            id: "mixed-preview-biology-card",
            front: "What is active transport?",
            back: "Movement against a concentration gradient using energy.",
            deck: biology.key,
            priority: 5,
            meta: {
              nextReview: 0,
              U: 0.85,
              S: 0.7,
              D: 2,
              reviewCount: 2,
              recentGrades: ["didnt_know"]
            }
          });
          await db.addNode({
            id: "mixed-preview-biology-analysis",
            type: "analysis",
            title: "Explain membrane transport",
            analysis: "Connect ATP hydrolysis to the transport protein.",
            subject: biology.key,
            subjectId: biology.id,
            meta: { nextReview: 0, U: 0.75, S: 1, D: 2, reviewCount: 1 }
          });
          return { id: biology.id, key: biology.key, topicId: membranesTopic.id };
        }"""
    )

    await open_tool(page, "exam")
    await page.locator("#eqAddQuestion").wait_for(state="visible", timeout=15_000)
    await page.locator("#eqSubjectFilter").select_option(subject["id"])
    await page.locator("#eqAddQuestion").click()
    await page.locator("#eqPrompt").fill(
        "Explain how active transport moves substances across a cell membrane."
    )
    await page.locator("#eqMarkScheme").fill(
        "ATP supplies energy; substances move against the concentration gradient."
    )
    await page.locator("#eqTotalMarks").fill("3")
    assert await page.locator("#eqSaveStartCold").is_disabled()
    await page.locator("#eqInitialExposure").select_option("previously-seen")
    assert await page.locator("#eqSaveStartCold").is_disabled()
    await page.locator("#eqInitialExposure").select_option("unseen")
    assert not await page.locator("#eqSaveStartCold").is_disabled()
    await page.locator('input[name="examBoard"]').fill("AQA")
    await page.locator('input[name="qualification"]').fill("A-level")
    await page.locator('input[name="paperId"]').fill("aqa-biology-2025-paper-1")
    await page.locator('input[name="paperNumber"]').fill("1")
    await page.locator("#eqTopicIds").select_option(subject["topicId"])
    await page.locator('input[name="questionNumber"]').fill("4")
    await page.locator('input[name="questionSourceLabel"]').fill("Official question paper")
    await page.locator('input[name="markSchemeSourceLabel"]').fill("Official mark scheme")

    await page.locator("[data-add-part]").click()
    await page.locator("#eqParts [data-part-label]").fill("(a)")
    await page.locator("#eqParts [data-part-prompt]").fill(
        "Explain the role of ATP."
    )
    await page.locator("#eqParts [data-part-marks]").fill("2")
    await page.locator("#eqParts [data-part-scheme]").fill(
        "ATP hydrolysis releases energy."
    )
    await page.locator("#eqParts [data-part-skills]").fill("explanation")
    await page.locator("#eqParts [data-part-topics]").select_option(subject["topicId"])
    await page.locator("#eqSaveStartCold").click()
    await page.locator("#eqDetail .eq-content-block").wait_for(state="visible")
    assert await page.locator("#eqAttemptMode").input_value() == "cold-first-attempt"
    assert await page.locator("#eqExposure").input_value() == "unseen"
    assert await page.locator("#eqPlannedDuration").input_value() == "3"
    await page.locator("#eqPlannedDuration").fill("4")

    await page.locator("#eqPracticePanel").evaluate("(node) => node.open = true")
    await page.locator("#eqScopePaperId").fill("aqa-biology-2025-paper-1")
    await page.locator("#eqPracticeMode").select_option("coverage")
    await page.locator("#eqBuildPracticeQueue").click()
    await page.locator("#eqPracticeList .eq-practice-item").wait_for(state="visible")
    assert "Not yet attempted" in await page.locator("#eqPracticeList").inner_text()

    await page.locator("#eqMixedSessionPanel").evaluate("(node) => node.open = true")
    await page.locator("#eqStudyAvailableMinutes").fill("30")
    await page.locator("#eqStudySessionMinutes").fill("1")
    await page.locator("#eqStudyBreakAfterMinutes").fill("1")
    await page.locator("#eqStudyBreakMinutes").fill("2")
    await page.locator("#eqBuildMixedPlan").click()
    await page.wait_for_function(
        "() => document.querySelector('#eqStatus')?.textContent === 'Mixed study session preview built.'",
        timeout=15_000
    )
    mixed_text = await page.locator("#eqMixedPlanList").inner_text()
    mixed_summary = await page.locator("#eqMixedPlanSummary").inner_text()
    mixed_status = await page.locator("#eqStatus").inner_text()
    mixed_mode_value = await page.locator("#eqMixedContentMode").input_value()
    memory_diagnostics = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const subjects = await db.getSubjects();
          const cards = await db.getAllCards();
          const nodes = await db.getAllNodes();
          const selectedId = document.querySelector("#eqSubjectFilter")?.value || "";
          const selected = subjects.find((item) => item.id === selectedId);
          return {
            selectedId,
            selectedKey: selected?.key || null,
            matchingCards: selected ? cards.filter((card) => card.deck === selected.key).map((card) => ({
              id: card.id, deck: card.deck, nextReview: card.meta?.nextReview
            })) : [],
            dueCards: selected ? (await db.getDueCardsForDeck(selected.key, { limit: 999 })).map((card) => ({
              id: card.id, deck: card.deck, nextReview: card.meta?.nextReview
            })) : [],
            matchingAnalyses: selected ? nodes.filter((node) => node.type === "analysis" && (node.subject === selected.key || node.subjectId === selected.id)).map((node) => ({
              id: node.id, subject: node.subject, subjectId: node.subjectId, nextReview: node.meta?.nextReview
            })) : []
          };
        }"""
    )
    print("DEBUG mixed-only preview:", {
        "summary": mixed_summary,
        "status": mixed_status,
        "filter": await page.locator("#eqSubjectFilter").input_value(),
        "mode": mixed_mode_value,
        "containsExpectedCard": "What is active transport?" in mixed_text,
        "containsExpectedAnalysis": "Explain membrane transport" in mixed_text,
        "repr": repr(mixed_text),
        "memory": memory_diagnostics
    })
    assert "What is active transport?" in mixed_text, mixed_text
    assert "Paper 1" in mixed_text and "Q4" in mixed_text, mixed_text
    assert "Explain membrane transport" in mixed_text, mixed_text
    assert "Needs a duration estimate" in mixed_text, mixed_text
    assert "Essential" in mixed_text, mixed_text
    mixed_summary = await page.locator("#eqMixedPlanSummary").inner_text()
    assert "without a time estimate" in mixed_summary, mixed_summary

    await page.get_by_text("Reveal mark scheme").click()
    assert "ATP supplies energy" in await page.locator(".eq-mark-scheme").inner_text()

    answer_timer_button = page.locator('#eqDetail [data-action="answer-timer"]')
    # Saving with "start-cold" already starts the answer timer. Confirm that
    # state, let it cross the 500 ms evidence threshold, then stop it.
    await page.wait_for_function(
        "() => document.querySelector('#eqDetail [data-action=\"answer-timer\"]')?.textContent === 'Finish answering'",
        timeout=5_000
    )
    await page.wait_for_timeout(650)
    await answer_timer_button.click()
    await page.wait_for_function(
        "() => document.querySelector('#eqDetail [data-action=\"answer-timer\"]')?.textContent === 'Start answer timer'",
        timeout=5_000
    )
    await page.locator('#eqDetail [data-action="marking-timer"]').click()
    await page.wait_for_timeout(120)
    await page.locator('#eqDetail [data-action="marking-timer"]').click()
    await page.locator('#eqAttemptForm textarea[name="responseText"]').fill(
        "ATP hydrolysis releases energy, allowing the cell to move substances against the concentration gradient."
    )
    await page.locator('#eqAttemptForm textarea[name="reviewNotes"]').fill(
        "I need to connect ATP hydrolysis to the transport protein more precisely."
    )
    await page.locator("#eqAwardedMarks").fill("2")
    await page.locator("#eqMarkingSource").select_option("official-mark-scheme")
    await page.locator("#eqAttemptForm [data-attempt-part]").fill("1")
    first_part_row = page.locator("#eqAttemptForm .eq-part-mark-row").first
    reason_code_inputs = first_part_row.locator("[data-attempt-reason-code]")
    await expect(reason_code_inputs).to_have_count(7)
    reason_letters = await first_part_row.locator(".eq-lost-reason-pill span").all_inner_texts()
    assert [letter.strip() for letter in reason_letters] == list("KCMAPQT"), reason_letters
    assert "Error Logs turn mistakes from Memory and exam practice into searchable evidence" in await page.locator("#eqAttemptForm .eq-lost-reason-explainer").inner_text()
    await first_part_row.locator(".eq-lost-reason-pill").first.click()
    assert await reason_code_inputs.first.is_checked()
    await page.locator("#eqAttemptForm .eq-lost-reason-help summary").click()
    await expect(page.locator("#eqAttemptForm .eq-lost-reason-help table tbody tr")).to_have_count(7)
    await page.locator('#eqAttemptForm button[type="submit"]').click()
    await page.get_by_text("2 / 3 marks · 67%").wait_for(state="visible", timeout=15_000)
    await page.locator(".eq-attempt-response summary").click()
    history_text = await page.locator(".eq-attempt-response").inner_text()
    assert "ATP hydrolysis releases energy" in history_text, history_text
    assert "transport protein more precisely" in history_text, history_text
    assert "Target 4m" in await page.locator(".eq-history-row").inner_text()

    await page.locator("#eqBuildPracticeQueue").click()
    assert "No questions in this scope" in await page.locator("#eqPracticeSummary").inner_text()

    saved = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const questions = await db.getAllExamQuestions();
          const attempts = await db.getAllExamQuestionAttempts();
          return { questions, attempts };
        }"""
    )
    assert len(saved["questions"]) == 1, saved
    assert len(saved["attempts"]) == 1, saved
    question_id = saved["questions"][0]["id"]
    first_question_text = saved["questions"][0]["prompt"]
    assert saved["questions"][0]["captureExposure"] == "unseen", saved
    first_attempt = saved["attempts"][0]
    assert first_attempt["questionVersion"] == 1, first_attempt
    assert first_attempt["outcome"]["awardedMarks"] == 2, first_attempt
    assert first_attempt["timing"]["answeringTimeMs"] >= 500, first_attempt
    assert first_attempt["timing"]["markingDwellMs"] >= 100, first_attempt
    assert first_attempt["parts"][0]["lostMarkReasonCodes"] == ["K"], first_attempt
    assert first_attempt["timing"]["plannedDurationMs"] == 240000, first_attempt
    assert first_attempt["parts"][0]["awardedMarks"] == 1, first_attempt
    assert "ATP hydrolysis releases energy" in first_attempt["responseText"], first_attempt
    assert "transport protein" in first_attempt["reviewNotes"], first_attempt

    await page.locator('#eqDetail [data-action="edit"]').click()
    await page.locator("#eqPrompt").fill(
        "Describe how ATP provides energy for active transport."
    )
    await page.locator('#eqEditorForm button[name="saveAction"][value="save-only"]').click()
    await page.wait_for_function(
        """async (id) => {
          const db = await import("/src/db.js");
          const question = await db.getExamQuestion(id);
          return question?.contentVersion === 2;
        }""",
        arg=question_id,
        timeout=15_000
    )
    await page.locator("#eqBuildPracticeQueue").click()
    assert "Question content changed" in await page.locator("#eqPracticeList").inner_text()

    history = await page.evaluate(
        """async (id) => {
          const db = await import("/src/db.js");
          const question = await db.getExamQuestion(id);
          const attempts = await db.getExamQuestionAttemptsForQuestion(id);
          return { question, attempts };
        }""",
        question_id
    )
    assert history["question"]["contentHistory"][0]["prompt"] == first_question_text
    assert history["attempts"][0]["questionVersion"] == 1
    assert history["question"]["contentVersion"] == 2

    # Memory-only previews remain available without an exam-question scope.
    # The mixed-session controls are nested inside the scoped-practice details.
    await page.locator("#eqPracticePanel").evaluate("(node) => node.open = true")
    await page.locator("#eqMixedSessionPanel").evaluate("(node) => node.open = true")
    await page.locator("#eqMixedContentMode").select_option("memory-only")
    await page.locator("#eqStudyAvailableMinutes").fill("20")
    await page.locator("#eqStudySessionMinutes").fill("10")
    await page.locator("#eqBuildMixedPlan").click()
    await page.wait_for_function(
        "() => document.querySelector('#eqStatus')?.textContent === 'Mixed study session preview built.'",
        timeout=15_000
    )
    mixed_text = await page.locator("#eqMixedPlanList").inner_text()
    assert "What is active transport?" in mixed_text, mixed_text
    assert "Explain membrane transport" in mixed_text, mixed_text
    assert "Describe how ATP provides energy for active transport" not in mixed_text, mixed_text
    assert "without a time estimate" in await page.locator("#eqMixedPlanSummary").inner_text()

    # Exercise an actual Scheduler-led exam attempt. The saved question has a
    # new content version, so coverage mode should select that current version.
    await open_scheduler(page, planning=True)
    await page.locator("#schedulerBuild").wait_for(state="visible", timeout=15_000)
    await page.locator("#schedulerSubject").select_option(subject["id"])
    await page.locator("#schedulerActivities").select_option("exam-only")
    await page.locator("#schedulerExamMode").select_option("coverage")
    topic_checkbox = page.locator(
        '#schedulerTopicIds input[type="checkbox"][value="' + subject["topicId"] + '"]'
    )
    await topic_checkbox.wait_for(state="visible", timeout=15_000)
    await topic_checkbox.check()
    selected_scope_topics = await page.locator(
        '#schedulerTopicIds input[type="checkbox"]:checked'
    ).evaluate_all("(inputs) => inputs.map((input) => input.value)")
    assert selected_scope_topics == [subject["topicId"]], selected_scope_topics
    await page.locator("#schedulerPaperId").select_option("aqa-biology-2025-paper-1")
    await page.locator("#schedulerAvailable").fill("25")
    await page.locator("#schedulerTarget").fill("10")
    previous_scheduler_status = await page.locator("#schedulerStatus").inner_text()
    await page.locator("#schedulerBuild").click()
    await page.wait_for_function(
        """(previous) => {
            const status = document.querySelector("#schedulerStatus")?.textContent.trim() || "";
            return status !== previous && status.length > 0 && !status.startsWith("Refreshing source evidence");
        }""",
        arg=previous_scheduler_status,
        timeout=15_000
    )
    scheduler_status = await page.locator("#schedulerStatus").inner_text()
    assert scheduler_status.startswith("Prepared and saved"), scheduler_status
    scheduler_plan = await page.locator("#schedulerPlanList").inner_text()
    assert "Describe how ATP provides energy for active transport" in scheduler_plan, scheduler_plan

    scheduled = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return db.getAllLearningSessions();
        }"""
    )
    assert all(item["activity"] != "topic" for record in scheduled for item in record["items"]), scheduled
    exam_session = next((record for record in scheduled if record["status"] == "ready"), None)
    assert exam_session is not None, scheduled
    assert len(exam_session["items"]) == 1, exam_session
    assert exam_session["items"][0]["activity"] == "exam-question", exam_session
    assert exam_session["items"][0]["targetId"] == question_id, exam_session
    exam_decision = exam_session["items"][0]["decisionInputs"]
    assert exam_decision["model"] == "exam-question-selection", exam_decision
    assert exam_decision["mode"] == "coverage", exam_decision
    assert exam_decision["questionVersion"] == 2, exam_decision
    assert exam_decision["scope"]["topicIds"] == [subject["topicId"]], exam_decision
    assert exam_decision["attemptHistoryReferences"][0]["id"] == history["attempts"][0]["id"], exam_decision
    assert exam_decision["attemptHistoryReferences"][0]["questionVersion"] == 1, exam_decision

    await page.locator('#schedulerPlanList [data-action="resume"][data-session-id="' + exam_session["id"] + '"]').click()
    await page.locator('#schedulerRunner [data-action="open-activity"]').click()
    await page.locator("#eqAttemptForm").wait_for(state="visible", timeout=15_000)
    await page.locator('#eqAttemptForm textarea[name="responseText"]').fill(
        "ATP hydrolysis releases energy which powers active transport against the concentration gradient."
    )
    await page.locator("#eqAwardedMarks").fill("3")
    await page.locator("#eqAvailableMarks").fill("3")
    assert await page.locator("#eqConfidence").input_value() == "", "Confidence must remain unknown until explicitly reported"
    await page.locator("#eqConfidence").select_option("1")
    await page.locator('#eqAttemptForm [data-attempt-part]').fill("2")
    await page.locator('#eqAttemptForm button[type="submit"]').click()
    await page.get_by_text("3 / 3 marks · 100%").wait_for(state="visible", timeout=15_000)

    exam_attempt = await page.evaluate(
        """async ({ questionId, sessionId }) => {
          const db = await import("/src/db.js");
          const rows = await db.getExamQuestionAttemptsForQuestion(questionId);
          return rows.find((row) => row.sessionId === sessionId) || null;
        }""",
        arg={"questionId": question_id, "sessionId": exam_session["id"]}
    )
    assert exam_attempt is not None, exam_attempt
    assert exam_attempt["outcome"]["awardedMarks"] == 3, exam_attempt
    assert exam_attempt["outcome"]["availableMarks"] == 3, exam_attempt
    assert exam_attempt["outcome"]["confidence"] == 1, exam_attempt

    await page.locator("#eqReturnScheduler").click()
    await page.locator("#schedulerRunnerPanel").wait_for(state="visible", timeout=15_000)
    await page.locator('#schedulerRunner [data-action="record-first-pass"]').wait_for(
        state="visible", timeout=15_000
    )
    await page.locator('#schedulerRunner [data-action="record-first-pass"]').click()
    await page.wait_for_function(
        """async (sessionId) => {
          const db = await import("/src/db.js");
          const record = await db.getLearningSession(sessionId);
          const item = record?.items?.[0];
          return record?.status === "completed" &&
            item?.firstPass?.outcome === "correct";
        }""",
        arg=exam_session["id"],
        timeout=15_000
    )
    exam_completed = await page.evaluate(
        """async (id) => {
          const db = await import("/src/db.js");
          return db.getLearningSession(id);
        }""",
        exam_session["id"]
    )
    assert exam_completed["items"][0]["firstPass"]["outcome"] == "correct", exam_completed

    # Scheduler should show source-native Topic evidence separately from
    # self-reported revision sessions after returning from the Exam Questions tool.
    planning_panel = page.locator("#schedulerPlanningControls")
    if not await planning_panel.evaluate("(node) => node.open"):
        await page.locator("#schedulerPlanningControls > summary").click()
    await page.locator("#schedulerRefresh").click()
    topic_row = page.locator(".scheduler-topic-row").filter(has_text="Cell membranes")
    await topic_row.wait_for(state="visible", timeout=15_000)
    topic_row_text = await topic_row.inner_text()
    assert "Practice evidence:" in topic_row_text and "exam attempt(s)" in topic_row_text, topic_row_text
    assert "self-reported revision session(s)" in topic_row_text, topic_row_text

    async with page.expect_download() as download_info:
        await page.locator("#schedulerExport").click()
    download = await download_info.value
    exported = json.loads(Path(await download.path()).read_text())
    assert exported["evidenceCounts"] == {"memoryAttempts": 0, "examAttempts": 1}, exported
    linked_exam = next(
        row for row in exported["sourceEvidence"]["examAttempts"]
        if row["sessionId"] == exam_session["id"]
    )
    assert linked_exam["outcome"]["awardedMarks"] == 3, linked_exam
    assert linked_exam["outcome"]["availableMarks"] == 3, linked_exam
    assert linked_exam["outcome"]["confidence"] == 1, linked_exam
    assert linked_exam["parts"][0]["awardedMarks"] == 2, linked_exam
    assert "responseText" not in linked_exam and "reviewNotes" not in linked_exam, linked_exam

    # Now execute one genuinely mixed Scheduler plan: one due Memory item and
    # one unseen exam question must be planned and completed through the same
    # finite-session controller, even if allocation places them in separate
    # prepared sessions.
    await open_tool(page, "exam")
    await page.locator("#eqCount").wait_for(state="visible", timeout=15_000)
    mixed_question = await page.evaluate(
        """async (originalQuestionId) => {
          const db = await import("/src/db.js");
          const original = (await db.getAllExamQuestions()).find(
            (record) => record.id === originalQuestionId
          );
          if (!original) throw new Error("Original exam question disappeared.");
          return db.saveExamQuestion({
            id: "mixed-scheduler-exam-question",
            prompt: "State how ATP hydrolysis supports active transport.",
            markScheme: "ATP hydrolysis releases energy for the transport protein.",
            totalMarks: 2,
            captureExposure: "unseen",
            context: { ...original.context, questionNumber: "5" },
            provenance: original.provenance
          });
        }""",
        arg=question_id
    )
    await open_scheduler(page, planning=True)
    await page.locator("#schedulerBuild").wait_for(state="visible", timeout=15_000)
    await page.locator("#schedulerSubject").select_option(subject["id"])
    await page.locator("#schedulerActivities").select_option("mixed")
    await page.locator("#schedulerExamMode").select_option("coverage")
    topic_checkbox = page.locator(
        '#schedulerTopicIds input[type="checkbox"][value="' + subject["topicId"] + '"]'
    )
    await topic_checkbox.wait_for(state="visible", timeout=15_000)
    await topic_checkbox.check()
    selected_scope_topics = await page.locator(
        '#schedulerTopicIds input[type="checkbox"]:checked'
    ).evaluate_all("(inputs) => inputs.map((input) => input.value)")
    assert selected_scope_topics == [subject["topicId"]], selected_scope_topics
    await page.locator("#schedulerPaperId").select_option("aqa-biology-2025-paper-1")
    await page.locator("#schedulerAvailable").fill("25")
    await page.locator("#schedulerTarget").fill("10")
    await page.locator("#schedulerBuild").click()
    await page.wait_for_function(
        "() => document.querySelector('#schedulerStatus')?.textContent.startsWith('Prepared and saved')",
        timeout=15_000
    )
    mixed_sessions = await page.evaluate(
        """async ({ cardId, questionId }) => {
          const db = await import("/src/db.js");
          const sessions = await db.getAllLearningSessions();
          // Only exercise sessions created for this mixed-plan fixture. Other
          // ready sessions may remain from earlier account-lifecycle scenarios.
          return sessions.filter((record) =>
            record.status === "ready" &&
            record.items.some((item) =>
              item.targetId === cardId || item.targetId === questionId
            )
          ).sort((left, right) => Number(left.createdAt) - Number(right.createdAt));
        }""",
        arg={"cardId": "mixed-preview-biology-card", "questionId": mixed_question["id"]}
    )
    assert mixed_sessions, mixed_sessions
    mixed_activities = {
        item["activity"]
        for session in mixed_sessions
        for item in session["items"]
    }
    assert mixed_activities == {"memory", "exam-question"}, mixed_sessions
    assert len(mixed_sessions) == 2, mixed_sessions
    assert any(
        item["targetId"] == "mixed-preview-biology-card"
        for session in mixed_sessions for item in session["items"]
    ), mixed_sessions
    assert any(
        item["targetId"] == mixed_question["id"]
        for session in mixed_sessions for item in session["items"]
    ), mixed_sessions

    for planned_session in mixed_sessions:
        session_id = planned_session["id"]
        resume_selector = (
            '#schedulerPlanList [data-action="resume"][data-session-id="'
            + session_id + '"]'
        )
        await page.locator(resume_selector).click()
        await page.locator("#schedulerRunnerPanel").wait_for(state="visible", timeout=15_000)
        # The panel can remain visible from the previous session while the
        # asynchronous selection/save/reload sequence is still rendering the
        # newly selected session. Match the session ID, not just the panel shell.
        await page.locator(
            '#schedulerRunner .scheduler-session-head[data-session-id="' + session_id + '"]'
        ).wait_for(state="visible", timeout=15_000)
        await page.locator('#schedulerRunner [data-action="open-activity"]').wait_for(
            state="visible", timeout=15_000
        )

        while True:
            current = await page.evaluate(
                """async (id) => {
                  const db = await import("/src/db.js");
                  const session = await db.getLearningSession(id);
                  return {
                    status: session?.status,
                    firstPassCount: (session?.items || []).filter((item) => item.firstPass).length,
                    item: session?.items.find((item) => !item.firstPass) || null
                  };
                }""",
                arg=session_id
            )
            if current["status"] != "active" or current["item"] is None:
                break

            item = current["item"]
            await page.locator('#schedulerRunner [data-action="open-activity"]').click()
            if item["activity"] == "memory":
                await page.locator("#flashcard").wait_for(state="visible", timeout=15_000)
                await page.locator("#flashcard").click()
                await page.locator("#gradeEasyBtn").wait_for(state="visible", timeout=10_000)
                await page.locator("#gradeEasyBtn").click()
                await page.locator("#returnToSchedulerBtn").click()
            else:
                await page.locator("#eqAttemptForm").wait_for(state="visible", timeout=15_000)
                await page.locator('#eqAttemptForm textarea[name="responseText"]').fill(
                    "ATP hydrolysis releases energy used by the transport protein."
                )
                await page.locator("#eqAwardedMarks").fill("2")
                await page.locator("#eqAvailableMarks").fill("2")
                await page.locator("#eqConfidence").select_option("0.75")
                await page.locator('#eqAttemptForm button[type="submit"]').click()
                await page.get_by_text("2 / 2 marks · 100%").wait_for(
                    state="visible", timeout=15_000
                )
                await page.locator("#eqReturnScheduler").click()

            await page.locator(
                '#schedulerRunner [data-action="record-first-pass"]'
            ).wait_for(state="visible", timeout=15_000)
            await page.locator(
                '#schedulerRunner [data-action="record-first-pass"]'
            ).click()
            await page.wait_for_function(
                """async ({ id, previousCount }) => {
                  const db = await import("/src/db.js");
                  const session = await db.getLearningSession(id);
                  const count = (session?.items || []).filter((item) => item.firstPass).length;
                  return count > previousCount || session?.status === "completed";
                }""",
                arg={"id": session_id, "previousCount": current["firstPassCount"]},
                timeout=15_000
            )

        completed_session = await page.evaluate(
            """async (id) => {
              const db = await import("/src/db.js");
              return db.getLearningSession(id);
            }""",
            arg=session_id
        )
        assert completed_session["status"] == "completed", completed_session
        assert all(
            item["firstPass"]["outcome"] == "correct"
            for item in completed_session["items"]
        ), completed_session

    mixed_evidence = await page.evaluate(
        """async (sessionIds) => {
          const db = await import("/src/db.js");
          const memory = await db.getAllLearningEvidence();
          const exam = await db.getAllExamQuestionAttempts();
          return {
            memory: memory.filter((row) =>
              sessionIds.includes(row.sessionId) &&
              row.target?.id === "mixed-preview-biology-card"
            ),
            exam: exam.filter((row) =>
              sessionIds.includes(row.sessionId) &&
              row.target?.id === "mixed-scheduler-exam-question"
            )
          };
        }""",
        arg=[session["id"] for session in mixed_sessions]
    )
    assert len(mixed_evidence["memory"]) == 1, mixed_evidence
    assert len(mixed_evidence["exam"]) == 1, mixed_evidence
    assert not browser_errors, browser_errors
    print("PASS: exam attempts retain marks and confidence and complete Scheduler sessions end-to-end")
    print("PASS: audit export includes marks, parts and confidence but omits written responses")
    print("PASS: question capture, mixed exam/Memory preview and Memory-only preview")

    await context.close()


async def test_scheduler_persists_and_resumes_a_micro_session(browser, base_url):
    account_id = "browser-e2e-scheduler"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "scheduler@example.test",
            "name": "Scheduler Test",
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

    subject = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const biology = await db.addSubject({ name: "Biology", level: "A-level" });
          await db.addCard({
            id: "scheduler-biology-card",
            front: "What is active transport?",
            back: "Movement against a concentration gradient using energy.",
            deck: biology.key,
            priority: 1,
            meta: {
              nextReview: 0,
              U: 0.2,
              S: 0.7,
              D: 2,
              reviewCount: 1,
              recentGrades: ["easy"]
            }
          });
          const analysis = await db.addNode({
            id: "scheduler-biology-analysis",
            type: "analysis",
            title: "Explain active transport",
            analysis: "Explain how ATP hydrolysis powers a membrane transport protein.",
            subject: biology.key,
            subjectId: biology.id,
            priority: 5,
            meta: {
              nextReview: 0,
              U: 0.95,
              S: 0.5,
              D: 2,
              reviewCount: 1,
              recentGrades: ["didnt_know"]
            }
          });
          // This item is deliberately not due and must not leak into the
          // one-item activity opened from the Scheduler.
          await db.addNode({
            id: "scheduler-biology-unplanned-analysis",
            type: "analysis",
            title: "Unscheduled future analysis",
            analysis: "This is outside the prepared Scheduler item.",
            subject: biology.key,
            subjectId: biology.id,
            priority: 1,
            meta: {
              nextReview: Date.now() + 365 * 86400000,
              U: 0.1,
              S: 8,
              D: 2,
              reviewCount: 8,
              recentGrades: ["easy"]
            }
          });
          const { createMemoryAttemptEvidence } = await import("/src/learningEvidence.js");
          for (const [index, responseTimeMs, answerReviewDwellMs, grade] of [
            [1, 5000, 2000, "easy"],
            [2, 7000, 1000, "easy"],
            [3, 8000, 500, "didnt_know"],
            [4, 6000, 1000, "easy"]
          ]) {
            const evidence = createMemoryAttemptEvidence({
              attemptId: "scheduler-analysis-history-" + index,
              occurredAt: Date.now() - (5 - index) * 86400000,
              sessionId: "scheduler-historical-session-" + index,
              targetKind: "analysis",
              targetId: analysis.id,
              grade,
              observedResponseTimeMs: responseTimeMs,
              responseTimeMsUsedForSrs: responseTimeMs,
              answerReviewDwellMs,
              memoryBefore: analysis.meta,
              memoryAfter: analysis.meta,
              profileBefore: {},
              profileAfter: {},
              context: { subjectId: biology.id }
            });
            await db.persistMemoryAttempt({
              targetKind: "analysis",
              targetRecord: analysis,
              evidence,
              learnerProfile: {}
            });
          }
          const profile = await db.getLearnerProfile();
          const savedProfile = await db.saveLearnerProfile({
            ...(profile?.profile || {}),
            schedulerAvailability: {
              timeZone: "UTC",
              weeklyWindows: Array.from({ length: 7 }, (_, weekday) => ({
                id: "browser-e2e-window-" + weekday,
                weekday,
                startTime: "00:00",
                endTime: "23:59"
              })),
              fixedEvents: []
            }
          });
          return {
            id: biology.id,
            key: biology.key,
            analysisId: analysis.id,
            availabilityWindows: savedProfile.profile?.schedulerAvailability?.weeklyWindows?.length || 0
          };
        }"""
    )
    assert subject["availabilityWindows"] == 7, subject
    # Reinitialise the Scheduler from the persisted learner profile.
    await page.reload()
    await assert_ready(page, account_id)

    await open_scheduler(page, planning=True)
    await page.locator("#schedulerBuild").wait_for(state="visible", timeout=15_000)
    await page.locator("#schedulerSubject").select_option(subject["id"])
    await page.locator("#schedulerActivities").select_option("memory-only")
    await page.locator("#schedulerAvailable").fill("25")
    await page.locator("#schedulerTarget").fill("10")
    await page.locator("#schedulerBuild").click()
    await page.wait_for_function(
        "() => document.querySelector('#schedulerStatus')?.textContent.startsWith('Prepared and saved')",
        timeout=15_000
    )
    plan_text = await page.locator("#schedulerPlanList").inner_text()
    assert "Due Memory review" in plan_text, plan_text
    assert "Shared priority" in plan_text or "Cross-activity rank" in plan_text, plan_text
    plan_summary = await page.locator("#schedulerPlanSummary").inner_text()
    assert "capacity anchored to 4 observed days" in plan_summary, plan_summary
    assert "Discretionary" in plan_text or "Essential" in plan_text, plan_text

    saved_before = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return db.getAllLearningSessions();
        }"""
    )
    assert len(saved_before) == 1, saved_before
    assert saved_before[0]["status"] == "ready", saved_before
    planning = saved_before[0]["context"]["planning"]
    assert planning["capacityHistoryDays"] == 4, planning
    assert planning["capacityBasis"] == "reported-availability-with-observed-capacity", planning
    assert planning["observedCapacityMedianMs"] == 6500, planning
    capacity_samples = planning["historicalDailySamples"]
    assert len(capacity_samples) == 4, capacity_samples
    assert all(sample["evidenceCount"] == 1 for sample in capacity_samples), capacity_samples
    assert sorted(sample["productiveStudyMs"] for sample in capacity_samples) == [5000, 6000, 7000, 8000], capacity_samples
    assert sum(sample["memoryAnsweringMs"] for sample in capacity_samples) == 26000, capacity_samples
    assert sum(sample["memoryReviewMs"] for sample in capacity_samples) == 4500, capacity_samples
    assert sum(sample["productiveStudyMs"] for sample in capacity_samples) == 26000, capacity_samples
    assert sum(sample["elapsedLearningActivityMs"] for sample in capacity_samples) == 30500, capacity_samples
    saved_item_ids = {item["targetId"] for item in saved_before[0]["items"]}
    assert saved_item_ids == {"scheduler-biology-card", "scheduler-biology-analysis"}, saved_before
    assert planning["policyVersions"]["memoryPriority"] == 1, planning
    assert planning["policyVersions"]["microSessionAllocation"] == 1, planning
    assert planning["policyVersions"]["essentialWorkClassifier"] == 2, planning
    assert planning["essentialWorkPolicy"]["policyVersion"] == 2, planning
    assert planning["essentialWorkPolicy"]["counts"]["total"] == 2, planning
    analysis_item = next(item for item in saved_before[0]["items"] if item["targetId"] == "scheduler-biology-analysis")
    assert analysis_item["decisionInputs"]["model"] == "memory-priority", analysis_item
    assert analysis_item["decisionInputs"]["score"] == analysis_item["nativePriorityScore"], analysis_item
    assert analysis_item["decisionInputs"]["essentialWorkClassification"]["classification"] == "essential", analysis_item
    assert analysis_item["decisionInputs"]["essentialWorkClassification"]["source"] == "high-importance-due-memory-review", analysis_item
    assert analysis_item["priorityReasons"], analysis_item

    await page.locator('#schedulerPlanList [data-action="resume"]').first.click()
    await page.wait_for_function(
        "() => document.querySelector('#schedulerRunnerPanel')?.hidden === false",
        timeout=10_000
    )
    active = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const sessions = await db.getAllLearningSessions();
          return sessions[0];
        }"""
    )
    assert active["status"] == "active", active
    assert active["phase"] == "first-pass", active

    # Pause/resume must persist the lifecycle transition without losing the
    # current item or its first-pass phase.
    await page.locator('#schedulerRunner [data-action="pause"]').click()
    await page.wait_for_function(
        """async (id) => {
          const db = await import("/src/db.js");
          const record = await db.getLearningSession(id);
          return record?.status === "paused" && record?.phase === "first-pass";
        }""",
        arg=active["id"],
        timeout=10_000
    )
    paused = await page.evaluate(
        """async (id) => {
          const db = await import("/src/db.js");
          return db.getLearningSession(id);
        }""",
        active["id"]
    )
    assert paused["currentItemId"] == active["currentItemId"], paused
    # The plan panel is hidden while the paused runner is being resumed, so
    # the saved-session list is the single visible source for this action.
    await page.locator('#schedulerSavedSessions [data-action="resume"]').first.click()
    await page.wait_for_function(
        """async (id) => {
          const db = await import("/src/db.js");
          const record = await db.getLearningSession(id);
          return record?.status === "active" && record?.phase === "first-pass";
        }""",
        arg=active["id"],
        timeout=10_000
    )

    # A page reload must restore the in-flight session from account-owned storage.
    await page.reload()
    await assert_ready(page, account_id)
    await open_tool(page, "scheduler")
    await page.locator("#schedulerRunnerPanel").wait_for(state="visible", timeout=15_000)
    runner_text = await page.locator("#schedulerRunner").inner_text()
    assert "first-pass" in runner_text, runner_text
    assert "Explain active transport" in runner_text, runner_text

    # Complete the exact scheduled Memory analysis and verify its source
    # evidence is correlated back to the Scheduler session.
    await page.locator('#schedulerRunner [data-action="open-activity"]').click()
    await page.locator("#flashcard").wait_for(state="visible", timeout=15_000)
    await page.locator("#flashcard").click()
    await page.locator("#gradeEasyBtn").wait_for(state="visible", timeout=10_000)
    await page.locator("#gradeEasyBtn").click()
    # A Scheduler-launched activity is a single bounded item, not the entire
    # subject queue. The unrelated future analysis must not appear next.
    await page.wait_for_timeout(400)
    activity_text = await page.locator("#flashcard").inner_text()
    assert "Unscheduled future analysis" not in activity_text, activity_text
    await page.wait_for_function(
        """async ({ targetId, sessionId }) => {
          const db = await import("/src/db.js");
          const rows = await db.getAllLearningEvidence();
          return rows.some((row) =>
            row.target?.id === targetId && row.sessionId === sessionId
          );
        }""",
        arg={"targetId": subject["analysisId"], "sessionId": active["id"]},
        timeout=15_000
    )

    await page.locator("#returnToSchedulerBtn").click()
    await page.locator("#schedulerRunnerPanel").wait_for(state="visible", timeout=15_000)
    await page.locator('#schedulerRunner [data-action="record-first-pass"]').wait_for(
        state="visible", timeout=15_000
    )
    await page.locator('#schedulerRunner [data-action="record-first-pass"]').click()
    await page.wait_for_function(
        """async ({ sessionId, targetId }) => {
          const db = await import("/src/db.js");
          const record = await db.getLearningSession(sessionId);
          const item = record?.items?.find((entry) => entry.targetId === targetId);
          return item?.firstPass?.outcome === "correct" &&
            record?.status === "active" &&
            record?.items?.some((entry) => entry.id !== item.id && entry.firstPass === null);
        }""",
        arg={"targetId": subject["analysisId"], "sessionId": active["id"]},
        timeout=15_000
    )
    completed = await page.evaluate(
        """async (id) => {
          const db = await import("/src/db.js");
          return db.getLearningSession(id);
        }""",
        active["id"]
    )
    assert completed["items"][0]["firstPass"]["outcome"] == "correct", completed
    assert completed["status"] == "active", completed
    assert any(item["firstPass"] is None for item in completed["items"]), completed


    # A real first-pass outcome changes the persisted LearningSession while
    # Scheduler is open. It must make the current immutable plan stale and
    # explain the source change before the learner chooses whether to rebuild.
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=10_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A learning session changed or produced a new outcome."
    )

    retention_event = next(
        event for event in completed["events"]
        if event["type"] == "first-pass-outcome-recorded" and
        event.get("itemId") == "memory:scheduler-biology-analysis"
    )
    forecast = retention_event["retentionPrediction"]
    assert forecast["available"] is True, forecast
    assert forecast["modelVersion"] == "memory-exponential-survival-v1", forecast
    assert forecast["target"] == {"kind": "analysis", "id": "scheduler-biology-analysis"}, forecast
    assert forecast["scheduledFor"] > forecast["predictedAt"], forecast
    assert forecast["intervalMultiplier"] == 1, forecast
    assert retention_event.get("retentionEvaluation") is None, retention_event

    # Finish the second planned activity as well. This proves the controller
    # advances item-by-item and closes a finite session only after full coverage.
    await page.locator('#schedulerRunner [data-action="open-activity"]').click()
    await page.locator("#flashcard").wait_for(state="visible", timeout=15_000)
    await page.locator("#flashcard").click()
    await page.locator("#gradeEasyBtn").wait_for(state="visible", timeout=10_000)
    await page.locator("#gradeEasyBtn").click()
    await page.wait_for_function(
        """async ({ targetId, sessionId }) => {
          const db = await import("/src/db.js");
          const rows = await db.getAllLearningEvidence();
          return rows.some((row) =>
            row.target?.id === targetId && row.sessionId === sessionId
          );
        }""",
        arg={"targetId": "scheduler-biology-card", "sessionId": active["id"]},
        timeout=15_000
    )

    await open_tool(page, "scheduler")
    await page.locator('#schedulerRunner [data-action="record-first-pass"]').wait_for(
        state="visible", timeout=15_000
    )
    await page.locator('#schedulerRunner [data-action="record-first-pass"]').click()
    await page.wait_for_function(
        """async (sessionId) => {
          const db = await import("/src/db.js");
          const record = await db.getLearningSession(sessionId);
          return record?.status === "completed" &&
            record.items.length === 2 &&
            record.items.every((item) => item.firstPass?.outcome === "correct");
        }""",
        arg=active["id"],
        timeout=15_000
    )
    completed = await page.evaluate(
        """async (id) => {
          const db = await import("/src/db.js");
          return db.getLearningSession(id);
        }""",
        active["id"]
    )
    assert completed["status"] == "completed", completed
    assert all(item["firstPass"]["outcome"] == "correct" for item in completed["items"]), completed

    async with page.expect_download() as download_info:
        await page.locator("#schedulerExport").click()
    download = await download_info.value
    export_path = await download.path()
    exported = json.loads(Path(export_path).read_text())
    assert exported["exportType"] == "neuronet-scheduler-decision-history", exported
    assert exported["sessionCount"] == 1, exported
    exported_session = exported["sessions"][0]
    assert exported_session["id"] == active["id"], exported_session
    assert exported_session["items"][0]["decisionInputs"]["model"] == "memory-priority", exported_session
    assert exported_session["events"], exported_session
    assert exported["evidenceCounts"] == {"memoryAttempts": 2, "examAttempts": 0}, exported
    source_memory = exported["sourceEvidence"]["memoryAttempts"]
    assert {row["target"]["id"] for row in source_memory} == {
        "scheduler-biology-analysis", "scheduler-biology-card"
    }, source_memory
    assert all(row["outcome"]["grade"] == "easy" for row in source_memory), source_memory
    assert all("memoryBefore" in row and "memoryAfter" in row for row in source_memory), source_memory
    assert all("responseText" not in row and "reviewNotes" not in row for row in source_memory), source_memory
    assert exported["sourceEvidence"]["examAttempts"] == [], exported
    assert not browser_errors, browser_errors
    print("PASS: Scheduler decision history exports planning, factors and session events")
    print("PASS: Scheduler completes a mixed Memory micro-session after both activities are recorded")

    await context.close()


async def test_scheduler_requeues_and_retires_future_obligations(browser, base_url):
    account_id = "browser-e2e-future-obligations"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "future-obligations@example.test",
            "name": "Future Obligations Test",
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

    subject = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const biology = await db.addSubject({ name: "Biology", level: "A-level" });
          await db.addCard({
            id: "future-obligation-card",
            front: "Explain facilitated diffusion.",
            back: "Passive movement down a concentration gradient through a membrane protein.",
            deck: biology.key,
            priority: 2,
            meta: {
              nextReview: 0, U: 0.5, S: 0.5, D: 2,
              reviewCount: 1, recentGrades: ["kinda"]
            }
          });
          return { id: biology.id, key: biology.key };
        }"""
    )

    await open_scheduler(page, planning=True)
    await page.locator("#schedulerBuild").wait_for(state="visible", timeout=15_000)
    await page.locator("#schedulerSubject").select_option(subject["id"])
    await page.locator("#schedulerActivities").select_option("memory-only")
    await page.locator("#schedulerAvailable").fill("20")
    await page.locator("#schedulerTarget").fill("10")
    # Prepare a normal session, start it, and use the learner-facing Stop
    # action. The stopped work must become a durable future obligation.
    await page.locator("#schedulerBuild").click()
    await page.wait_for_function(
        "() => document.querySelector('#schedulerStatus')?.textContent.includes('Prepared and saved')",
        timeout=15_000
    )
    initial_plan = await page.locator("#schedulerPlanList").inner_text()
    assert "Explain facilitated diffusion." in initial_plan, initial_plan
    initial_sessions = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return db.getAllLearningSessions();
        }"""
    )
    prior = next(record for record in initial_sessions if record["status"] == "ready")
    await page.locator('#schedulerPlanList [data-action="resume"]').first.click()
    await page.locator("#schedulerRunnerPanel").wait_for(state="visible", timeout=15_000)
    await page.locator('#schedulerRunner [data-action="stop"]').click()
    await page.wait_for_function(
        """async (id) => {
          const db = await import("/src/db.js");
          const record = await db.getLearningSession(id);
          return record?.status === "stopped" &&
            record.futureObligations?.some((entry) => entry.reason === "first-pass-not-completed");
        }""",
        arg=prior["id"],
        timeout=10_000
    )
    stopped = await page.evaluate(
        """async (id) => {
          const db = await import("/src/db.js");
          return db.getLearningSession(id);
        }""",
        prior["id"]
    )
    assert stopped["futureObligations"][0]["itemId"] == "memory:future-obligation-card", stopped
    obligation_at = stopped["futureObligations"][0]["createdAt"]

    # Stopping the in-progress session changes the current plan's durable work
    # state. The learner must be offered an explicit new immutable revision.
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=10_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "A learning session changed or produced a new outcome."
    )

    # A later plan should reintroduce the stopped work, with source provenance.
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        "() => document.querySelector('#schedulerStatus')?.textContent.includes('Prepared and saved')",
        timeout=15_000
    )
    first_plan = await page.locator("#schedulerPlanList").inner_text()
    assert "Explain facilitated diffusion." in first_plan, first_plan
    assert "Future obligation" in first_plan, first_plan
    assert "Future-obligation priority" in first_plan, first_plan
    planned_sessions = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return db.getAllLearningSessions();
        }"""
    )
    queued = next(record for record in planned_sessions if record["status"] == "ready")
    queued_item = queued["items"][0]
    assert queued_item["futureObligation"] is True, queued_item
    assert queued_item["futureObligationSources"] == [prior["id"]], queued_item
    assert queued_item["decisionInputs"]["model"] == "future-obligation-requeue", queued_item
    assert queued_item["decisionInputs"]["originalReason"] == "first-pass-not-completed", queued_item

    await page.evaluate(
        """async ({ targetId, sessionId, obligationAt, subjectId }) => {
          const db = await import("/src/db.js");
          const card = await db.getCard(targetId);
          const { createMemoryAttemptEvidence } = await import("/src/learningEvidence.js");
          const evidence = createMemoryAttemptEvidence({
            attemptId: "future-obligation-success",
            occurredAt: Math.max(Date.now(), obligationAt + 1),
            sessionId,
            targetKind: "card",
            targetId,
            grade: "easy",
            observedResponseTimeMs: 5000,
            responseTimeMsUsedForSrs: 5000,
            answerReviewDwellMs: 1000,
            memoryBefore: card.meta,
            memoryAfter: card.meta,
            profileBefore: {},
            profileAfter: {},
            context: { subjectId }
          });
          await db.persistMemoryAttempt({
            targetKind: "card",
            targetRecord: card,
            evidence,
            learnerProfile: {}
          });
        }""",
        {
            "targetId": "future-obligation-card",
            "sessionId": "later-success-session",
            "obligationAt": obligation_at,
            "subjectId": subject["id"]
        }
    )

    # New Memory evidence changes the candidate/obligation state. Require a
    # second explicit replan and verify the obligation is retired by evidence.
    await expect(page.locator("#schedulerReplanNotice")).to_be_visible(timeout=10_000)
    await expect(page.locator("#schedulerReplanReasons")).to_contain_text(
        "New Memory learning evidence was recorded."
    )
    await page.locator("#schedulerReplanBuild").click()
    await page.wait_for_function(
        """() => {
          const status = document.querySelector('#schedulerStatus')?.textContent || '';
          return status.includes('Prepared') || status.includes('No timed sessions');
        }""",
        timeout=15_000
    )
    second_plan = await page.locator("#schedulerPlanList").inner_text()
    assert "Future obligation" not in second_plan, second_plan
    assert not browser_errors, browser_errors
    print("PASS: unresolved future obligations re-enter later plans and retire after successful evidence")

    await context.close()


async def test_cross_tab_account_switch(browser, base_url):
    account_a = "browser-e2e-tab-a"
    account_b = "browser-e2e-tab-b"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_a,
            "email": "account-a@example.test",
            "name": "Account A",
            "picture": ""
        },
        TOKEN_B: {
            "id": account_b,
            "email": "account-b@example.test",
            "name": "Account B",
            "picture": ""
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    await seed_account(
        page, base_url, account_a, TOKEN_A,
        records=[{
            "id": "account-a-record",
            "type": "definition",
            "text": "Account A must remain separate",
            "subject": "Biology"
        }]
    )
    await page.goto(base_url + "/")
    await assert_ready(page, account_a)

    controller = await context.new_page()
    await controller.goto(base_url + "/__browser_test_controller__")
    await controller.evaluate(
        "(token) => localStorage.setItem('neuronet.auth-token.v1', token)",
        TOKEN_B
    )

    await page.wait_for_function(
        """(id) => window.currentUser?.id === id &&
          document.getElementById("nnDialogRoot")?.style.display === "flex" """,
        arg=account_b,
        timeout=45_000
    )
    message = await page.locator("#nnDialogMsg").inner_text()
    assert "account-b@example.test" in message, message
    assert await page.evaluate("window.neuronetAccountReady") is False

    await page.locator("#nnDialogActions button").last.click()
    await assert_ready(page, account_b)
    selected_db = await page.evaluate(
        "(key) => localStorage.getItem(key)",
        ACTIVE_DB_KEY
    )
    assert selected_db == "neuronet-account-" + account_b, selected_db

    original_rows = await page.evaluate(
        """async (name) => {
          const db = await new Promise((resolve, reject) => {
            const request = indexedDB.open(name);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          const rows = await new Promise((resolve, reject) => {
            const request = db.transaction("nodes", "readonly")
              .objectStore("nodes").getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          db.close();
          return rows;
        }""",
        "neuronet-account-" + account_a
    )
    assert any(row.get("id") == "account-a-record" for row in original_rows)
    print("PASS: a token change in another tab reloads into the new account without mixing data")

    await context.close()


async def test_guest_signout_during_activation(browser, base_url):
    account_id = "browser-e2e-guest-activation"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "guest@example.test",
            "name": "Guest Test",
            "picture": ""
        }
    }, hold_device_registration=True)
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    await seed_account(
        page, base_url, account_id, TOKEN_A,
        mode="guest",
        records=[{
            "id": "guest-data-to-preserve",
            "type": "definition",
            "text": "Preserve this during incomplete activation",
            "subject": "Chemistry"
        }]
    )
    await page.goto(base_url + "/")
    await asyncio.wait_for(backend.registration_started.wait(), timeout=30)
    assert await page.evaluate("window.neuronetAccountReady") is False

    await page.locator("#sidebarProfile").click()
    await page.locator("#logoutBtn").click()
    await page.wait_for_function(
        """() => localStorage.getItem("neuronet.auth-token.v1") === null &&
          window.currentUser === null""",
        timeout=15_000
    )

    backend.release_registration.set()
    await page.wait_for_timeout(250)
    rows = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return db.getAllNodes();
        }"""
    )
    assert any(row.get("id") == "guest-data-to-preserve" for row in rows), rows
    assert await page.evaluate("window.neuronetAccountReady") is False
    print("PASS: signing out during guest activation preserves the local workspace")

    await context.close()


async def test_interrupted_restore_resumes(browser, base_url):
    account_id = "browser-e2e-restore"
    cloud_record = {
        "collection": "nodes",
        "recordId": "cloud-record",
        "payload": {
            "id": "cloud-record",
            "type": "definition",
            "text": "Restored from the cloud snapshot",
            "subject": "Biology"
        },
        "version": 1,
        "revision": 3,
        "updatedAt": 1
    }
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "restore@example.test",
            "name": "Restore Test",
            "picture": ""
        }
    }, fail_snapshot_pages=1, snapshot_records=[cloud_record])
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    browser_errors = []
    page.on("pageerror", lambda error: browser_errors.append(str(error)))
    page.on("console", lambda message: browser_errors.append(message.text)
            if message.type == "error" else None)
    await seed_account(
        page, base_url, account_id, TOKEN_A,
        records=[{
            "id": "local-before-restore",
            "type": "definition",
            "text": "This pre-restore record should be replaced",
            "subject": "Biology"
        }],
        pending_restore=True
    )
    await page.goto(base_url + "/")

    await page.wait_for_function(
        """() => document.getElementById("loadingMessage")?.textContent
          .includes("Cloud restore could not finish")""",
        timeout=45_000
    )
    assert await page.evaluate("window.neuronetAccountReady") is False
    marker = await page.evaluate(
        "(key) => localStorage.getItem(key)",
        PENDING_RESTORE_KEY
    )
    assert marker == account_id, marker
    assert backend.snapshot_pages == 1

    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          await db.addNode({
            id: "local-edit-after-failed-restore",
            type: "definition",
            text: "A later local edit must survive the retry",
            subject: "Chemistry"
          });
        }"""
    )

    await page.reload()
    try:
        await assert_ready(page, account_id)
    except Exception:
        state = await page.evaluate(
            """async (id) => {
              const db = await import("/src/db.js");
              const tokenKey = "neuronet.auth-token.v1";
              const pendingKey = "neuronet.pending-cloud-restore.v1";
              return {
                accountReady: window.neuronetAccountReady,
                currentUserId: window.currentUser?.id || null,
                tokenPresent: !!localStorage.getItem(tokenKey),
                pendingRestore: localStorage.getItem(pendingKey),
                activeDatabase: localStorage.getItem("neuronet.active-db-name.v1"),
                overlayDisplay: document.getElementById("loadingOverlay")?.style.display,
                loadingMessage: document.getElementById("loadingMessage")?.textContent,
                activeAccount: await db.getSyncState("activeAccount"),
                activeSnapshot: await db.getSyncState("activeSnapshot"),
                restoreQueueToken: await db.getSyncState("cloudRestoreQueueToken:" + id),
                nodes: await db.getAllNodes()
              };
            }""",
            account_id
        )
        print("RESTORE RETRY DEBUG: " + json.dumps(state, default=str), flush=True)
        print("RESTORE REQUEST PATHS: " + json.dumps(backend.request_paths), flush=True)
        print("RESTORE SNAPSHOT COUNTS: " + json.dumps({
            "starts": backend.snapshot_starts,
            "pages": backend.snapshot_pages,
            "finishes": backend.snapshot_finishes
        }), flush=True)
        print("RESTORE BROWSER ERRORS: " + json.dumps(browser_errors), flush=True)
        raise

    marker = await page.evaluate(
        "(key) => localStorage.getItem(key)",
        PENDING_RESTORE_KEY
    )
    assert marker is None, marker

    rows = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return db.getAllNodes();
        }"""
    )
    row_ids = {row.get("id") for row in rows}
    assert "cloud-record" in row_ids, row_ids
    assert "local-edit-after-failed-restore" in row_ids, row_ids
    assert "local-before-restore" not in row_ids, row_ids
    assert backend.snapshot_starts == 2, backend.snapshot_starts
    assert backend.snapshot_pages == 2, backend.snapshot_pages
    print("PASS: an interrupted restore resumes after reload and preserves edits made after the first attempt")

    await context.close()


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_account_activation(browser, base_url)
                await test_exam_question_capture_and_attempt_history(browser, base_url)
                await test_scheduler_persists_and_resumes_a_micro_session(browser, base_url)
                await test_scheduler_requeues_and_retires_future_obligations(browser, base_url)
                await test_cross_tab_account_switch(browser, base_url)
                await test_guest_signout_during_activation(browser, base_url)
                await test_interrupted_restore_resumes(browser, base_url)
            finally:
                await browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    asyncio.run(main())
