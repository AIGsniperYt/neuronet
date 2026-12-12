import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const syncEvents = [];
const storageValues = new Map();
globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "sync-client-test-bootstrap",
  currentUser: null,
  localStorage: {
    getItem(key) { return storageValues.get(key) ?? null; },
    setItem(key, value) { storageValues.set(key, String(value)); },
    removeItem(key) { storageValues.delete(key); }
  },
  dispatchEvent(event) {
    if (event?.type === "neuronet-sync-status") syncEvents.push(event.detail);
  }
};
globalThis.document = {
  dispatchEvent() {}
};

const db = await import("../src/db.js");
const auth = await import("../src/auth.js");
const { syncNow, getCurrentSyncStatus } = await import("../src/sync.js");
const TEST_TOKEN = "T".repeat(43);
auth.saveAuthToken(TEST_TOKEN);

function verifiedUser(id) {
  const user = { id, email: "same@example.test" };
  auth.rememberVerifiedAuthSession(user, TEST_TOKEN);
  window.currentUser = user;
  return user;
}

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

async function openIsolatedDatabase(version) {
  window.APP_VERSION = version;
  await db.initDB();
}

function mockCloud({ recordCount, revision, changes = [] }) {
  const requests = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/health")) {
      return jsonResponse({
        service: "neuronet-backend",
        status: "ok",
        database: "connected"
      });
    }

    const endpoint = url.split("/api/sync/")[1];
    const body = JSON.parse(init.body || "{}");
    requests.push({ endpoint, body, authorization: init.headers?.Authorization || "" });

    if (endpoint === "bootstrap") {
      return jsonResponse({ recordCount, revision, baselineRevision: 0 });
    }
    if (endpoint === "pull") {
      const page = changes.filter((change) => change.revision > body.cursor);
      return jsonResponse({
        changes: page,
        nextCursor: page.length ? page[page.length - 1].revision : body.cursor,
        revision,
        baselineRevision: 0,
        hasMore: false
      });
    }
    if (endpoint === "push") {
      return jsonResponse({
        results: (body.operations || []).map((operation) => ({
          operationId: operation.operationId,
          status: "applied",
          version: 1,
          revision: revision + 1
        }))
      });
    }
    throw new Error("Unexpected sync endpoint: " + endpoint);
  };
  return requests;
}

test("a fresh device restores cloud records through bootstrap and pull", async () => {
  await openIsolatedDatabase("sync-client-pull-success");
  const remoteRecord = {
    id: "cloud-first-record",
    type: "definition",
    text: "Downloaded from the cloud",
    subject: "Biology"
  };
  const requests = mockCloud({
    recordCount: 1,
    revision: 1,
    changes: [{
      revision: 1,
      collection: "nodes",
      recordId: remoteRecord.id,
      version: 1,
      operationId: "cloud-operation-1",
      type: "upsert",
      payload: remoteRecord,
      changedAt: Date.now()
    }]
  });

  const summary = await syncNow(verifiedUser("mongo-user-test"));
  const localNodes = await db.getAllNodes();

  assert.deepEqual(localNodes, [remoteRecord]);
  assert.equal(summary.pulled, 1);
  assert.equal(summary.pushed, 0);
  assert.equal(summary.cloudRecordCount, 1);
  assert.equal(summary.localRecordCount, 1);
  assert.equal(summary.pullCursor, 1);
  assert.ok(requests.some((request) => request.endpoint === "pull" && request.body.cursor === 0));
});

test("a blank device refuses to report success when cloud records have no pull history", async () => {
  await openIsolatedDatabase("sync-client-pull-missing-history");
  const requests = mockCloud({
    recordCount: 1,
    revision: 0,
    changes: []
  });

  await assert.rejects(
    syncNow({ id: "mongo-user-test", email: "same@example.test" }),
    /cloud account contains 1 records, but this device received none/i
  );

  assert.equal((await db.getAllNodes()).length, 0);
  assert.ok(requests.some((request) => request.endpoint === "pull" && request.body.cursor === 0));
});


