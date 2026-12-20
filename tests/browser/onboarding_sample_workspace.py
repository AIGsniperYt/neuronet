from __future__ import annotations

import asyncio

from playwright.async_api import async_playwright

from account_lifecycle import (
    TOKEN_A,
    BackendMock,
    assert_ready,
    configure_context,
    seed_account,
    start_static_server,
    open_tool,
)

DEMO_DB = "neuronet-onboarding-demo-v1"
ACCOUNT_ID = "onboarding-browser-personal"
REAL_RECORD_ID = "onboarding-real-workspace-record"
SAMPLE_RECORD_ID = "onboarding-sample-only-record"


async def read_store(page, database_name: str, store_name: str):
    return await page.evaluate(
        """async ({ databaseName, storeName }) => {
          const database = await new Promise((resolve, reject) => {
            const request = indexedDB.open(databaseName);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          try {
            if (!database.objectStoreNames.contains(storeName)) {
              return null;
            }
            const values = await new Promise((resolve, reject) => {
              const request = database.transaction(storeName, "readonly")
                .objectStore(storeName).getAll();
              request.onsuccess = () => resolve(request.result || []);
              request.onerror = () => reject(request.error);
            });
            return values;
          } finally {
            database.close();
          }
        }""",
        {"databaseName": database_name, "storeName": store_name},
    )


