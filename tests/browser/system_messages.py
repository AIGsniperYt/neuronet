from __future__ import annotations

import asyncio

from playwright.async_api import async_playwright, expect

from account_lifecycle import (
    BackendMock,
    TOKEN_A,
    assert_ready,
    configure_context,
    open_tool,
    seed_account,
    start_static_server,
)

ACCOUNT_ID = "browser-system-messages"


async def test_topic_first_scheduler_guidance(browser, base_url):
    backend = BackendMock({
        TOKEN_A: {
            "id": ACCOUNT_ID,
            "email": "system-messages@example.test",
            "name": "System Message Test",
            "picture": ""
        }
    })
    context = await browser.new_context()
    await configure_context(context, backend)
    page = await context.new_page()
    browser_errors = []
    page.on("pageerror", lambda error: browser_errors.append(str(error)))

    await seed_account(page, base_url, ACCOUNT_ID, TOKEN_A, records=[])
    await page.goto(base_url + "/")
    await assert_ready(page, ACCOUNT_ID)

    await page.evaluate(
        """async () => {
          const db = await import("/src/db.js");
          await db.addSubject({ name: "Biology", level: "A-level" });
        }"""
    )
    await open_tool(page, "scheduler")
    await page.locator("#schedulerTopicsPanel").wait_for(state="visible", timeout=20_000)
    message = page.locator("#nnSystemMessageRoot .nn-system-message")
    await expect(message).to_be_visible(timeout=15_000)
    await expect(message).to_contain_text("Start with a topic")
    await expect(message).to_contain_text("no flashcards or exam questions needed")

    # This is an independent, fixed bottom-right layer, not an ordinary toast.
    layout = await page.evaluate(
        """() => {
          const system = document.getElementById("nnSystemMessageRoot");
          const toast = document.getElementById("nnToastRoot");
          const style = getComputedStyle(system);
          return {
            separate: system !== toast,
            position: style.position,
            right: style.right,
            newestAtBottom: style.flexDirection === "column"
          };
        }"""
    )
    assert layout["separate"] is True, layout
    assert layout["position"] == "fixed", layout
    assert layout["right"] != "auto", layout
    assert layout["newestAtBottom"] is True, layout

    # The action takes the learner directly to the relevant form field.
    await message.locator(".nn-system-message-action").click()
    await expect(page.locator("#schedulerTopicTitle")).to_be_focused(timeout=10_000)
    await expect(page.locator("#nnSystemMessageRoot .nn-system-message")).to_have_count(0)

    # Explicit dismissal persists for this workspace, including after reload.
    await page.reload()
    await assert_ready(page, ACCOUNT_ID)
    await open_tool(page, "scheduler")
    await page.locator("#schedulerTopicsPanel").wait_for(state="visible", timeout=20_000)
    await expect(page.locator("#nnSystemMessageRoot .nn-system-message")).to_have_count(0)

    # Pause and disable controls are available on the message itself, with
    # visible recovery actions so the learner is never locked out of guidance.
    await page.evaluate(
        """() => window.neuronetSystemMessages.publish({
          id: "system-message-pause-control-test",
          source: "browser-controls",
          title: "A temporary guidance prompt",
          body: "This message is only present to exercise the pause control.",
          cooldownMs: 0,
          ttlMs: 60000
        })"""
    )
    control = page.locator("#nnSystemMessageRoot .nn-system-message").first
    await control.locator(".nn-system-message-settings summary").click()
    await control.get_by_role("button", name="Pause for 1 hour").click()
    status = page.locator("#nnSystemMessageRoot .nn-system-message-status")
    await expect(status).to_contain_text("paused")
    await status.get_by_role("button", name="Resume now").click()
    await expect(status).to_have_count(0)

    # The paused banner must clear itself when the pause expires, without
    # requiring a manual resume or another message to trigger a render.
    pause_expiry = await page.evaluate("""async () => {
      const { createSystemMessages } = await import("/src/systemMessages.js");
      const root = document.createElement("div");
      document.body.appendChild(root);
      let clock = 1000;
      let nextTimer = 1;
      const timers = new Map();
      const originalSetTimeout = globalThis.setTimeout;
      const originalClearTimeout = globalThis.clearTimeout;
      globalThis.setTimeout = (callback, delay) => {
        const id = nextTimer++;
        timers.set(id, { callback, delay });
        return id;
      };
      globalThis.clearTimeout = id => timers.delete(id);
      try {
        const controller = createSystemMessages({
          root,
          getScope: () => "browser-pause-expiry",
          storage: null,
          now: () => clock
        });
        controller.pauseFor(60000);
        const shownWhilePaused = root.textContent.includes("System guidance is paused.");
        const timer = [...timers.values()][0];
        clock += 60000;
        timer.callback();
        const clearedAutomatically = !root.textContent.includes("System guidance is paused.");
        controller.destroy();
        return { shownWhilePaused, clearedAutomatically, scheduledDelay: timer.delay };
      } finally {
        globalThis.setTimeout = originalSetTimeout;
        globalThis.clearTimeout = originalClearTimeout;
        root.remove();
      }
    }""")
    assert pause_expiry["shownWhilePaused"] is True, pause_expiry
    assert pause_expiry["clearedAutomatically"] is True, pause_expiry
    assert pause_expiry["scheduledDelay"] == 60000, pause_expiry

    await page.evaluate(
        """() => window.neuronetSystemMessages.publish({
          id: "system-message-disable-control-test",
          source: "browser-disable-controls",
          title: "A second guidance prompt",
          body: "This message is only present to exercise the disable control.",
          cooldownMs: 0,
          ttlMs: 60000
        })"""
    )
    control = page.locator("#nnSystemMessageRoot .nn-system-message").first
    await control.locator(".nn-system-message-settings summary").click()
    await control.get_by_role("button", name="Turn off guidance").click()
    status = page.locator("#nnSystemMessageRoot .nn-system-message-status")
    await expect(status).to_contain_text("off")
    await status.get_by_role("button", name="Turn on").click()
    await expect(status).to_have_count(0)

    # Message copy is inserted as text, never interpreted as HTML.
    await page.evaluate(
        """() => window.neuronetSystemMessages.publish({
          id: "system-message-literal-copy-test",
          source: "browser-literal-copy",
          title: "Literal copy",
          body: "<img id='message-html-injection' src=x>",
          cooldownMs: 0,
          ttlMs: 60000
        })"""
    )
    literal = page.locator("#nnSystemMessageRoot .nn-system-message").first
    await expect(literal.locator(".nn-system-message-body")).to_have_text(
        "<img id='message-html-injection' src=x>"
    )
    assert await page.locator("#nnSystemMessageRoot #message-html-injection").count() == 0

    # Exercise the actual renderer with an isolated test scope and generous
    # test-only rate limits: four cards maximum, newest last, and priority
    # replacement rather than an accumulating backlog.
    stack_result = await page.evaluate(
        """async () => {
          const { createSystemMessages } = await import("/src/systemMessages.js");
          const root = document.createElement("div");
          root.id = "system-message-stack-test";
          document.body.appendChild(root);
          const stack = createSystemMessages({
            root,
            getScope: () => "browser-stack-policy",
            storage: localStorage,
            maxPerHour: 20,
            maxPerSourcePerHour: 20
          });
          const results = [];
          for (let i = 1; i <= 4; i += 1) {
            results.push(stack.publish({
              id: "stack-" + i,
              source: "stack-source-" + i,
              title: "Stack " + i,
              body: "Older low-priority message " + i,
              priority: 1,
              cooldownMs: i === 2 ? 60000 : 0,
              ttlMs: 60000
            }));
          }
          const suppressed = stack.publish({
            id: "stack-low",
            source: "stack-source-low",
            title: "Low priority",
            body: "This should not displace a message.",
            priority: 1,
            cooldownMs: 0
          });
          const replacement = stack.publish({
            id: "stack-high",
            source: "stack-source-high",
            title: "High priority",
            body: "This should replace the oldest low-priority message.",
            priority: 5,
            cooldownMs: 0,
            ttlMs: 60000
          });
          const refreshFirst = stack.publish({
            id: "stack-2",
            source: "stack-source-2",
            title: "Updated stack copy",
            body: "This is the refreshed version of the same message ID.",
            priority: 1,
            cooldownMs: 60000,
            ttlMs: 60000
          });
          const ids = [...root.querySelectorAll(".nn-system-message")]
            .map(card => card.dataset.systemMessageId);
          const firstBody = root.querySelector('[data-system-message-id="stack-2"] .nn-system-message-body')?.textContent;
          const count = ids.length;
          stack.destroy();
          root.remove();
          return { results, suppressed, replacement, refreshFirst, firstBody, ids, count };
        }"""
    )
    assert all(result["shown"] for result in stack_result["results"]), stack_result
    assert stack_result["suppressed"]["shown"] is False, stack_result
    assert stack_result["replacement"]["shown"] is True, stack_result
    assert stack_result["replacement"]["evictedId"] == "stack-1", stack_result
    assert stack_result["count"] == 4, stack_result
    assert stack_result["refreshFirst"]["shown"] is True, stack_result
    assert stack_result["refreshFirst"]["updated"] is True, stack_result
    assert stack_result["firstBody"] == "This is the refreshed version of the same message ID.", stack_result
    assert stack_result["ids"] == ["stack-3", "stack-4", "stack-high", "stack-2"], stack_result

    assert not browser_errors, browser_errors
    await context.close()
    print("PASS: Scheduler contextual message is evidence-based, actionable and workspace-scoped")
    print("PASS: system messages are separate from toasts and anchored bottom-right with newest at bottom")
    print("PASS: pause/resume, disable/enable and persistent dismissal work")
    print("PASS: plain-text rendering prevents HTML injection")
    print("PASS: stack remains capped at four and only higher priority can evict an older message")


async def main():
    server, base_url = start_static_server()
    try:
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(headless=True)
            try:
                await test_topic_first_scheduler_guidance(browser, base_url)
            finally:
                await browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == "__main__":
    asyncio.run(main())
