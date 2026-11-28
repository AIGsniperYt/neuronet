import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

globalThis.window = {
  DEMO_MODE: true,
  APP_VERSION: "sync-client-test-bootstrap",
  localStorage: {
    getItem() { return null; },
    setItem() {},
    removeItem() {}
  },
  dispatchEvent() {}
};
globalThis.document = {
  dispatchEvent() {}
};

const db = await import("../src/db.js");
const { syncNow } = await import("../src/sync.js");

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
    requests.push({ endpoint, body });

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

  const summary = await syncNow({ id: "mongo-user-test", email: "same@example.test" });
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