async def current_workspace(page):
    return await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          for (let attempt = 0; attempt < 20; attempt += 1) {
            try {
              return {
                name: db.getCurrentDBName(),
                accountReady: window.neuronetAccountReady,
                nodes: await db.getAllNodes(),
                cards: await db.getAllCards(),
                subjects: await db.getAllSubjects(),
                topics: await db.getAllTopics(),
                topicRevisionEvents: await db.getAllTopicRevisionEvents(),
                sessions: await db.getAllLearningSessions(),
                profile: await db.getLearnerProfile(),
                tasks: await db.getAllTasks()
              };
            } catch (error) {
              const isVersionTransition = error?.name === "InvalidStateError"
                && /version change transaction is running/i.test(String(error.message || ""));
              if (!isVersionTransition || attempt === 19) throw error;
              await new Promise(resolve => setTimeout(resolve, 25));
            }
          }
          throw new Error("Workspace database did not become readable after switching.");
        }"""
    )


async def test_fresh_guest_and_existing_local_profiles(browser, base_url: str):
    # A genuinely fresh guest should be offered optional setup.
    guest_context = await browser.new_context()
    guest_backend = BackendMock({})
    await configure_context(guest_context, guest_backend)
    guest_page = await guest_context.new_page()
    await guest_page.goto(base_url + "/")
    await guest_page.wait_for_selector("#browseToolsBtn", timeout=45_000)
    await guest_page.wait_for_selector(".nn-onboard:not([hidden])", timeout=45_000)
    await guest_page.locator(".nn-onboard [data-skip]").click()
    await guest_page.wait_for_function(
        "() => document.querySelector('.nn-onboard')?.hidden === true"
    )
    await guest_page.wait_for_selector(".nn-interface-tour-panel", timeout=15_000)
    await guest_page.locator(".nn-interface-tour-panel [data-tour-next]").click()
    await guest_page.wait_for_function("() => document.querySelector('.nn-interface-tour-meta')?.textContent.includes('2 OF')")
    await guest_page.locator(".nn-interface-tour-panel [data-tour-back]").click()
    await guest_page.wait_for_function("() => document.querySelector('.nn-interface-tour-meta')?.textContent.includes('1 OF')")
    for expected_step in range(2, 6):
        await guest_page.locator(".nn-interface-tour-panel [data-tour-next]").click()
        await guest_page.wait_for_function(
            "(step) => document.querySelector('.nn-interface-tour-meta')?.textContent.includes(step + ' OF')",
            arg=str(expected_step),
        )
    await guest_page.locator(".nn-interface-tour-panel [data-tour-next]").click()
    await guest_page.wait_for_function("() => document.querySelector('.nn-interface-tour')?.hidden === true")
    tour_state = await guest_page.evaluate(
        """() => JSON.parse(localStorage.getItem("neuronet:interface-tour:v1:neuronet") || "null")"""
    )
    assert tour_state["status"] == "completed", tour_state
    assert await guest_page.evaluate("() => document.activeElement?.id === 'browseToolsBtn'")

    guest_pins = await guest_page.evaluate(
        """async () => (await (await import("/src/db.js")).getPinnedTools()).length"""
    )
    assert guest_pins == 0, guest_pins

    # Demo deletion is workspace-scoped; the Timer's focus history is
    # device-wide localStorage and must survive removing only demo records.
    await guest_page.locator("#sidebarProfile").click()
    await guest_page.locator("#importDemoBtn").click()
    # The click starts an asynchronous import. Do not treat a transient
    # intermediate IndexedDB state as proof that the full import has finished.
    await guest_page.wait_for_function(
        """() => [...document.querySelectorAll("#nnToastRoot .nn-toast")]
          .some((toast) => toast.textContent.includes("Demo data imported"))""",
        timeout=45_000,
    )
    await guest_page.wait_for_function(
        """async () => {
          const [db, guard] = await Promise.all([
            import("/src/db.js"),
            import("/src/demoDataGuard.js")
          ]);
          const response = await fetch("/demo-data.json", { cache: "no-store" });
          const demo = await response.json();
          const current = {
            nodes: await db.getAllNodes(),
            quotes: await db.getAllQuotes(),
            cues: await db.getAllCues(),
            cards: await db.getAllCards(),
            heaps: await db.getAllHeaps(),
            decks: await db.getAllDecks(),
            subjects: await db.getAllSubjects(),
            topics: await db.getAllTopics(),
            topicRevisionEvents: await db.getAllTopicRevisionEvents(),
            tasks: await db.getAllTasks(),
            commitments: await db.getAllCommitments(),
            journals: await db.getAllJournals(),
            learnerProfiles: await db.getAllLearnerProfiles(),
            learningEvidence: await db.getAllLearningEvidence(),
            examQuestions: await db.getAllExamQuestions(),
            examQuestionAttempts: await db.getAllExamQuestionAttempts(),
            examQuestionMarkingRevisions: await db.getAllExamQuestionMarkingRevisions(),
            learningSessions: await db.getAllLearningSessions(),
            schedulerPlanRevisions: await db.getAllSchedulerPlanRevisions(),
            assessments: await db.getAllAssessments(),
            errorLogEntries: await db.getAllErrorLogEntries()
          };
          return guard.isPristineDemoDataset(current, demo);
        }""",
        timeout=45_000,
    )
    demo_comparison = await guest_page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const guard = await import("/src/demoDataGuard.js");
          const schema = await import("/src/schema.js");
          const response = await fetch("/demo-data.json", { cache: "no-store" });
          const rawDemo = await response.json();
          const normalizedDemo = schema.assertCurrentDataset(rawDemo);
          const current = {
            nodes: await db.getAllNodes(), quotes: await db.getAllQuotes(),
            cues: await db.getAllCues(), cards: await db.getAllCards(),
            heaps: await db.getAllHeaps(), decks: await db.getAllDecks(),
            subjects: await db.getAllSubjects(), tasks: await db.getAllTasks(),
            commitments: await db.getAllCommitments(), journals: await db.getAllJournals(),
            learnerProfiles: await db.getAllLearnerProfiles(),
            learningEvidence: await db.getAllLearningEvidence(),
            topics: await db.getAllTopics(), topicRevisionEvents: await db.getAllTopicRevisionEvents(),
            examQuestions: await db.getAllExamQuestions(),
            examQuestionAttempts: await db.getAllExamQuestionAttempts(),
            examQuestionMarkingRevisions: await db.getAllExamQuestionMarkingRevisions(),
            learningSessions: await db.getAllLearningSessions(),
            schedulerPlanRevisions: await db.getAllSchedulerPlanRevisions(),
            assessments: await db.getAllAssessments(), errorLogEntries: await db.getAllErrorLogEntries()
          };
          const stable = (value) => Array.isArray(value) ? value.map(stable)
            : value && typeof value === "object"
              ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]))
              : value;
          const cardProjection = (record) => {
            const { updatedAt, ...content } = record || {};
            const meta = content.meta && typeof content.meta === "object" && !Array.isArray(content.meta)
              ? { ...content.meta } : content.meta;
            if (meta && typeof meta === "object" && !Array.isArray(meta)) {
              for (const key of ["S", "D", "U", "interval", "nextReview", "lastReview",
                "reviewCount", "expectedTime", "avgTime", "timeVariance", "consistency",
                "confidence", "lastGrade", "ease", "repetitions"]) delete meta[key];
              content.meta = meta;
            }
            return content;
          };
          const mismatch = [
            "nodes", "quotes", "cues", "cards", "heaps", "decks", "subjects",
            "tasks", "commitments", "journals", "learnerProfiles", "learningEvidence",
            "topics", "topicRevisionEvents", "examQuestions", "examQuestionAttempts",
            "examQuestionMarkingRevisions", "learningSessions", "schedulerPlanRevisions",
            "assessments", "errorLogEntries"
          ].filter((key) => {
            const project = key === "cards" ? cardProjection : (record) => record;
            const left = (current[key] || []).map((record) => JSON.stringify(stable(project(record)))).sort();
            const right = (normalizedDemo[key] || []).map((record) => JSON.stringify(stable(project(record)))).sort();
            return left.length !== right.length || left.some((value, index) => value !== right[index]);
          });
          return {
            rawPristine: guard.isPristineDemoDataset(current, rawDemo),
            normalizedPristine: guard.isPristineDemoDataset(current, normalizedDemo),
            mismatch,
            counts: Object.fromEntries(Object.keys(current).map((key) => [key, current[key].length])),
            demoCounts: Object.fromEntries(Object.keys(normalizedDemo).map((key) => [key, (normalizedDemo[key] || []).length]))
          };
        }"""
    )
    print(f"DEMO DATASET COMPARISON: {demo_comparison}")
    timer_history = await guest_page.evaluate(
        """() => {
          const dateKey = new Date().toISOString().slice(0, 10);
          const history = { days: { [dateKey]: { sessions: 2, ms: 600000 } } };
          localStorage.setItem("nn-timer-history-v1", JSON.stringify(history));
          window.__neuronetTimerStore.sync();
          return { dateKey, history: window.__neuronetTimerStore.getHistory() };
        }"""
    )
    assert timer_history["history"]["days"][timer_history["dateKey"]]["sessions"] == 2
    await guest_page.locator("#sidebarProfile").click()
    await guest_page.locator("#deleteDataBtn").click()
    await guest_page.wait_for_function(
        "() => document.querySelector('#nnDialogRoot')?.style.display === 'flex'",
        timeout=10_000,
    )
    demo_delete_copy = await guest_page.locator("#nnDialogMsg").text_content()
    assert "keeps your device-wide Timer state and history" in demo_delete_copy, demo_delete_copy
    await guest_page.locator("#nnDialogActions button:last-child").click()
    await guest_page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllNodes()).length === 0
            && (await db.getAllCards()).length === 0
            && (await db.getAllTopics()).length === 0;
        }""",
        timeout=45_000,
    )
    preserved_timer = await guest_page.evaluate(
        """() => window.__neuronetTimerStore.getHistory()"""
    )
    assert preserved_timer == timer_history["history"], preserved_timer

    # A non-demo workspace deletion must clear the entire Exam Question
    # event collection, including immutable attempts and marking corrections.
    await guest_page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const evidenceModel = await import("/src/tools/examQuestionEvidence.js");
          await db.saveExamQuestion({
            id: "delete-test-question",
            prompt: "Explain a test process.",
            totalMarks: 1,
            parts: [{ id: "a", label: "(a)", prompt: "Explain.", marks: 1 }],
            context: { subjectId: "biology", topicIds: [] }
          });
          const attempt = evidenceModel.createExamQuestionAttemptEvidence({
            attemptId: "delete-test-attempt",
            occurredAt: Date.now(),
            sessionId: "delete-test-session",
            questionId: "delete-test-question",
            questionVersion: 1,
            mode: "topic-practice",
            exposure: "unknown",
            answeringTimeMs: 60000,
            markingDwellMs: 5000,
            confidence: 0.8,
            awardedMarks: 1,
            availableMarks: 1,
            parts: [{ partId: "a", awardedMarks: 1, availableMarks: 1 }],
            markingStatus: "self-marked",
            markingSource: "learner",
            context: { subjectId: "biology" },
            provenance: { questionSource: "uploaded-paper", markSchemeSource: "official-mark-scheme" }
          });
          await db.persistExamQuestionAttempt(attempt);
          const correction = evidenceModel.createExamQuestionMarkingRevisionEvidence({
            revisionId: "delete-test-marking-revision",
            occurredAt: Date.now() + 1,
            questionId: "delete-test-question",
            correctsAttemptId: "delete-test-attempt",
            questionVersion: 1,
            revisionNumber: 1,
            awardedMarks: 0,
            availableMarks: 1,
            markingStatus: "externally-confirmed",
            markingSource: "official-mark-scheme",
            correctionReason: "Confirm the awarded mark."
          });
          await db.persistExamQuestionMarkingRevision(correction);
          const [questions, attempts, revisions] = await Promise.all([
            db.getAllExamQuestions(),
            db.getAllExamQuestionAttempts(),
            db.getAllExamQuestionMarkingRevisions()
          ]);
          if (questions.length !== 1 || attempts.length !== 1 || revisions.length !== 1) {
            throw new Error("Exam Question deletion fixture was not fully persisted.");
          }
        }"""
    )
    await guest_page.locator("#sidebarProfile").click()
    await guest_page.locator("#deleteDataBtn").click()
    await guest_page.wait_for_function(
        "() => document.querySelector('#nnDialogRoot')?.style.display === 'flex'",
        timeout=10_000,
    )
    full_delete_copy = await guest_page.locator("#nnDialogMsg").text_content()
    assert "active workspace" in full_delete_copy, full_delete_copy
    assert "Other saved workspaces" in full_delete_copy, full_delete_copy
    assert "Exam Question bank" in full_delete_copy, full_delete_copy
    await guest_page.locator("#nnDialogActions button:last-child").click()
    await guest_page.wait_for_function(
        "() => document.querySelector('#nnDialogRoot')?.style.display === 'flex'",
        timeout=10_000,
    )
    assert "Back up this workspace's data first" in await guest_page.locator("#nnDialogMsg").text_content()
    await guest_page.locator("#nnDialogActions button:first-child").click()
    await guest_page.wait_for_function(
        "() => document.querySelector('#nnDialogRoot')?.style.display === 'flex'",
        timeout=10_000,
    )
    final_delete_copy = await guest_page.locator("#nnDialogMsg").text_content()
    assert "FINAL WARNING" in final_delete_copy, final_delete_copy
    assert "active workspace" in final_delete_copy, final_delete_copy
    await guest_page.locator("#nnDialogActions button:last-child").click()
    await guest_page.wait_for_function(
        "() => document.querySelector('#nnDialogRoot')?.style.display === 'flex'",
        timeout=10_000,
    )
    await guest_page.locator("#nnDialogInput").fill("DELETE")
    await guest_page.locator("#nnDialogActions button:last-child").click()
    await guest_page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          const [questions, attempts, revisions] = await Promise.all([
            db.getAllExamQuestions(),
            db.getAllExamQuestionAttempts(),
            db.getAllExamQuestionMarkingRevisions()
          ]);
          return questions.length === 0 && attempts.length === 0 && revisions.length === 0;
        }""",
        timeout=45_000,
    )
    cleared_timer = await guest_page.evaluate(
        """() => window.__neuronetTimerStore.getHistory()"""
    )
    assert cleared_timer == {"days": {}}, cleared_timer
    await guest_context.close()
    print("PASS: demo deletion preserves device Timer data; full deletion clears Exam Question history and Timer data")

    # Existing local data must not be interrupted by first-use onboarding.
    local_context = await browser.new_context()
    local_backend = BackendMock({})
    await configure_context(local_context, local_backend)
    local_page = await local_context.new_page()
    await local_page.goto(base_url + "/__browser_test_seed__")
    await local_page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          await db.initDB("neuronet");
          await db.addNode({
            id: "existing-local-record",
            type: "definition",
            text: "An existing local profile must be left alone",
            subject: "Biology"
          });
          db.closeDB();
          localStorage.setItem("neuronet.active-db-name.v1", "neuronet");
          localStorage.setItem("nn-first-visit", "1");
          localStorage.setItem("nn-data-hint-dismissed", "1");
        }"""
    )
    await local_page.goto(base_url + "/")
    await local_page.wait_for_selector("#browseToolsBtn", timeout=45_000)
    await local_page.wait_for_function(
        "() => document.querySelector('.nn-onboard') !== null"
    )
    await local_page.wait_for_timeout(1_000)
    local_state = await current_workspace(local_page)
    assert local_state["name"] == "neuronet", local_state["name"]
    assert any(row.get("id") == "existing-local-record" for row in local_state["nodes"])
    assert await local_page.locator(".nn-onboard").evaluate("(element) => element.hidden")
    await local_context.close()
    print("PASS: existing local profile keeps its data and is not interrupted by first-use onboarding")


