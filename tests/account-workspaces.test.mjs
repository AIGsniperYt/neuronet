import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const values = new Map();
globalThis.window = {
  DEMO_MODE: false,
  APP_VERSION: "account-workspace-test",
  localStorage: {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  }
};
globalThis.document = { dispatchEvent() {} };

const db = await import("../src/db.js?account-workspace-test");

test("hasCurrentWorkspaceData distinguishes empty workspaces from stored records", async () => {
  db.closeDB();
  await db.initDB("neuronet-has-data-test");
  assert.equal(await db.hasCurrentWorkspaceData(), false);

  // Account metadata alone is not user data and must not trigger a claim prompt.
  await db.setSyncState("activeAccount", "account-user-check");
  assert.equal(await db.hasCurrentWorkspaceData(), false);

  await db.addNode({
    id: "has-data-check-record",
    type: "definition",
    text: "A real local record",
    subject: "Biology"
  });
  assert.equal(await db.hasCurrentWorkspaceData(), true);
  db.closeDB();
});

test("legacy account data is copied into its own database before a different account opens", async () => {
  await db.initDB();
  await db.addNode({
    id: "legacy-user-a-record",
    type: "definition",
    text: "Belongs to the original local account",
    subject: "Biology"
  });
  await db.setSyncState("activeAccount", "account-user-a");
  await db.setSyncState("syncLock", { owner: "old-tab", expiresAt: Date.now() + 60000 });

  const switched = await db.switchDBToAccount("account-user-b");
  assert.equal(switched.changed, true);
  assert.equal(switched.migrated, true);
  assert.equal(switched.migrationSource, "neuronet");
  assert.equal(db.getCurrentDBName(), "neuronet-account-account-user-b");
  assert.deepEqual(await db.getAllNodes(), []);

  await db.addNode({
    id: "account-b-record",
    type: "definition",
    text: "Belongs only to account B",
    subject: "Chemistry"
  });

  await db.switchDBToAccount("account-user-a");
  assert.equal(db.getCurrentDBName(), "neuronet-account-account-user-a");
  assert.deepEqual(
    (await db.getAllNodes()).map((record) => record.id),
    ["legacy-user-a-record"]
  );
  assert.equal(await db.getSyncState("syncLock"), null);

  await db.switchDBToAccount("account-user-b");
  assert.deepEqual(
    (await db.getAllNodes()).map((record) => record.id),
    ["account-b-record"]
  );

  await db.switchDBToAccount("account-user-a");
  const cleanup = await db.deleteCurrentAccountDatabase("account-user-a");
  assert.equal(cleanup.deleted, "neuronet-account-account-user-a");
  assert.equal(db.getCurrentDBName(), "neuronet-guest-local");
  assert.deepEqual(await db.getAllNodes(), []);

  db.closeDB();
  await db.initDB("neuronet");
  assert.deepEqual(await db.getAllNodes(), []);
  db.closeDB();
});

test("an unowned local workspace is not silently assigned to an account", async () => {
  db.closeDB();
  await db.initDB("neuronet-unclaimed-test");
  await db.addNode({
    id: "unclaimed-local-record",
    type: "definition",
    text: "Must remain unclaimed",
    subject: "Physics"
  });

  const switched = await db.switchDBToAccount("account-user-c", {
    claimCurrentWorkspace: false
  });
  assert.equal(switched.migrated, false);
  assert.equal(db.getCurrentDBName(), "neuronet-account-account-user-c");
  assert.deepEqual(await db.getAllNodes(), []);

  db.closeDB();
  await db.initDB("neuronet-unclaimed-test");
  assert.deepEqual(
    (await db.getAllNodes()).map((record) => record.id),
    ["unclaimed-local-record"]
  );

  const claimed = await db.switchDBToAccount("account-user-c", {
    claimCurrentWorkspace: true
  });
  assert.equal(claimed.migrated, true);
  assert.deepEqual(
    (await db.getAllNodes()).map((record) => record.id),
    ["unclaimed-local-record"]
  );

  db.closeDB();
  await db.initDB("neuronet-unclaimed-test");
  assert.deepEqual(
    (await db.getAllNodes()).map((record) => record.id),
    ["unclaimed-local-record"]
  );
  db.closeDB();
});



test("guest cleanup deletes only the selected account database and opens a blank guest workspace", async () => {
  await db.initDB("neuronet-account-account-user-d");
  await db.setSyncState("activeAccount", "account-user-d");
  await db.addNode({
    id: "guest-cleanup-record",
    type: "definition",
    text: "This account's local data should be removed",
    subject: "Biology"
  });
  values.set("neuronet.device-id.v1", "123e4567-e89b-42d3-a456-426614174000");

  const result = await db.deleteCurrentAccountDatabase("account-user-d");
  assert.equal(result.deleted, "neuronet-account-account-user-d");
  assert.equal(db.getCurrentDBName(), "neuronet-guest-123e4567-e89b-42d3-a456-426614174000");
  assert.deepEqual(await db.getAllNodes(), []);

  db.closeDB();
  await db.initDB("neuronet-account-account-user-d");
  assert.deepEqual(await db.getAllNodes(), []);
  db.closeDB();

  await db.initDB("neuronet-account-account-user-b");
  assert.deepEqual(
    (await db.getAllNodes()).map((record) => record.id),
    ["account-b-record"]
  );
  db.closeDB();
});

test.after(() => {
  db.closeDB();
});