test("first-time local outbox sync publishes upload progress before the request completes", async () => {
  await openIsolatedDatabase("sync-client-upload-progress");
  await db.addNode({
    id: "local-first-sync-record",
    type: "definition",
    text: "A newly created local record",
    subject: "Biology"
  });

  syncEvents.length = 0;
  mockCloud({ recordCount: 0, revision: 0 });
  const cloudFetch = globalThis.fetch;
  let releasePush;
  let markPushStarted;
  const pushStarted = new Promise((resolve) => { markPushStarted = resolve; });

  globalThis.fetch = async (input, init = {}) => {
    if (String(input).endsWith("/api/sync/push")) {
      const status = getCurrentSyncStatus();
      assert.equal(status?.status, "syncing");
      assert.equal(status?.phase, "uploading");
      assert.equal(status?.completed, 0);
      assert.equal(status?.uploading?.length, 1);
      markPushStarted();
      await new Promise((resolve) => { releasePush = resolve; });
    }
    return cloudFetch(input, init);
  };

  const syncPromise = syncNow(verifiedUser("mongo-user-upload-progress"));
  await pushStarted;

  // The UI can be opened during this wait and still recover the active phase.
  assert.equal(getCurrentSyncStatus()?.phase, "uploading");
  assert.ok(syncEvents.some((event) =>
    event.status === "syncing" &&
    event.phase === "uploading" &&
    event.completed === 0
  ));

  releasePush();
  const summary = await syncPromise;
  assert.equal(summary.pushed, 1);
  assert.equal(summary.pending, 0);
  assert.equal(getCurrentSyncStatus(), null);
});


test("a hard-refresh orphaned IndexedDB lease does not block a new browser-owned sync", async () => {
  await openIsolatedDatabase("sync-client-orphaned-lock");
  assert.equal(await db.acquireSyncLock("terminated-page-owner"), true);

  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      onLine: true,
      locks: {
        request: async (_name, options, callback) => {
          assert.equal(options.mode, "exclusive");
          assert.equal(options.ifAvailable, true);
          // This test grants the browser lock to the refreshed page.
          return callback({ name: _name });
        }
      }
    }
  });

  try {
    mockCloud({ recordCount: 0, revision: 0 });
    const summary = await syncNow(verifiedUser("mongo-user-orphaned-lock"));
    assert.equal(summary.busy, undefined);
    assert.equal(summary.pending, 0);
    assert.equal(await db.renewSyncLock("terminated-page-owner"), false);
    assert.equal(await db.getSyncState("syncLock"), null);
  } finally {
    if (previousNavigator) {
      Object.defineProperty(globalThis, "navigator", previousNavigator);
    } else {
      delete globalThis.navigator;
    }
  }
});


test("an in-flight sync never switches to a token written by another tab", async () => {
  await openIsolatedDatabase("sync-client-account-token-switch");
  const user = verifiedUser("mongo-user-session-a");
  let releaseBootstrap;
  let markBootstrapStarted;
  const bootstrapStarted = new Promise((resolve) => { markBootstrapStarted = resolve; });
  const requests = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.endsWith("/health")) {
      return jsonResponse({ service: "neuronet-backend", status: "ok", database: "connected" });
    }
    const endpoint = url.split("/api/sync/")[1];
    requests.push({ endpoint, authorization: init.headers?.Authorization || "" });
    if (endpoint === "bootstrap") {
      markBootstrapStarted();
      await new Promise((resolve) => { releaseBootstrap = resolve; });
      return jsonResponse({ recordCount: 0, revision: 0, baselineRevision: 0 });
    }
    throw new Error("No further sync request should be sent after the session changes.");
  };

  const pendingSync = syncNow(user);
  await bootstrapStarted;
  storageValues.set(auth.AUTH_TOKEN_KEY, "B".repeat(43));
  releaseBootstrap();

  await assert.rejects(pendingSync, /session changed in another tab/i);
  assert.deepEqual(
    requests.map((request) => request.authorization),
    [`Bearer ${TEST_TOKEN}`]
  );

  // Restore the fixture session for any later tests sharing this module.
  storageValues.set(auth.AUTH_TOKEN_KEY, TEST_TOKEN);
  verifiedUser("mongo-user-session-a");
});
