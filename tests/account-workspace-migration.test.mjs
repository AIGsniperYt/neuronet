import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";

const values = new Map();
globalThis.window = {
  DEMO_MODE: false,
  APP_VERSION: "account-workspace-migration-tests",
  localStorage: {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  }
};

const db = await import("../src/db.js?account-workspace-migration-tests");

async function putNode(databaseName, id, text) {
  const connection = await db.initDB(databaseName);
  await new Promise((resolve, reject) => {
    const tx = connection.transaction("nodes", "readwrite");
    tx.objectStore("nodes").put({
      id,
      type: "definition",
      text,
      subject: "Biology"
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Node write aborted."));
  });
}

async function deleteDatabase(name) {
  db.closeDB();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Test database deletion was blocked."));
  });
}

test("linking refuses a populated account workspace and preserves both datasets", async () => {
  const accountId = "occupied-destination-test";
  const targetName = db.getAccountDatabaseName(accountId);
  const sourceName = "neuronet-unlinked-source-occupied-test";

  try {
    await putNode(sourceName, "source-record", "Unlinked source data");
    await putNode(targetName, "existing-account-record", "Existing account data");
    await db.initDB(sourceName);

    await assert.rejects(
      db.switchDBToAccount(accountId, { claimCurrentWorkspace: true }),
      /already contains local data/i
    );

    assert.equal(db.getCurrentDBName(), sourceName);
    assert.equal(
      (await db.getAllNodes()).find((row) => row.id === "source-record")?.text,
      "Unlinked source data"
    );

    await db.initDB(targetName);
    assert.equal(
      (await db.getAllNodes()).find((row) => row.id === "existing-account-record")?.text,
      "Existing account data"
    );
    assert.equal(await db.getSyncState("activeAccount"), null);
    assert.equal(await db.getSyncState("legacyMigrationSource"), null);
  } finally {
    await deleteDatabase(sourceName);
    await deleteDatabase(targetName);
  }
});

test("linking copies data and commits ownership markers atomically", async () => {
  const accountId = "fresh-destination-test";
  const targetName = db.getAccountDatabaseName(accountId);
  const sourceName = "neuronet-unlinked-source-fresh-test";

  try {
    await putNode(sourceName, "local-record", "Data to link");
    await db.initDB(sourceName);

    const result = await db.switchDBToAccount(accountId, { claimCurrentWorkspace: true });
    assert.equal(result.migrated, true);
    assert.equal(result.migrationSource, sourceName);
    assert.equal(db.getCurrentDBName(), targetName);
    assert.equal(
      (await db.getAllNodes()).find((row) => row.id === "local-record")?.text,
      "Data to link"
    );
    assert.equal(await db.getSyncState("activeAccount"), accountId);
    assert.equal(await db.getSyncState("legacyMigrationSource"), sourceName);
    assert.ok(await db.getSyncState("legacyMigrationCompletedAt"));

    // A retry sees the durable completion marker instead of copying over
    // an already-populated destination or creating an ambiguous migration.
    await db.initDB(sourceName);
    const retry = await db.switchDBToAccount(accountId, { claimCurrentWorkspace: true });
    assert.equal(retry.migrated, true);
    assert.equal(retry.migrationSource, sourceName);
    assert.equal(
      (await db.getAllNodes()).filter((row) => row.id === "local-record").length,
      1
    );
    assert.equal(await db.getSyncState("activeAccount"), accountId);
  } finally {
    await deleteDatabase(sourceName);
    await deleteDatabase(targetName);
  }
});


test("a session invalidated during migration cannot select the new workspace", async () => {
  const accountId = "stale-session-migration-test";
  const targetName = db.getAccountDatabaseName(accountId);
  const sourceName = "neuronet-unlinked-source-stale-session-test";

  try {
    await putNode(sourceName, "source-record", "Keep source workspace active");
    await db.initDB(sourceName);
    values.set(db.ACTIVE_DB_NAME_KEY, sourceName);

    let checks = 0;
    await assert.rejects(
      db.switchDBToAccount(accountId, {
        claimCurrentWorkspace: true,
        assertSessionCurrent() {
          checks += 1;
          if (checks === 3) throw new Error("session changed during account switch");
        }
      }),
      /session changed during account switch/i
    );

    assert.equal(db.getCurrentDBName(), sourceName);
    assert.equal(values.get(db.ACTIVE_DB_NAME_KEY), sourceName);
    assert.equal(
      (await db.getAllNodes()).find((row) => row.id === "source-record")?.text,
      "Keep source workspace active"
    );

    // The committed copy is still safely owned by the original target account;
    // a later valid login can recognise the completed migration and retry.
    await db.initDB(targetName);
    assert.equal(await db.getSyncState("activeAccount"), accountId);
    assert.equal(await db.getSyncState("legacyMigrationSource"), sourceName);
    assert.equal(
      (await db.getAllNodes()).find((row) => row.id === "source-record")?.text,
      "Keep source workspace active"
    );
  } finally {
    await deleteDatabase(sourceName);
    await deleteDatabase(targetName);
    values.delete(db.ACTIVE_DB_NAME_KEY);
  }
});
