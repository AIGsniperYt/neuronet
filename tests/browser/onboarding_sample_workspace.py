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
    guest_pins = await guest_page.evaluate(
        """async () => (await (await import("/src/db.js")).getPinnedTools()).length"""
    )
    assert guest_pins == 0, guest_pins
    await guest_context.close()
    print("PASS: fresh guest receives optional onboarding and can skip without changing pins")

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
    await page.wait_for_selector(".nn-onboard:not([hidden])", timeout=45_000)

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
    real_outbox_before_sample = await read_store(page, real_database, "syncOutbox")

    # Complete the optional setup and open the sample through the onboarding UI.
    for _ in range(3):
        await page.locator(".nn-onboard [data-next]").click()
    await page.locator(".nn-onboard [data-try-demo]").click()
    await page.wait_for_selector(".nn-demo-banner:not([hidden])", timeout=45_000)

    sample_state = await current_workspace(page)
    assert sample_state["name"] == DEMO_DB, sample_state["name"]
    assert sample_state["accountReady"] is False, sample_state["accountReady"]
    assert any(row.get("id") == "onboarding-demo-task" for row in sample_state["tasks"])
    assert len(sample_state["cards"]) == 3, len(sample_state["cards"])
    assert any(subject.get("name") == "Biology" for subject in sample_state["subjects"])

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
    assert real_outbox_after_sample == real_outbox_before_sample, (
        "sample workspace mutation changed the real account's cloud outbox"
    )
    assert SAMPLE_RECORD_ID not in repr(backend.push_batches), (
        "sample-only record appeared in a cloud push"
    )

    # Reloading while in the sample returns to the original workspace; the
    # separate sample database remains saved for a later visit.
    await page.reload()
    await assert_ready(page, ACCOUNT_ID)
    restored = await current_workspace(page)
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
                  || localStorage.getItem("neuronet:onboarding-demo-seeded:v1") !== "1") {
                await delay(50);
                continue;
              }
              const [rows, cards, tasks] = await Promise.all([
                db.getAllNodes(),
                db.getAllCards(),
                db.getAllTasks()
              ]);
              const cardIds = cards.map(card => card.id).sort();
              const expected = expectedCardIds.slice().sort();
              lastState = {
                name: db.getCurrentDBName(),
                rows,
                cards,
                cardIds,
                tasks
              };
              const complete = expected.every((id, index) => cardIds[index] === id)
                && cardIds.length === expected.length;
              const noSampleEdit = !rows.some(row => row.id === "onboarding-sample-only-record");
              const hasDemoTask = tasks.some(task => task.id === "onboarding-demo-task");
              if (complete && noSampleEdit && hasDemoTask) {
                // Require the expected IDs in a second independent read so a
                // partial seed or a database transition cannot satisfy this.
                await delay(50);
                const cardsAgain = await db.getAllCards();
                const cardIdsAgain = cardsAgain.map(card => card.id).sort();
                if (cardIdsAgain.length === expected.length
                    && expected.every((id, index) => cardIdsAgain[index] === id)) {
                  return {
                    name: db.getCurrentDBName(),
                    cards: cardsAgain,
                    cardIds: cardIdsAgain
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