async def test_authenticated_sample_workspace_lifecycle(browser, base_url: str):
    backend = BackendMock({
        TOKEN_A: {
            "id": ACCOUNT_ID,
            "email": "onboarding@example.test",
            "name": "Onboarding Browser Test",
            "picture": "",
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    await seed_account(page, base_url, ACCOUNT_ID, TOKEN_A, records=[])
    await page.goto(base_url + "/")
    await assert_ready(page, ACCOUNT_ID)
    await page.wait_for_function(
        "() => typeof window.neuronetInitialSyncSucceeded === 'boolean'",
        timeout=45_000,
    )
    activation_state = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return {
            initialSyncSucceeded: window.neuronetInitialSyncSucceeded,
            activeDatabase: db.getCurrentDBName(),
            hasWorkspaceData: await db.hasCurrentWorkspaceData(),
            pinnedTools: await db.getPinnedTools(),
            lastSyncStatus: await db.getSyncState("lastSyncStatus")
          };
        }"""
    )
    print("AUTHENTICATED FIRST-USE ACTIVATION:", activation_state)
    assert activation_state["initialSyncSucceeded"] is True, {
        **activation_state,
        "backendRequests": backend.request_paths,
    }
    await page.wait_for_selector(".nn-onboard:not([hidden])", timeout=45_000)

    # Dismiss the account's own first-use setup; the scratch workspace must
    # independently offer the complete first-use journey.
    await page.locator(".nn-onboard [data-skip]").click()
    await page.wait_for_selector(".nn-interface-tour-panel", timeout=15_000)
    await page.keyboard.press("Escape")
    await page.wait_for_function("() => document.querySelector('.nn-interface-tour')?.hidden === true")

    # Create a real account record before switching workspaces.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          // Keep this fixture local and deterministic: it is the real account's
          // pending cloud record, not a request for this test to exercise sync.
          const wasReady = window.neuronetAccountReady;
          window.neuronetAccountReady = false;
          try {
            await db.addNode({
              id: "onboarding-real-workspace-record",
              type: "definition",
              text: "This belongs only to the authenticated workspace",
              subject: "Chemistry"
            });
          } finally {
            window.neuronetAccountReady = wasReady;
          }
        }"""
    )
    real_database = "neuronet-account-" + ACCOUNT_ID
    real_profile_before_sample = (await current_workspace(page))["profile"]

    # The completed tour remains deliberately replayable from workspace controls.
    await page.locator("#sidebarProfile").click()
    await page.locator("#workspaceTourBtn").click()
    await page.wait_for_selector(".nn-interface-tour-panel", timeout=15_000)
    await page.locator(".nn-interface-tour-panel [data-tour-dismiss]").click()
    await page.wait_for_function("() => document.activeElement?.id === 'sidebarProfile'")

    # A saved Google token must not prevent testing a genuinely blank,
    # unauthenticated learner workspace. The account database remains intact.
    await page.locator("#sidebarProfile").click()
    await page.wait_for_selector("#dropdown", state="visible")
    assert await page.locator("#dropdown > #workspacePreviewBtn").count() == 0
    await page.locator(".workspace-advanced-actions summary").click()
    await page.wait_for_selector(".workspace-advanced-actions #workspacePreviewBtn", state="visible")
    assert await page.locator("#dropdown").is_visible()
    await page.locator("#workspacePreviewBtn").click()
    await page.wait_for_selector(".nn-onboard:not([hidden])", timeout=45_000)
    scratch_state = await current_workspace(page)
    assert scratch_state["name"].startswith("neuronet-scratch-"), scratch_state["name"]
    assert scratch_state["accountReady"] is False, scratch_state["accountReady"]
    assert scratch_state["nodes"] == [], scratch_state["nodes"]
    assert await page.evaluate("() => window.currentUser") is None

    # Choose the research/deep-work path. It changes suggested pins, not the
    # tool catalogue or the underlying feature set.
    await page.locator(".nn-onboard [data-next]").click()
    for persona, expected_tools in [
        ("foundations", ["tasks", "memory", "exam"]),
        ("efficiency", ["tasks", "memory", "exam", "scheduler"]),
        ("research", ["analysis", "mindmap", "journal", "tasks"]),
    ]:
        await page.locator(f'.nn-onboard [data-persona="{persona}"]').click()
        selected = await page.evaluate(
            """() => {
              const key = Object.keys(localStorage).find(name =>
                name.startsWith("neuronet:onboarding:v1:neuronet-scratch-")
              );
              return key ? JSON.parse(localStorage.getItem(key)) : null;
            }"""
        )
        assert selected["learnerPath"] == persona, selected
        assert selected["selectedTools"] == expected_tools, selected

    await page.locator(".nn-onboard [data-next]").click()
    await page.locator(".nn-onboard [data-next]").click()
    await page.locator(".nn-onboard .nn-onboard-footer [data-finish]").click()
    scratch_name = scratch_state["name"]
    scratch_pins = await page.evaluate(
        """async () => (await (await import("/src/db.js")).getPinnedTools()).map(row => row.toolId)"""
    )
    assert "analysis" in scratch_pins and "journal" in scratch_pins, scratch_pins

    # Persona choices only organise the starting workspace. The full catalogue
    # remains identical, including advanced tools, in every learner path.
    await page.locator("#browseToolsBtn").click()
    await page.wait_for_selector(".nn-catalogue:not([hidden])", timeout=15_000)
    await page.wait_for_function(
        "() => document.querySelectorAll('.nn-catalogue-card').length >= 10",
        timeout=15_000,
    )
    catalogue_text = await page.locator(".nn-catalogue-dialog").inner_text()
    for tool_name in ["Analysis", "Mindmap", "Journal", "Error Log", "Cloud Sync", "Scraper"]:
        assert tool_name in catalogue_text, tool_name
    await page.locator(".nn-catalogue-close").click()

    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          await db.addNode({
            id: "scratch-only-record",
            type: "definition",
            text: "This must stay in the isolated learner preview",
            subject: "Research"
          });
        }"""
    )
    scratch_outbox = await read_store(page, scratch_name, "syncOutbox")
    assert scratch_outbox == [], scratch_outbox
    assert "scratch-only-record" not in repr(backend.push_batches)

    # The preview survives a reload without silently reactivating the saved
    # Google account.
    await page.reload()
    await page.wait_for_selector("#browseToolsBtn", timeout=45_000)
    await page.wait_for_function(
        """() => window.neuronetAccountReady === false
          && window.currentUser === null
          && document.querySelector("#userName")?.textContent === "New learner preview"
          && document.querySelector("#scratchWorkspaceBanner")?.hidden === false """,
        timeout=45_000,
    )
    # The banner becomes visible before the rest of startup binds its controls.
    await page.wait_for_function(
        """() => document.body.dataset.scratchControlsReady === "true" """,
        timeout=45_000,
    )
    reloaded_scratch = await current_workspace(page)
    assert reloaded_scratch["name"] == scratch_name
    assert await page.evaluate(
        """async () => (await import("/src/db.js")).isScratchWorkspaceActive()"""
    ) is True
    assert await page.evaluate(
        """async () => (await import("/src/db.js")).getScratchDatabaseName()"""
    ) == scratch_name
    assert any(row.get("id") == "scratch-only-record" for row in reloaded_scratch["nodes"])

    # Reset clears only scratch data and restarts onboarding from the beginning.
    await page.locator("#resetScratchWorkspaceBtn").wait_for(state="visible", timeout=10_000)
    reset_state = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return {
            previewMode: localStorage.getItem("neuronet.scratch-preview-mode.v1"),
            currentName: db.getCurrentDBName(),
            scratchName: db.getScratchDatabaseName(),
            scratchActive: db.isScratchWorkspaceActive(),
            buttonVisible: !!document.querySelector("#resetScratchWorkspaceBtn"),
            hitTarget: (() => {
              const button = document.querySelector("#resetScratchWorkspaceBtn");
              if (!button) return null;
              const rect = button.getBoundingClientRect();
              const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
              return hit ? { tag: hit.tagName, id: hit.id, className: String(hit.className || "") } : null;
            })(),
            visibleOverlays: [...document.querySelectorAll("*")].filter((element) => {
              const style = getComputedStyle(element);
              return style.position === "fixed" && style.display !== "none"
                && style.visibility !== "hidden" && style.pointerEvents !== "none"
                && Number(style.zIndex) >= 1000;
            }).map((element) => ({
              tag: element.tagName, id: element.id, className: String(element.className || ""),
              zIndex: getComputedStyle(element).zIndex
            })).slice(0, 20)
          };
        }"""
    )
    assert reset_state["previewMode"] == "1" and reset_state["scratchActive"], reset_state
    reset_dialog_messages = []
    def accept_scratch_reset(dialog):
        reset_dialog_messages.append(dialog.message)
        asyncio.get_running_loop().create_task(dialog.accept())
    page.once("dialog", accept_scratch_reset)
    await page.locator("#resetScratchWorkspaceBtn").click(timeout=5_000)
    assert reset_dialog_messages, "Scratch reset confirmation was not shown: " + repr(reset_state)
    try:
        await page.wait_for_function(
            """(oldName) => localStorage.getItem("neuronet.scratch-database-name.v1") !== oldName""",
            arg=scratch_name,
            timeout=15_000,
        )
    except Exception as error:
        diagnostics = await page.evaluate(
            """() => ({
              scratchMode: localStorage.getItem("neuronet.scratch-preview-mode.v1"),
              scratchName: localStorage.getItem("neuronet.scratch-database-name.v1"),
              activeName: localStorage.getItem("neuronet.active-db-name.v1"),
              currentUser: window.currentUser,
              accountReady: window.neuronetAccountReady,
              bannerHidden: document.querySelector("#scratchWorkspaceBanner")?.hidden
            })"""
        )
        raise AssertionError(
            "Scratch reset did not switch database after confirmation: "
            + repr(diagnostics)
        ) from error
    await page.wait_for_selector(".nn-onboard:not([hidden])", timeout=45_000)
    reset_scratch = await current_workspace(page)
    assert reset_scratch["name"].startswith("neuronet-scratch-"), reset_scratch["name"]
    assert reset_scratch["name"] != scratch_name, reset_scratch["name"]
    assert await page.evaluate(
        """async () => (await import("/src/db.js")).isScratchWorkspaceActive()"""
    ) is True
    assert reset_scratch["nodes"] == [], reset_scratch["nodes"]
    assert await page.evaluate(
        """async () => (await (await import("/src/db.js")).getPinnedTools()).length"""
    ) == 0
    await page.locator(".nn-onboard [data-skip]").click()

    # Returning restores the exact account workspace; the token was never
    # cleared and no scratch records or outbox operations cross the boundary.
    await page.locator("#scratchReturnBtn").click()
    await assert_ready(page, ACCOUNT_ID)
    # Account readiness is set before the initial sync finishes. Wait for its
    # explicit success signal before snapshotting the outbox or switching again.
    await page.wait_for_function(
        "() => window.neuronetInitialSyncSucceeded === true",
        timeout=45_000,
    )
    assert REAL_RECORD_ID in repr(backend.push_batches), (
        "the real account's pending record was not acknowledged by the backend"
    )
    restored_account = await current_workspace(page)
    assert restored_account["profile"] == real_profile_before_sample
    assert restored_account["name"] == real_database
    assert any(row.get("id") == REAL_RECORD_ID for row in restored_account["nodes"])
    assert not any(row.get("id") == "scratch-only-record" for row in restored_account["nodes"])
    real_outbox_before_sample = await read_store(page, real_database, "syncOutbox")
    assert not any("scratch-only-record" in repr(row) for row in real_outbox_before_sample), (
        "scratch-only record crossed into the real account outbox"
    )
    assert "scratch-only-record" not in repr(backend.push_batches), (
        "scratch-only record appeared in a cloud push"
    )

    # The existing realistic sample workspace remains a separate, optional path.
    await page.locator("#sidebarProfile").click()
    await page.locator("#sampleWorkspaceBtn").click()
    await page.wait_for_selector(".nn-demo-banner:not([hidden])", timeout=45_000)
    sample_activation = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return {
            database: db.getCurrentDBName(),
            demoActive: db.isDemoWorkspaceActive(),
            isolated: db.isIsolatedWorkspaceActive()
          };
        }"""
    )
    # A concurrent legitimate sync may drain this queue; diagnostics below distinguish that from lost/cross-workspace data.
    real_outbox_after_sample_entry = await read_store(page, real_database, "syncOutbox")
    assert sample_activation["demoActive"] and sample_activation["isolated"], sample_activation
    assert real_outbox_after_sample_entry == real_outbox_before_sample, {
        "message": "entering sample workspace changed the real account outbox",
        "before": real_outbox_before_sample,
        "after": real_outbox_after_sample_entry,
        "activation": sample_activation,
        "backendPushBatches": backend.push_batches,
        "backendRequestPaths": backend.request_paths,
    }

    await page.wait_for_selector(".nn-interface-tour-panel", timeout=15_000)
    await page.locator(".nn-interface-tour-panel [data-tour-dismiss]").click()

    sample_state = await current_workspace(page)
    assert sample_state["name"] == DEMO_DB, sample_state["name"]
    assert sample_state["accountReady"] is False, sample_state["accountReady"]
    assert any(row.get("id") == "onboarding-demo-task" for row in sample_state["tasks"])
    assert len(sample_state["cards"]) == 3, len(sample_state["cards"])
    assert any(subject.get("name") == "Biology" for subject in sample_state["subjects"])
    assert any(subject.get("name") == "Chemistry" for subject in sample_state["subjects"])
    biology_topics = [topic for topic in sample_state["topics"] if topic["id"].startswith("onboarding-demo-bio-")]
    chemistry_topics = [topic for topic in sample_state["topics"] if topic["id"].startswith("onboarding-demo-chem-")]
    assert len(biology_topics) == 6, biology_topics
    assert len(chemistry_topics) == 6, chemistry_topics
    assert all(topic.get("description") for topic in biology_topics + chemistry_topics)
    assert all(window["source"] == "demo-default" for window in sample_state["profile"]["profile"]["schedulerAvailability"]["weeklyWindows"]), sample_state["profile"]

    # A cold-start Scheduler must turn the seeded Topics into real learning
    # sessions and show a legible agenda, not only disconnected suggestions.
    await open_tool(page, "scheduler")
    await page.wait_for_selector("#schedulerCalendarView:not([hidden])", timeout=45_000)
    assert "AQA AS Biology and Chemistry" in await page.locator("#schedulerDemoAvailabilityNote").inner_text()
    scheduler_agenda = await page.locator("#schedulerCalendarView").inner_text()
    assert "Today" in scheduler_agenda and "Coming up" in scheduler_agenda, scheduler_agenda
    scheduled_topic_sessions = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllLearningSessions()).filter(session =>
            session.items?.some(item => item.activity === "topic")
          ).map(session => ({
            status: session.status,
            dateKey: session.context?.planning?.planningInputs?.plannedDateKey,
            topicIds: session.items.filter(item => item.activity === "topic").map(item => item.targetId)
          }));
        }"""
    )
    assert scheduled_topic_sessions, scheduled_topic_sessions
    assert all(row["topicIds"] for row in scheduled_topic_sessions)
    assert any(
        session.get("context", {}).get("planning", {}).get("sessionPlacement", {}).get("status") == "placed"
        and session.get("context", {}).get("planning", {}).get("sessionPlacement", {}).get("slot")
        for session in await page.evaluate(
            """async () => (await (await import("/src/db.js")).getAllLearningSessions())
              .filter(session => session.items?.some(item => item.activity === "topic"))"""
        )
    ), "Sample Topic sessions were not placed into declared demo availability"

    # The agenda becomes visible before the full save/reload cycle finishes.
    # Wait for the build control to re-enable before switching subject; otherwise
    # this test can click during the first asynchronous build and mistake a
    # deliberately disabled button for a Scheduler defect.
    await page.wait_for_function(
        "() => document.querySelector('#schedulerBuild')?.disabled === false",
        timeout=45_000,
    )

    # Chemistry is independently selectable and produces its own Topic sessions.
    chemistry_id = await page.evaluate(
        """async () => (await (await import("/src/db.js")).getAllSubjects())
          .find(subject => subject.name === "Chemistry")?.id"""
    )
    await page.locator("#schedulerSubject").select_option(chemistry_id)
    assert await page.locator("#schedulerSubject").input_value() == chemistry_id
    await page.locator("#schedulerBuild").click()
    await page.wait_for_function(
        "() => document.querySelector('#schedulerBuild')?.disabled === true",
        timeout=10_000,
    )
    await page.wait_for_function(
        "() => document.querySelector('#schedulerBuild')?.disabled === false",
        timeout=45_000,
    )
    await page.wait_for_function(
        f"""async () => {{
          const db = await import("/src/db.js");
          return (await db.getAllSchedulerPlanRevisions()).some(revision => revision.subjectId === {chemistry_id!r});
        }}""",
        timeout=45_000
    )
    all_plan_revisions = await page.evaluate(
        """async () => (await (await import("/src/db.js")).getAllSchedulerPlanRevisions())"""
    )
    chemistry_revision = sorted(
        [revision for revision in all_plan_revisions if revision.get("subjectId") == chemistry_id],
        key=lambda revision: revision.get("createdAt") or 0,
        reverse=True,
    )[0] if any(revision.get("subjectId") == chemistry_id for revision in all_plan_revisions) else None
    assert chemistry_revision, {
        "chemistry_id": chemistry_id,
        "selected_subject": await page.locator("#schedulerSubject").input_value(),
        "subjects": await page.evaluate("""async () => (await (await import("/src/db.js")).getAllSubjects()).map(subject => ({id: subject.id, name: subject.name}))"""),
        "revisions": all_plan_revisions,
        "scheduler_status": await page.locator("#schedulerStatus").inner_text(),
        "scheduler_summary": await page.locator("#schedulerPlanSummary").inner_text()
    }
    chemistry_revision_id = chemistry_revision["id"]
    await page.wait_for_function(
        f"""async () => (await (await import("/src/db.js")).getAllLearningSessions()).some(session =>
          session.context?.planning?.horizonPlanRevisionRef?.id === {chemistry_revision_id!r} &&
          session.items?.some(item => item.activity === "topic")
        )""",
        timeout=45_000
    )
    chemistry_sessions = await page.evaluate(
        """async (revisionId) => {
          const db = await import("/src/db.js");
          return (await db.getAllLearningSessions()).filter(session =>
            session.context?.planning?.horizonPlanRevisionRef?.id === revisionId &&
            session.items?.some(item => item.activity === "topic")
          );
        }""",
        chemistry_revision["id"]
    )
    topic_session = next((
        session for session in chemistry_sessions
        if session["status"] in ["ready", "active", "paused"]
        and any(item["activity"] == "topic" and item["targetId"].startswith("onboarding-demo-chem-") for item in session["items"])
    ), None)
    assert topic_session, {
        "revision": chemistry_revision,
        "sessions": chemistry_sessions,
        "allSessions": await page.evaluate(
            """async () => (await (await import("/src/db.js")).getAllLearningSessions())
              .map(session => ({status: session.status, subjectId: session.context?.subjectId, revision: session.context?.planning?.horizonPlanRevisionRef?.id, items: session.items?.map(item => ({activity: item.activity, targetId: item.targetId}))}))"""
        )
    }
    topic_session_start = page.locator(
        '[data-action="resume"][data-session-id="' + topic_session["id"] + '"]:visible'
    )
    assert await topic_session_start.count() == 1, (
        "A session in the current plan must have exactly one visible Start/Continue control."
    )
    await topic_session_start.click()
    await page.wait_for_selector("#schedulerRunnerPanel:not([hidden])", timeout=15_000)
    await page.locator('#schedulerRunner [data-action="record-topic-session-complete"]').click()
    await page.wait_for_function(
        """async (topicId) => {
          const db = await import("/src/db.js");
          return (await db.getAllTopicRevisionEvents()).some(event => event.topicId === topicId);
        }""",
        arg=topic_session["items"][0]["targetId"],
        timeout=15_000
    )
    completed_topic_session = await page.evaluate(
        """async (sessionId) => (await (await import("/src/db.js")).getAllLearningSessions())
          .find(session => session.id === sessionId)""",
        topic_session["id"]
    )
    assert completed_topic_session["status"] == "completed", completed_topic_session
    assert completed_topic_session["items"][0]["firstPass"]["outcome"] == "unknown", completed_topic_session

    # Memory mistake capture stays inline and quick: letter-only selectors,
    # optional expandable definitions, and no blocking dialog.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const biology = (await db.getSubjects()).find(subject => subject.name === "Biology");
          if (!biology) throw new Error("Sample Biology subject is missing.");
          window.dispatchEvent(new CustomEvent("neuronet-open-tool", {
            detail: { tool: "memory", subject: biology.key, subjectId: biology.id }
          }));
        }"""
    )
    await page.wait_for_selector("#flashcard:visible", timeout=20_000)
    await page.locator("#flashcard").click()
    await page.wait_for_selector("#gradeDidntKnowBtn:visible", timeout=10_000)
    await page.locator("#gradeDidntKnowBtn").click()
    await page.wait_for_selector("#memoryErrorPanel:not([hidden])", timeout=15_000)
    memory_error_panel = page.locator("#memoryErrorPanel")
    assert await memory_error_panel.locator(".memory-error-code").count() == 7
    assert await memory_error_panel.locator("dialog").count() == 0
    assert "Error Logs turn mistakes from Memory and exam practice into searchable evidence" in await memory_error_panel.inner_text()
    await memory_error_panel.locator("details summary").first.click()
    assert await memory_error_panel.locator("[data-memory-error-definitions] tr").count() == 7
    await memory_error_panel.locator('label.memory-error-code:has(input[name="memory-error-reason"][value="K"])').click()
    await memory_error_panel.locator("[data-memory-error-save]").click()
    await page.wait_for_function(
        """async () => (await (await import("/src/db.js")).getAllErrorLogEntries())
          .some(entry => entry.sourceKind === "memory" && entry.categoryCode === "K")""",
        timeout=15_000,
    )
    assert await memory_error_panel.evaluate("(panel) => panel.hidden") is True

    # Mutations in the sample are local to its separate IndexedDB database.
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          await db.addNode({
            id: "onboarding-sample-only-record",
            type: "definition",
            text: "This record must never reach the real workspace or cloud",
            subject: "Biology"
          });
        }"""
    )
    sample_nodes = await read_store(page, DEMO_DB, "nodes")
    sample_outbox = await read_store(page, DEMO_DB, "syncOutbox")
    real_nodes = await read_store(page, real_database, "nodes")
    real_outbox_after_sample = await read_store(page, real_database, "syncOutbox")
    assert any(row.get("id") == SAMPLE_RECORD_ID for row in sample_nodes)
    assert not any(row.get("id") == SAMPLE_RECORD_ID for row in real_nodes)
    assert sample_outbox == [], sample_outbox
    assert real_outbox_after_sample is not None
    assert real_outbox_after_sample == real_outbox_before_sample, {
        "message": "sample workspace mutation changed the real account's cloud outbox",
        "before": real_outbox_before_sample,
        "after": real_outbox_after_sample,
        "sampleDatabase": sample_activation,
    }
    assert SAMPLE_RECORD_ID not in repr(backend.push_batches), (
        "sample-only record appeared in a cloud push"
    )

    # Reloading while in the sample returns to the original workspace; the
    # separate sample database remains saved for a later visit.
    await page.reload()
    await assert_ready(page, ACCOUNT_ID)
    restored = await current_workspace(page)
    assert restored["profile"] == real_profile_before_sample
    assert restored["name"] == real_database, restored["name"]
    assert any(row.get("id") == REAL_RECORD_ID for row in restored["nodes"])
    assert not any(row.get("id") == SAMPLE_RECORD_ID for row in restored["nodes"])
    saved_sample_nodes = await read_store(page, DEMO_DB, "nodes")
    assert any(row.get("id") == SAMPLE_RECORD_ID for row in saved_sample_nodes)

    # Re-enter through the profile menu and prove sample edits survive the reload.
    await page.locator("#sidebarProfile").click()
    await page.locator("#sampleWorkspaceBtn").click()
    await page.wait_for_selector(".nn-demo-banner:not([hidden])", timeout=45_000)
    reopened = await current_workspace(page)
    assert reopened["name"] == DEMO_DB, reopened["name"]
    assert any(row.get("id") == SAMPLE_RECORD_ID for row in reopened["nodes"])

    # Reset recreates the original sample content and discards the user's sample edits.
    await page.locator(".nn-demo-banner [data-demo-reset]").click()
    reset_state = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const expectedCardIds = [
            "onboarding-demo-osmosis",
            "onboarding-demo-active-transport",
            "onboarding-demo-diffusion"
          ];
          const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
          const deadline = Date.now() + 45_000;
          let lastState = null;

          while (Date.now() < deadline) {
            try {
              // Reset closes the previous connection before opening the
              // replacement. Wait for the name and seed marker first.
              if (db.getCurrentDBName() !== "neuronet-onboarding-demo-v1"
                  || localStorage.getItem("neuronet:onboarding-demo-seeded:v3") !== "1") {
                await delay(50);
                continue;
              }
              const [rows, cards, tasks, topics, topicRevisionEvents, sessions] = await Promise.all([
                db.getAllNodes(),
                db.getAllCards(),
                db.getAllTasks(),
                db.getAllTopics(),
                db.getAllTopicRevisionEvents(),
                db.getAllLearningSessions()
              ]);
              const cardIds = cards.map(card => card.id).sort();
              const expected = expectedCardIds.slice().sort();
              lastState = {
                name: db.getCurrentDBName(),
                rows,
                cards,
                cardIds,
                tasks,
                topics,
                topicRevisionEvents,
                sessions
              };
              const complete = expected.every((id, index) => cardIds[index] === id)
                && cardIds.length === expected.length;
              const noSampleEdit = !rows.some(row => row.id === "onboarding-sample-only-record");
              const hasDemoTask = tasks.some(task => task.id === "onboarding-demo-task");
              const hasCurriculum = topics.filter(topic => topic.id.startsWith("onboarding-demo-bio-")).length === 6
                && topics.filter(topic => topic.id.startsWith("onboarding-demo-chem-")).length === 6;
              if (complete && noSampleEdit && hasDemoTask && hasCurriculum) {
                // Require the expected IDs in a second independent read so a
                // partial seed or a database transition cannot satisfy this.
                await delay(50);
                const [cardsAgain, topicsAgain] = await Promise.all([db.getAllCards(), db.getAllTopics()]);
                const cardIdsAgain = cardsAgain.map(card => card.id).sort();
                const curriculumAgain = topicsAgain.filter(topic => topic.id.startsWith("onboarding-demo-bio-")).length === 6
                  && topicsAgain.filter(topic => topic.id.startsWith("onboarding-demo-chem-")).length === 6;
                if (cardIdsAgain.length === expected.length
                    && expected.every((id, index) => cardIdsAgain[index] === id)
                    && curriculumAgain) {
                  return {
                    name: db.getCurrentDBName(),
                    cards: cardsAgain,
                    cardIds: cardIdsAgain,
                    topics: topicsAgain,
                    topicRevisionEvents: await db.getAllTopicRevisionEvents(),
                    sessions: await db.getAllLearningSessions()
                  };
                }
              }
            } catch (error) {
              if (error?.name !== "InvalidStateError"
                  || !/version change transaction is running/i.test(String(error.message || ""))) {
                throw error;
              }
            }
            await delay(50);
          }
          throw new Error("Sample reset did not stabilise with all three starter cards: "
            + JSON.stringify(lastState && { name: lastState.name, cardIds: lastState.cardIds }));
        }"""
    )
    assert reset_state["name"] == DEMO_DB, reset_state
    assert len(reset_state["cards"]) == 3, reset_state["cardIds"]
    assert len(reset_state["topics"]) == 12, reset_state["topics"]
    assert reset_state["topicRevisionEvents"] == [], reset_state["topicRevisionEvents"]
    assert not any(session.get("status") == "completed" for session in reset_state["sessions"]), reset_state["sessions"]

    # Exit restores the authenticated workspace without copying sample records.
    await page.locator(".nn-demo-banner [data-demo-exit]").click()
    await page.wait_for_function(
        "(name) => window.neuronetAccountReady === true && name === (window.currentUser && 'neuronet-account-' + window.currentUser.id)",
        arg=real_database,
        timeout=45_000,
    )
    restored = await current_workspace(page)
    assert restored["name"] == real_database
    assert any(row.get("id") == REAL_RECORD_ID for row in restored["nodes"])
    assert not any(row.get("id") == SAMPLE_RECORD_ID for row in restored["nodes"])

    # Delete the sample database from Workspace settings, then prove the real
    # account data remains and no sample record was ever submitted to the mock API.
    async def accept_confirmation(dialog):
        await dialog.accept()

    await page.locator("#sidebarProfile").click()
    page.once("dialog", accept_confirmation)
    await page.locator("#deleteSampleWorkspaceBtn").click()
    await page.wait_for_function(
        """async () => !(await indexedDB.databases()).some(
          database => database.name === "neuronet-onboarding-demo-v1"
        )""",
        timeout=45_000,
    )
    final_state = await current_workspace(page)
    assert final_state["name"] == real_database
    assert any(row.get("id") == REAL_RECORD_ID for row in final_state["nodes"])
    assert not any(row.get("id") == SAMPLE_RECORD_ID for row in final_state["nodes"])
    sent_operations = repr(backend.push_batches)
    assert SAMPLE_RECORD_ID not in sent_operations, "sample record leaked into a cloud push"
    assert not any(
        database.get("name") == DEMO_DB
        for database in await page.evaluate("() => indexedDB.databases()")
    ), "sample database unexpectedly exists after deletion"
    await context.close()
    print("PASS: authenticated sample workspace is isolated, reload-safe, resumable, resettable and deletable")


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_fresh_guest_and_existing_local_profiles(browser, base_url)
                await test_authenticated_sample_workspace_lifecycle(browser, base_url)
            finally:
                await browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    asyncio.run(main())
