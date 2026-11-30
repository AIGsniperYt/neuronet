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

test("legacy account data is copied into its own database before a different account opens", async () => {
  await db.initDB();
  await db.addNode({
    id: "legacy-user-a-record",
    type: "definition",
    text: "Belongs to the original local account",
    subject: "Biology"
  });
  await db.setSyncState("activeAccount", "account-user-a");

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

  await db.switchDBToAccount("account-user-b");
  assert.deepEqual(
    (await db.getAllNodes()).map((record) => record.id),
    ["account-b-record"]
  );
});

test("an unowned legacy workspace is not silently assigned to an account", async () => {
  // The first test left the account-B database active. Open a separate
  // legacy database with no activeAccount marker and verify no implicit claim.
  db.closeDB();
  values.delete("neuronet.active-db-name.v1");
  await db.initDB("neuronet");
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
});

test.after(() => {
  db.closeDB();
});
