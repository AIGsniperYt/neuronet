from __future__ import annotations

import asyncio
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.async_api import async_playwright, expect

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
            await page.route(
                "**/*",
                lambda route: route.continue_() if "127.0.0.1" in route.request.url else route.abort()
            )
            await page.goto(base_url + "/index.html", wait_until="domcontentloaded")
            await page.wait_for_selector("#toolContainer")

            await page.evaluate("""async () => {
              const db = await import("/src/db.js");
              const model = await import("/src/tools/errorLogModel.js");
              const tool = await import("/src/tools/errorLogTool.js");
              await db.initDB();
              await db.addSubjects([
                { id: "error-log-biology", key: "Biology", name: "Biology", level: "A-level", order: 0 },
                { id: "error-log-chemistry", key: "Chemistry", name: "Chemistry", level: "A-level", order: 1 }
              ]);
              await db.saveTopic({
                id: "error-log-membranes", subjectId: "error-log-biology", title: "Cell membranes"
              });
              const first = model.createErrorLogEntry({
                id: "error-log-browser-memory",
                sourceKind: "memory",
                sourceAttemptId: "memory-attempt-browser",
                sessionId: "memory-session-browser",
                targetKind: "card",
                targetId: "card-browser",
                subjectId: "error-log-biology",
                subjectLabel: "Biology",
                topicIds: ["error-log-membranes"],
                targetLabel: "Active transport",
                categoryCode: "K",
                description: "I forgot the definition.",
                occurredAt: 1000
              });
              const second = model.createErrorLogEntry({
                id: "error-log-browser-exam",
                sourceKind: "exam-question",
                sourceAttemptId: "exam-attempt-browser",
                sessionId: "exam-session-browser",
                targetKind: "exam-question",
                targetId: "question-browser",
                subjectId: "error-log-chemistry",
                subjectLabel: "Chemistry",
                targetLabel: "Bond enthalpy question",
                categoryCode: "M",
                description: "I used the wrong units.",
                occurredAt: 2000
              });
              await db.saveErrorLogEntry(first);
              await db.saveErrorLogEntry(second);
              const response = await fetch("/tools/error-log.html");
              if (!response.ok) throw new Error("Could not load the Error Log screen.");
              document.body.insertAdjacentHTML("beforeend", await response.text());
              window.__openedErrorLogSource = null;
              window.addEventListener("neuronet-open-tool", event => {
                window.__openedErrorLogSource = event.detail;
              });
              await tool.initErrorLogTool({
                getAllErrorLogEntries: db.getAllErrorLogEntries,
                saveErrorLogEntry: db.saveErrorLogEntry,
                deleteErrorLogEntry: db.deleteErrorLogEntry,
                getAllSubjects: db.getAllSubjects,
                getAllTopics: db.getAllTopics,
                dialog: { confirm: async () => true }
              });
            }""")

            await expect(page.locator("[data-entry-id]")).to_have_count(2)
            await page.locator("#errorLogSubjectFilter").select_option("error-log-biology")
            await expect(page.locator("[data-entry-id]")).to_have_count(1)
            await expect(page.locator("#errorLogList")).to_contain_text("I forgot the definition.")
            await expect(page.locator("#errorLogEditor")).to_contain_text("Active transport")
            await expect(page.locator("#errorLogEditor")).to_contain_text("Cell membranes")

            await page.locator("#errorLogCategoryFilter").select_option("K")
            await expect(page.locator("[data-entry-id]")).to_have_count(1)
            await page.locator("#errorLogCategoryFilter").select_option("")

            await page.locator('[data-entry-id="error-log-browser-memory"]').click()
            await page.locator('#errorLogEditForm [name="categoryCode"]').select_option("C")
            await page.locator('#errorLogEditForm [name="description"]').fill("I misunderstood how the protein works.")
            await page.locator('#errorLogEditForm [name="notes"]').fill("Review the movement against the gradient.")
            await page.locator('#errorLogEditForm button[type="submit"]').click()
            await expect(page.locator("#errorLogStatus")).to_contain_text("Changes saved.")
            await expect(page.locator("#errorLogList")).to_contain_text("I misunderstood how the protein works.")
            await expect(page.locator("#errorLogEditor")).to_contain_text("C — Misunderstood concept")

            await page.locator("[data-open-source]").click()
            source = await page.evaluate("() => window.__openedErrorLogSource")
            assert source["tool"] == "memory", source
            assert source["cardId"] == "card-browser", source
            assert source["sessionId"] == "memory-session-browser", source

            await page.locator("[data-delete-entry]").click()
            await expect(page.locator("#errorLogStatus")).to_contain_text("Entry deleted.")
            await expect(page.locator('[data-entry-id="error-log-browser-memory"]')).to_have_count(0)
            remaining = await page.evaluate("""async () => {
              const db = await import("/src/db.js");
              return await db.getAllErrorLogEntries();
            }""")
            assert len(remaining) == 1 and remaining[0]["id"] == "error-log-browser-exam", remaining
            assert not errors, errors
            print("error_log.py: PASS")
        finally:
            await browser.close()
            server.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
