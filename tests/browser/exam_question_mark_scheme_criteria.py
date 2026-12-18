from __future__ import annotations

import asyncio
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def start_server():
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}"


async def main():
    server, base_url = start_server()
    errors = []
    request_failures = []
    console_errors = []

    async def local_only(route):
        if route.request.url == base_url + "/__exam_question_test__":
            await route.fulfill(
                status=200,
                content_type="text/html",
                body='<!doctype html><html><head><meta charset="utf-8"></head><body><div id="toolContainer"></div></body></html>'
            )
        elif route.request.url.startswith(base_url):
            await route.continue_()
        else:
            await route.fulfill(status=404, body="")

    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        page = await browser.new_page()
        page.on("pageerror", lambda error: errors.append({"message": str(error), "stack": error.stack}))
        page.on("requestfailed", lambda request: request_failures.append({"url": request.url, "failure": request.failure}))
        page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
        await page.route("**/*", local_only)
        try:
            await page.goto(base_url + "/__exam_question_test__", wait_until="domcontentloaded")
            await page.evaluate("""async () => {
              const db = await import("/src/db.js");
              await db.initDB();
              const container = document.getElementById("toolContainer");
              container.innerHTML = await fetch("/tools/exam.html").then(response => response.text());
              const { initExamQuestionTool } = await import("/src/tools/examQuestionTool.js");
              await initExamQuestionTool({
                getAllExamQuestions: db.getAllExamQuestions,
                getAllExamQuestionAttempts: db.getAllExamQuestionAttempts,
                getAllExamQuestionMarkingRevisions: db.getAllExamQuestionMarkingRevisions,
                saveExamQuestion: db.saveExamQuestion,
                archiveExamQuestion: db.archiveExamQuestion,
                persistExamQuestionAttempt: db.persistExamQuestionAttempt,
                persistExamQuestionMarkingRevision: db.persistExamQuestionMarkingRevision,
                getSubjects: db.getSubjects,
                getDueCardsForDeck: async () => [],
                getDueAnalysisNodesForSubject: async () => [],
                getLearnerProfile: async () => null,
                getMemoryEtaHistory: async () => []
              }, { intent: "new-question" });
            }""")

            await page.locator("#eqPrompt").fill("Explain how active transport uses energy.")
            await page.locator("#eqMarkScheme").fill("ATP is hydrolysed; energy changes carrier protein shape.")
            await page.locator("#eqTotalMarks").fill("2")
            await page.locator("#eqEditorForm [data-add-part]").dispatch_event("click")
            part = page.locator("#eqParts [data-part-row]").first
            part_id = await part.get_attribute("data-part-id")
            await part.locator("[data-part-label]").fill("(a)")
            await part.locator("[data-part-prompt]").fill("Explain the energy source.")
            await part.locator("[data-part-marks]").fill("2")

            await page.locator("#eqEditorForm [data-add-criterion]").dispatch_event("click")
            await page.locator("#eqEditorForm [data-add-criterion]").dispatch_event("click")
            criteria = page.locator("#eqCriteria [data-criterion-row]")
            await criteria.nth(0).locator("[data-criterion-text]").fill("Identifies ATP hydrolysis.")
            await criteria.nth(0).locator("[data-criterion-marks]").fill("1")
            await criteria.nth(0).locator("[data-criterion-part]").select_option(part_id)
            await criteria.nth(0).locator("[data-criterion-category]").fill("Knowledge")
            await criteria.nth(0).locator("[data-criterion-group-type]").select_option("alternative")
            await criteria.nth(0).locator("[data-criterion-group-id]").fill("energy-source")
            await criteria.nth(0).locator("[data-criterion-rule]").fill("Accept this or the alternative below.")
            await criteria.nth(1).locator("[data-criterion-text]").fill("Identifies phosphorylation.")
            await criteria.nth(1).locator("[data-criterion-marks]").fill("1")
            await criteria.nth(1).locator("[data-criterion-part]").select_option(part_id)
            await criteria.nth(1).locator("[data-criterion-group-type]").select_option("alternative")
            await criteria.nth(1).locator("[data-criterion-group-id]").fill("energy-source")

            await page.locator("#eqEditorForm").evaluate("(form) => form.requestSubmit()")
            await page.wait_for_function("() => document.querySelector('#eqAttemptForm') !== null")

            await page.locator("#eqMarkingStatus").select_option("self-marked")
            await page.locator("#eqMarkingSource").select_option("learner")
            await page.locator("#eqAwardedMarks").fill("1")
            await page.locator(f'label.eq-lost-reason-pill:has(input[data-attempt-reason-code="{part_id}"][value="K"])').click()
            await page.locator(f'label.eq-lost-reason-pill:has(input[data-attempt-reason-code="{part_id}"][value="M"])').click()
            await page.locator(f'#eqAttemptForm [data-attempt-reason-note="{part_id}"]').fill("Forgot the unit conversion.")
            await page.locator("#eqAvailableMarks").fill("2")
            await page.locator("#eqAttemptForm [data-criterion-status]").nth(0).select_option("partial")
            await page.locator("#eqAttemptForm [data-criterion-awarded]").nth(0).fill("0.5")
            await page.locator("#eqAttemptForm [data-criterion-reason]").nth(0).fill("One step missing.")
            await page.locator("#eqAttemptForm [data-criterion-status]").nth(1).select_option("uncertain")
            await page.locator("#eqAttemptForm").evaluate("(form) => form.requestSubmit()")
            await page.wait_for_function(
                "() => document.querySelector('#eqAttemptHistory')?.textContent.includes('View criterion evidence')"
            )

            await page.locator('#eqDetail [data-action="edit"]').dispatch_event("click")
            await page.locator("#eqCriteria [data-criterion-text]").first.fill("Identifies ATP hydrolysis and phosphate release.")
            await page.locator("#eqEditorForm button[type=submit]").first.dispatch_event("click")
            await page.wait_for_function(
                "() => document.querySelector('#eqDetail')?.textContent.includes('Identifies ATP hydrolysis and phosphate release.')"
            )

            await page.locator("#eqDetail details.eq-marking-correction summary").first.click()
            correction = page.locator("#eqDetail [data-marking-correction-form]").first
            await correction.locator('[name="awardedMarks"]').fill("1.5")
            await correction.locator('[name="availableMarks"]').fill("2")
            await correction.locator('[name="markingStatus"]').select_option("self-marked")
            await correction.locator('[name="markingSource"]').select_option("official-mark-scheme")
            await correction.locator('[name="correctionReason"]').fill("Official scheme confirms the method mark.")
            await correction.evaluate("(form) => form.requestSubmit()")
            await page.wait_for_function("() => document.querySelector('#eqDetail')?.textContent.includes('revision #1')")

            await page.locator("#eqDetail details.eq-marking-correction summary").first.click()
            correction = page.locator("#eqDetail [data-marking-correction-form]").first
            await correction.locator('[name="awardedMarks"]').fill("2")
            await correction.locator('[name="availableMarks"]').fill("2")
            await correction.locator('[name="markingStatus"]').select_option("externally-confirmed")
            await correction.locator('[name="markingSource"]').select_option("official-mark-scheme")
            await correction.locator('[name="correctionReason"]').fill("Second review confirms full credit.")
            await correction.evaluate("(form) => form.requestSubmit()")
            await page.wait_for_function("() => document.querySelector('#eqDetail')?.textContent.includes('revision #2')")

            await page.locator("#eqAddQuestion").click()
            await page.locator("#eqPrompt").fill("Explain the effect of increasing temperature.")
            await page.locator("#eqTotalMarks").fill("3")
            await page.locator("#eqEditorForm").evaluate("(form) => form.requestSubmit()")
            await page.wait_for_function("() => document.querySelector('#eqAttemptForm [data-question-reason-code]') !== null")
            await page.locator('label.eq-lost-reason-pill:has(input[data-question-reason-code][value="Q"]) span').click()
            await page.wait_for_function("() => document.querySelector('[data-question-reason-code][value=Q]')?.checked")
            await page.locator('[data-question-reason-note]').fill("Misread the command word.")
            await page.locator("#eqMarkingStatus").select_option("unmarked")
            reason_capture = await page.evaluate("""() => {
              const form = document.querySelector("#eqAttemptForm");
              return {
                checked: [...form.querySelectorAll("[data-question-reason-code]")].filter(input => input.checked).map(input => input.value),
                note: form.querySelector("[data-question-reason-note]")?.value || "",
                formDataCodes: new FormData(form).getAll("questionLostMarkReasonCodes")
              };
            }""")
            assert reason_capture["checked"] == ["Q"], reason_capture
            assert reason_capture["note"] == "Misread the command word.", reason_capture
            assert reason_capture["formDataCodes"] == ["Q"], reason_capture
            await page.locator("#eqAttemptForm").evaluate("(form) => form.requestSubmit()")
            await page.wait_for_function("() => document.querySelector('#eqAttemptHistory')?.textContent.includes('Unmarked')")

            result = await page.evaluate("""async () => {
              const db = await import("/src/db.js");
              const evidence = await import("/src/tools/examQuestionEvidence.js");
              const questions = await db.getAllExamQuestions();
              const attempts = await db.getAllExamQuestionAttempts();
              const markingRevisions = await db.getAllExamQuestionMarkingRevisions();
              const question = questions.find(row => row.prompt === "Explain how active transport uses energy.");
              const attempt = attempts.find(row => row.target?.id === question.id);
              const wholeQuestionAttempt = attempts.find(row => row.target?.id !== question.id);
              let invalidCriterionRejected = false;
              try {
                const invalid = evidence.createExamQuestionAttemptEvidence({
                  attemptId: "invalid-criterion-reference",
                  occurredAt: Date.now(),
                  sessionId: "criterion-validation",
                  questionId: question.id,
                  questionVersion: question.contentVersion,
                  criterionOutcomes: [{ criterionId: "missing-criterion", status: "achieved" }]
                });
                await db.persistExamQuestionAttempt(invalid);
              } catch (error) {
                invalidCriterionRejected = /criterion missing from question version/.test(error.message);
              }
              let staleRevisionRejected = false;
              let wrongDenominatorRejected = false;
              try {
                await db.persistExamQuestionMarkingRevision(evidence.createExamQuestionMarkingRevisionEvidence({
                  revisionId: "stale-marking-revision",
                  occurredAt: Date.now() + 10,
                  questionId: question.id,
                  correctsAttemptId: attempt.id,
                  questionVersion: attempt.questionVersion,
                  revisionNumber: 1,
                  awardedMarks: 1,
                  availableMarks: 2,
                  markingStatus: "self-marked",
                  markingSource: "learner",
                  correctionReason: "Stale correction attempt."
                }));
              } catch (error) {
                staleRevisionRejected = /stale/.test(error.message);
              }
              try {
                await db.persistExamQuestionMarkingRevision(evidence.createExamQuestionMarkingRevisionEvidence({
                  revisionId: "wrong-denominator-marking-revision",
                  occurredAt: Date.now() + 20,
                  questionId: question.id,
                  correctsAttemptId: attempt.id,
                  questionVersion: attempt.questionVersion,
                  revisionNumber: 3,
                  supersedesRevisionId: markingRevisions[1]?.id,
                  awardedMarks: 1,
                  availableMarks: 3,
                  markingStatus: "self-marked",
                  markingSource: "learner",
                  correctionReason: "Invalid denominator."
                }));
              } catch (error) {
                wrongDenominatorRejected = /available-mark denominator/.test(error.message);
              }
              await db.replaceExamQuestionData({ questions, attempts, markingRevisions });
              return {
                question,
                attempt,
                wholeQuestionAttempt,
                markingRevisions,
                attemptCountAfterInvalidWrite: (await db.getAllExamQuestionAttempts()).length,
                revisionCountAfterBackup: (await db.getAllExamQuestionMarkingRevisions()).length,
                invalidCriterionRejected,
                staleRevisionRejected,
                wrongDenominatorRejected,
                historyText: document.getElementById("eqAttemptHistory")?.textContent || "",
                detailText: document.getElementById("eqDetail")?.textContent || ""
              };
            }""")

            assert result["question"]["contentVersion"] == 2, result["question"]
            assert result["question"]["markScheme"] == "ATP is hydrolysed; energy changes carrier protein shape.", result["question"]
            assert result["question"]["contentHistory"][0]["markSchemeCriteria"][0]["text"] == "Identifies ATP hydrolysis.", result["question"]
            assert result["question"]["markSchemeCriteria"][0]["text"] == "Identifies ATP hydrolysis and phosphate release.", result["question"]
            assert result["attempt"]["questionVersion"] == 1, result["attempt"]
            assert result["attempt"]["criterionOutcomes"][0]["status"] == "partial", result["attempt"]
            assert result["attempt"]["criterionOutcomes"][0]["awardedMarks"] == 0.5, result["attempt"]
            assert result["attempt"]["criterionOutcomes"][1]["status"] == "uncertain", result
            assert result["attempt"]["parts"][0]["lostMarkReasonCodes"] == ["K", "M"], result
            assert result["attempt"]["parts"][0]["lostMarkReasonNote"] == "Forgot the unit conversion.", result
            assert result["wholeQuestionAttempt"]["parts"] == [], result
            assert result["wholeQuestionAttempt"]["lostMarkReasonCodes"] == ["Q"], result
            assert result["wholeQuestionAttempt"]["lostMarkReasonNote"] == "Misread the command word.", result["attempt"]
            assert result["attemptCountAfterInvalidWrite"] == 1, result
            assert result["invalidCriterionRejected"], result
            assert len(result["markingRevisions"]) == 2, result
            assert result["markingRevisions"][0]["outcome"]["awardedMarks"] == 1.5, result
            assert result["markingRevisions"][1]["outcome"]["awardedMarks"] == 2, result
            assert result["attempt"]["outcome"]["awardedMarks"] == 1, result
            assert result["attempt"]["outcome"]["markingStatus"] == "self-marked", result
            assert result["revisionCountAfterBackup"] == 2, result
            assert result["staleRevisionRejected"], result
            assert result["wrongDenominatorRejected"], result
            assert "Official scheme confirms the method mark." in result["historyText"], result["historyText"]
            assert "Second review confirms full credit." in result["historyText"], result["historyText"]
            assert "Identifies ATP hydrolysis." in result["historyText"], result["historyText"]
            assert "Identifies ATP hydrolysis and phosphate release." in result["detailText"], result["detailText"]
            print("PAGE ERRORS:", errors)
            print("REQUEST FAILURES:", request_failures)
            print("CONSOLE ERRORS:", console_errors)
            assert not errors, errors
            print("exam_question_mark_scheme_criteria.py: PASS")
        finally:
            await browser.close()
            server.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
