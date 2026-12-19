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
    server = ThreadingHTTPServer(
        ("127.0.0.1", 0),
        partial(QuietHandler, directory=str(ROOT))
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_port}"


async def main():
    server, base_url = start_server()
    errors = []
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        page = await browser.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        try:
            await page.route("**/*", lambda route: route.continue_() if "127.0.0.1" in route.request.url else route.abort())
            await page.goto(base_url + "/index.html", wait_until="domcontentloaded")
            await page.wait_for_selector("#toolContainer")

            await page.evaluate("""async () => {
              const db = await import("/src/db.js");
              const evidence = await import("/src/tools/examQuestionEvidence.js");
              await db.initDB();
              await db.addSubjects([
                { id: "biology", key: "Biology", name: "Biology", level: "A-level", order: 0 }
              ]);
              await db.saveTopic({ id: "membranes", subjectId: "biology", title: "Membranes" });
              await db.saveTopic({ id: "transport", subjectId: "biology", title: "Transport" });

              const questions = [
                { id: "tracker-q1", prompt: "Explain active transport", totalMarks: 4,
                  parts: [{ id: "part-a", label: "(a)", prompt: "Explain", marks: 4, markScheme: "", topicIds: [], skillIds: [] }],
                  markSchemeCriteria: [
                    { id: "mechanism", text: "Identifies the transport protein", marks: 1, category: "knowledge" },
                    { id: "energy", text: "Explains ATP use", marks: 1, category: "application" }
                  ],
                  context: { subjectId: "biology", topicIds: ["membranes", "transport"], questionNumber: "1" },
                  status: "active", createdAt: 1000, updatedAt: 1000 },
                { id: "tracker-q2", prompt: "Describe osmosis", totalMarks: 4,
                  context: { subjectId: "biology", topicIds: ["membranes"], questionNumber: "2" },
                  status: "active", createdAt: 1000, updatedAt: 1000 },
                { id: "tracker-q3", prompt: "Explain diffusion", totalMarks: 3,
                  context: { subjectId: "biology", topicIds: ["membranes"], questionNumber: "3" },
                  status: "active", createdAt: 1000, updatedAt: 1000 },
                { id: "tracker-q4", prompt: "Archived question", totalMarks: 2,
                  context: { subjectId: "biology", topicIds: ["membranes"], questionNumber: "4" },
                  status: "archived", createdAt: 1000, updatedAt: 1000 }
              ];
              const attempts = [
                evidence.createExamQuestionAttemptEvidence({
                  attemptId: "tracker-a1", occurredAt: 2000, sessionId: "session-1",
                  questionId: "tracker-q1", awardedMarks: 2, availableMarks: 4,
                  markingStatus: "self-marked", markingSource: "learner",
                  answeringTimeMs: 60000,
                  criterionOutcomes: [
                    { criterionId: "mechanism", status: "achieved", awardedMarks: 1, availableMarks: 1 },
                    { criterionId: "energy", status: "missed" }
                  ],
                  parts: [{ partId: "part-a", awardedMarks: 2, availableMarks: 4, lostMarkReasonCodes: ["K", "M"], lostMarkReasonNote: "Unit conversion." }],
                  context: { subjectId: "biology", topicIds: ["membranes", "transport"] }
                }),
                evidence.createExamQuestionAttemptEvidence({
                  attemptId: "tracker-a2", occurredAt: 3000, sessionId: "session-2",
                  questionId: "tracker-q1", awardedMarks: 3, availableMarks: 4,
                  markingStatus: "self-marked", markingSource: "learner",
                  context: { subjectId: "biology", topicIds: ["membranes", "transport"] }
                }),
                evidence.createExamQuestionAttemptEvidence({
                  attemptId: "tracker-a3", occurredAt: 4000, sessionId: "session-3",
                  questionId: "tracker-q1", markingStatus: "unmarked",
                  context: { subjectId: "biology", topicIds: ["membranes", "transport"] }
                }),
                evidence.createExamQuestionAttemptEvidence({
                  attemptId: "tracker-a4", occurredAt: 2500, sessionId: "session-4",
                  questionId: "tracker-q2", awardedMarks: 0, availableMarks: 0,
                  markingStatus: "self-marked", markingSource: "learner",
                  context: { subjectId: "biology", topicIds: ["membranes"] }
                }),
                evidence.createExamQuestionAttemptEvidence({
                  attemptId: "tracker-a5", occurredAt: 3500, sessionId: "session-5",
                  questionId: "tracker-q4", awardedMarks: 2, availableMarks: 2,
                  markingStatus: "self-marked", markingSource: "learner",
                  context: { subjectId: "biology", topicIds: ["membranes"] }
                })
              ];
              const markingRevisions = [
                evidence.createExamQuestionMarkingRevisionEvidence({
                  revisionId: "tracker-a1-revision-1",
                  occurredAt: 5000,
                  questionId: "tracker-q1",
                  correctsAttemptId: "tracker-a1",
                  questionVersion: 1,
                  revisionNumber: 1,
                  awardedMarks: 4,
                  availableMarks: 4,
                  markingStatus: "self-marked",
                  markingSource: "official-mark-scheme",
                  correctionReason: "Rechecked the official mark scheme."
                })
              ];
              await db.replaceExamQuestionData({ questions, attempts, markingRevisions });

              const { initTrackerTool } = await import("/src/tools/trackerTool.js");
              const container = document.getElementById("toolContainer");
              container.innerHTML = await fetch("/tools/tracker.html").then(response => response.text());
              window.__trackerController = initTrackerTool({
                getAllNodes: db.getAllNodes,
                addNode: db.addNode,
                addNodes: db.addNodes,
                deleteNode: db.deleteNode,
                getSubjects: db.getSubjects,
                setSubjectLevel: db.setSubjectLevel,
                getAllExamQuestions: db.getAllExamQuestions,
                getAllExamQuestionAttempts: db.getAllExamQuestionAttempts,
                getAllExamQuestionMarkingRevisions: db.getAllExamQuestionMarkingRevisions,
                escapeHtml: value => String(value ?? "").replace(/[&<>"']/g, character =>
                  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]),
                activityToast: () => {}
              }, { onload: promise => { window.__trackerReady = promise; } });
              await window.__trackerReady;
            }""")

            await page.locator("#trackerStatsBtn").dispatch_event("click")
            await page.wait_for_function(
                "() => document.querySelector('#trackerQuestionOverview')?.textContent.includes('2 / 3')"
            )

            overview = await page.locator("#trackerQuestionOverview").inner_text()
            subjects = (await page.locator("#trackerQuestionSubjects").inner_text()).lower()
            topics = (await page.locator("#trackerQuestionTopics").inner_text()).lower()
            questions = await page.locator("#trackerQuestionRows").inner_text()
            criteria = await page.locator("#trackerQuestionCriteria").inner_text()
            lost_reasons = await page.locator("#trackerQuestionLostReasons").inner_text()
            lost_reason_summary = await page.locator("#trackerQuestionLostReasonSummary").inner_text()

            assert "2 / 3 (67%)" in overview, overview
            assert "4" in overview, overview
            assert "Corrected attempts" in overview, overview
            assert "1" in overview, overview
            assert "7/8" in overview, overview
            assert "biology" in subjects, subjects
            assert "membranes" in topics, topics
            assert "Q1" in questions and "4/4" in questions and "was 2/4" in questions, questions
            assert "corrected #1" in questions, questions
            assert "Unmarked" in questions, questions
            assert "Archived question" not in questions, questions
            assert "Identifies the transport protein" in criteria, criteria
            assert "Explains ATP use" in criteria, criteria
            assert "Achieved" in criteria and "Missed" in criteria, criteria
            assert "Calculation, units or conversions" in lost_reasons, lost_reasons
            assert "Knowledge gap" in lost_reasons, lost_reasons
            assert "Selections" in lost_reasons, lost_reasons
            assert "Calculation, units or conversions" in lost_reason_summary, lost_reason_summary
            assert "Knowledge gap" in lost_reason_summary, lost_reason_summary
            assert not errors, errors

            print("tracker_question_analytics.py: PASS")
        finally:
            await browser.close()
            server.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
