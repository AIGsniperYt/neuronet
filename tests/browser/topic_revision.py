from __future__ import annotations

from playwright.async_api import async_playwright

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
    assessment_panel = page.locator("#schedulerAssessmentPanel")
    if not await assessment_panel.evaluate("(node) => node.open"):
        await page.locator("#schedulerAssessmentPanel > summary").click()



async def test_topic_revision_workflow(browser, base_url):
    account_id = "browser-e2e-topic-revision"
    backend = BackendMock({
        TOKEN_A: {
            "id": account_id,
            "email": "topic-revision@example.test",
            "name": "Topic Revision Test",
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
    subject_id = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const subject = await db.addSubject({ name: "Biology", level: "A-level" });
          return subject.id;
        }"""
    )

    await open_scheduler(page)
    await page.locator("#schedulerOverviewPanel").wait_for(state="visible", timeout=15_000)
    assert await page.locator("#schedulerPlanningControls").evaluate("(node) => !node.open")
    assert await page.locator("#schedulerTopicRecommendations").evaluate(
        "(node) => Boolean(node.closest('#schedulerOverviewPanel'))"
    )
    await page.locator("#schedulerTopicsPanel").wait_for(state="visible", timeout=15_000)
    await page.locator("#schedulerSubject").select_option(subject_id)
    await page.locator("#schedulerTopicTitle").fill("Membrane transport")
    await page.locator("#schedulerTopicWeakness").check()
    await page.locator("#schedulerTopicAdd").click()
    await page.locator("#schedulerTopicList").get_by_text("Membrane transport").wait_for(
        state="visible", timeout=15_000
    )

    # A real workspace without declared availability must not receive invented
    # clock times or save Topic sessions that become stuck as ready reservations.
    await page.locator("#schedulerBuild").click()
    await page.locator("#schedulerCalendarView:not([hidden])").wait_for(state="visible", timeout=15_000)
    assert "Add weekly availability" in await page.locator("#schedulerTodayAgenda").inner_text()
    assert "Membrane transport" in await page.locator("#schedulerUnscheduledTopics").inner_text()
    unslotted_topic_sessions = await page.evaluate(
        """async () => (await (await import("/src/db.js")).getAllLearningSessions())
          .filter(session => session.items?.some(item => item.activity === "topic"))"""
    )
    assert unslotted_topic_sessions == [], unslotted_topic_sessions
    await page.wait_for_function("() => document.querySelector('#schedulerBuild') && !document.querySelector('#schedulerBuild').disabled", timeout=15_000)
    # Cross-subject suggestions must remain useful even with no management
    # subject selected, as they live on the default control-room overview.
    await page.locator("#schedulerSubject").select_option("")
    await page.locator("#schedulerTopicRecommendations").get_by_text("Membrane transport").wait_for(
        state="visible", timeout=15_000
    )
    await page.locator("#schedulerSubject").select_option(subject_id)

    # Once the learner explicitly declares availability, the previously
    # unscheduled Topic must become a placed session on the next plan.
    topic_id = await page.evaluate(
        """async () => (await (await import("/src/db.js")).getAllTopics())
          .find(topic => topic.title === "Membrane transport")?.id"""
    )
    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const existing = await db.getLearnerProfile();
          const profile = existing?.profile || {};
          await db.saveLearnerProfile({
            ...profile,
            schedulerAvailability: {
              timeZone: "Europe/London",
              weeklyWindows: Array.from({ length: 7 }, (_, weekday) => ({
                id: "topic-availability-" + weekday,
                weekday,
                startTime: "00:00",
                endTime: "23:59"
              }))
            }
          });
        }"""
    )
    await page.locator("#schedulerBuild").click()
    assert topic_id, "Membrane transport Topic was not found after replanning."
    await page.wait_for_function(
        f"""async () => (await (await import("/src/db.js")).getAllLearningSessions()).some(session =>
          session.items?.some(item => item.activity === "topic" && item.targetId === {topic_id!r}) &&
          session.context?.planning?.sessionPlacement?.status === "placed"
        )""",
        timeout=45_000
    )

    await page.locator("#schedulerPlanningControls > summary").click()
    assert await page.locator("#schedulerTopicIds input[type='checkbox']").count() >= 1

    topic = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return (await db.getAllTopics()).find((row) => row.title === "Membrane transport");
        }"""
    )
    assert topic and topic["subjectId"] == subject_id and topic["weakness"] is True, topic

    await page.locator('#schedulerTopicList [data-action="topic-priority-up"]').click()
    await page.locator('#schedulerTopicList [data-action="toggle-topic-weakness"]').click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          const row = (await db.getAllTopics()).find((item) => item.title === "Membrane transport");
          return row?.priority === 5 && row?.weakness === false;
        }""",
        timeout=15_000
    )

    await page.locator('#schedulerTopicList [data-action="record-topic-revision"]').click()
    await page.wait_for_function(
        """async (topicId) => {
          const db = await import("/src/db.js");
          const events = await db.getAllTopicRevisionEvents();
          return events.length === 1 && events[0].topicId === topicId;
        }""",
        arg=topic["id"],
        timeout=15_000
    )
    history = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return {
            topics: await db.getAllTopics(),
            events: await db.getAllTopicRevisionEvents(),
            outbox: await db.getSyncOutbox(100)
          };
        }"""
    )
    assert len(history["events"]) == 1, history
    assert history["events"][0]["provenance"] == "self-reported", history
    assert any(row["collection"] == "topicRevisionEvents" for row in history["outbox"]), history
    assert "Revision recorded" in await page.locator("#schedulerStatus").inner_text()

    assessment_date = await page.evaluate(
        """() => {
          const date = new Date();
          date.setDate(date.getDate() + 1);
          return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
        }"""
    )
    await page.locator("#schedulerAssessmentTitle").fill("Biology mock")
    await page.locator("#schedulerAssessmentDate").fill(assessment_date)
    await page.locator("#schedulerAssessmentTopics").select_option(topic["id"])
    await page.locator("#schedulerAssessmentSave").click()
    await page.wait_for_function(
        """async (topicId) => {
          const db = await import("/src/db.js");
          const assessments = await db.getAllAssessments();
          return assessments.length === 1 && assessments[0].topicIds.includes(topicId);
        }""",
        arg=topic["id"],
        timeout=15_000
    )
    await page.locator("#schedulerTopicRecommendations").get_by_text("Biology mock").wait_for(
        state="visible", timeout=15_000
    )
    assessment_history = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          return await db.getAllAssessments();
        }"""
    )
    assert len(assessment_history) == 1, assessment_history
    assert assessment_history[0]["topicIds"] == [topic["id"]], assessment_history

    # The same canonical Topic must be selectable from both existing Memory
    # capture paths; no second curriculum taxonomy is introduced.
    subject_key = await page.evaluate(
        """async (subjectId) => {
          const db = await import("/src/db.js");
          return (await db.getAllSubjects()).find((row) => row.id === subjectId)?.key || "";
        }""",
        subject_id,
    )
    await open_tool(page, "memory")
    await page.locator("#quickAddHeaderBtn").click()
    # The header click starts an async modal setup (fresh Topic/subject read and
    # deck-option population). Wait until the sheet is actually interactive.
    await page.locator("#quickAddModal").wait_for(state="visible", timeout=15_000)
    await page.locator("#quickAddDeckInput").fill(subject_key + " / Topic association acceptance")
    await page.locator("#quickAddDeckInput").dispatch_event("change")
    quick_add_state = await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          const select = document.querySelector("#quickAddTopicIds");
          return {
            deckValue: document.querySelector("#quickAddDeckInput")?.value || "",
            hint: document.querySelector("#quickAddTopicHint")?.textContent || "",
            disabled: Boolean(select?.disabled),
            options: Array.from(select?.options || []).map((option) => ({
              value: option.value, label: option.textContent
            })),
            subjects: (await db.getAllSubjects()).map((row) => ({ id: row.id, key: row.key, name: row.name })),
            topics: (await db.getAllTopics()).map((row) => ({ id: row.id, subjectId: row.subjectId, title: row.title }))
          };
        }"""
    )
    quick_add_topics = quick_add_state["options"]
    assert any(option["value"] == topic["id"] for option in quick_add_topics), quick_add_state
    await page.locator("#quickAddTopicIds").select_option(topic["id"])
    assert await page.locator("#quickAddTopicIds option:checked").get_attribute("value") == topic["id"]
    await page.locator("#quickAddObjectiveIds").fill("transport-energy")
    assert await page.locator("#quickAddObjectiveIds").input_value() == "transport-energy"

    await page.locator("#closeQuickAddBtn").click()
    await page.locator("#createDeckBtn").click()
    await page.locator("#deckBuilderModal").wait_for(state="visible", timeout=15_000)
    await page.locator("#deckSubjectInput").fill(subject_key)
    await page.locator("#deckNameInput").fill("Topic association acceptance")
    await page.locator("#nextToDeckBtn").click()
    try:
        await page.locator("#cardTopicIds option").first.wait_for(state="attached", timeout=15_000)
    except Exception as error:
        deck_diagnostic = await page.evaluate(
            """async () => {
              const db = await import("/src/db.js");
              const select = document.querySelector("#cardTopicIds");
              return {
                deckSubject: document.querySelector("#deckSubjectInput")?.value || "",
                deckName: document.querySelector("#deckNameInput")?.value || "",
                stepTwoVisible: document.querySelector("#step2-flashcards")?.style.display || "",
                selectDisabled: Boolean(select?.disabled),
                options: Array.from(select?.options || []).map((option) => ({
                  value: option.value, label: option.textContent
                })),
                subjects: (await db.getAllSubjects()).map((row) => ({
                  id: row.id, key: row.key, name: row.name
                })),
                topics: (await db.getAllTopics()).map((row) => ({
                  id: row.id, subjectId: row.subjectId, title: row.title, status: row.status
                }))
              };
            }"""
        )
        raise AssertionError(
            "Deck-builder Topic options did not populate: " + str(deck_diagnostic)
        ) from error
    deck_topics = await page.locator("#cardTopicIds option").evaluate_all(
        "(options) => options.map((option) => ({ value: option.value, label: option.textContent }))"
    )
    assert await page.locator("#cardObjectiveIds").count() == 1
    assert any(option["value"] == topic["id"] for option in deck_topics), deck_topics
    await page.locator("#cardTopicIds").select_option(topic["id"])
    assert await page.locator("#cardTopicIds option:checked").get_attribute("value") == topic["id"]
    await page.locator("#closeDeckBuilderBtn").click()

    # Memory mistake capture is a compact letter-first interaction; the
    # definitions remain available on demand and the existing code is persisted.
    await page.evaluate(
        """async ({ subjectId, subjectKey }) => {
          const db = await import("/src/db.js");
          await db.addCard({
            id: "memory-error-classification-card",
            front: "What is active transport?",
            back: "Movement against a concentration gradient using energy from ATP.",
            deck: subjectKey,
            priority: 5,
            objectiveIds: ["transport-energy"],
            subjectId,
            meta: { nextReview: 0, U: 0.8, S: 0.7, D: 2, reviewCount: 0, recentGrades: [] }
          });
        }""",
        {"subjectId": subject_id, "subjectKey": subject_key},
    )
    await page.reload()
    await assert_ready(page, account_id)
    await page.evaluate(
        """({ subjectId, subjectKey }) => window.dispatchEvent(new CustomEvent("neuronet-open-tool", {
          detail: { tool: "memory", subject: subjectKey, subjectId }
        }))""",
        {"subjectId": subject_id, "subjectKey": subject_key},
    )
    await page.locator("#flashcard").wait_for(state="visible", timeout=15_000)
    await page.locator("#flashcard").click()
    await page.locator("#gradeDidntKnowBtn").wait_for(state="visible", timeout=10_000)
    await page.locator("#gradeDidntKnowBtn").click()
    memory_objective_evidence = await page.evaluate("""async () => {
      const db = await import("/src/db.js");
      const evidence = await db.getAllLearningEvidence();
      const latest = evidence.slice().sort((a, b) => b.occurredAt - a.occurredAt)[0];
      return { objectiveIds: latest?.context?.objectiveIds || [], topicIds: latest?.context?.topicIds || [] };
    }""")
    assert memory_objective_evidence["objectiveIds"] == ["transport-energy"], memory_objective_evidence
    memory_error_panel = page.locator("#memoryErrorPanel")
    await memory_error_panel.wait_for(state="visible", timeout=15_000)
    panel_geometry = await memory_error_panel.evaluate(
        """node => {
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return { width: rect.width, x: rect.x, y: rect.y, background: style.backgroundColor };
        }"""
    )
    assert 280 <= panel_geometry["width"] <= 620, panel_geometry
    assert panel_geometry["x"] >= 0 and panel_geometry["y"] >= 0, panel_geometry
    assert not panel_geometry["background"].endswith(", 0)"), panel_geometry
    assert await memory_error_panel.locator("dialog").count() == 0
    code_letters = await memory_error_panel.locator(".memory-error-code span").all_inner_texts()
    assert [letter.strip() for letter in code_letters] == list("KCMAPQT"), code_letters
    assert "Error Logs turn mistakes from Memory and exam practice into searchable evidence" in await memory_error_panel.inner_text()
    await memory_error_panel.locator(".memory-error-code").filter(has_text="K").click()
    await memory_error_panel.locator(".memory-error-help summary").first.click()
    assert await memory_error_panel.locator("[data-memory-error-definitions] tr").count() == 7
    await memory_error_panel.locator("[data-memory-error-save]").click()
    await page.wait_for_function(
        """async () => {
          const db = await import("/src/db.js");
          const entries = await db.getAllErrorLogEntries();
          return entries.some(entry => entry.sourceKind === "memory" && entry.categoryCode === "K");
        }""",
        timeout=15_000
    )

    await open_tool(page, "exam")
    await page.locator("#eqAddQuestion").click()
    await page.locator("#eqSubject").select_option(subject_id)
    await page.locator("#eqSubject").dispatch_event("change")
    await page.locator("#eqTopicIds option").first.wait_for(state="attached", timeout=15_000)
    exam_topics = await page.locator("#eqTopicIds option").evaluate_all(
        "(options) => options.map((option) => ({ value: option.value, label: option.textContent }))"
    )
    assert any(option["value"] == topic["id"] for option in exam_topics), exam_topics
    await page.locator("#eqTopicIds").select_option(topic["id"])
    await page.locator("[data-add-part]").click()
    await page.locator("#eqParts [data-part-topics] option").first.wait_for(state="attached", timeout=15_000)
    await page.locator("#eqParts [data-part-topics]").select_option(topic["id"])
    assert await page.locator("#eqParts [data-part-topics] option:checked").get_attribute("value") == topic["id"]
    await page.locator("#eqEditor > .eq-editor-heading [data-cancel-editor]").click()

    await page.locator("#eqSubjectFilter").select_option(subject_id)
    await page.locator("#eqPracticePanel > summary").click()
    await page.locator("#eqScopeTopics option").first.wait_for(state="attached", timeout=15_000)
    await page.locator("#eqScopeTopics").select_option(topic["id"])
    assert await page.locator("#eqScopeTopics option:checked").get_attribute("value") == topic["id"]

    await page.reload()
    await assert_ready(page, account_id)
    await open_scheduler(page)
    await page.locator("#schedulerTopicsPanel").wait_for(state="visible", timeout=15_000)
    await page.locator("#schedulerSubject").select_option(subject_id)
    await page.wait_for_function(
        """() => document.querySelector("#schedulerTopicList")?.innerText.includes("1 self-reported revision session(s) across 1 day(s)")""",
        timeout=15_000
    )
    await page.locator("#schedulerAssessmentList").get_by_text("Biology mock").wait_for(
        state="visible", timeout=15_000
    )
    assert "Topics assessed: Membrane transport" in await page.locator("#schedulerAssessmentList").inner_text()
    assert "Biology mock" in await page.locator("#schedulerTopicRecommendations").inner_text()
    assert not browser_errors, browser_errors

    print("PASS: learner creates a subject topic, adjusts priority/weakness and records off-app revision with one action")
    print("PASS: confirmed assessment dates map to Topics and raise their explainable revisit priority")
    print("PASS: topic and self-reported revision event persist across reload and enter the sync outbox")
    await context.close()


async def main():
    async with async_playwright() as playwright:
        server, base_url = start_static_server()
        try:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_topic_revision_workflow(browser, base_url)
            finally:
                await browser.close()
        finally:
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
