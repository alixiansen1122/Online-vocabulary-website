import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { LearningDB, LEGACY_EVENTS, blankState } from "./services/database.ts";
import { LocalWriter } from "./services/localWriter.ts";
import { STORAGE_KEY, CLOUD_DIRTY_KEY, readBackupFile } from "./services/backup.js";
import { diffState, emptyMeta } from "./core/changes.ts";

function fixture(t, data = {}, options = {}) {
  const db = new LearningDB("test", crypto.randomUUID(), options);
  t.after(() => db.delete());
  const kv = new Map(Object.entries(data));
  const storage = {
    get length() { return kv.size; }, key: i => [...kv.keys()][i],
    getItem: key => kv.get(key) ?? null,
    setItem: (key,value) => kv.set(key,value), removeItem: key => kv.delete(key),
  };
  return { db, storage, kv };
}
const event = { id: "spell-1", type: "spelling_attempt", wordId: "cat" };
const raw = JSON.stringify({ favorites: ["z", "a"], viewed: { z: 90 }, notes: { z: "旧笔记" },
  customBooks: [{ id: "book", title: "自定义", chapters: [{ id: "one", words: [{ id: "z", term: "cat" }] }] }],
  spellingRecords: { z: { attempts: 3 } }, imageries: { z: "记忆" }, accent: "uk",
});
test("migration verifies every collection, keeps v1 bytes, and never replays on reopen", async t => {
  const { db, storage } = fixture(t, { [STORAGE_KEY]: raw, [LEGACY_EVENTS]: JSON.stringify([event]), [CLOUD_DIRTY_KEY]: "1" });
  const state = await db.initialize(storage);
  assert.equal(state.notes.z.plainText, "旧笔记");
  assert.deepEqual(state.favorites, ["z", "a"]);
  assert.equal(state.customBooks[0].chapters[0].words[0].term, "cat");
  assert.equal(state.spellingRecords.z.attempts, 3);
  assert.equal(state.accent, "uk");
  assert.equal(state.imageries.z.core, "记忆");
  assert.equal(storage.getItem(STORAGE_KEY), raw);
  const count = await db.syncQueue.count();
  await db.studyEvents.clear();
  db.close();
  await db.open();
  assert.deepEqual(await db.initialize(storage), state);
  assert.equal(await db.syncQueue.count(), count);
  assert.equal(await db.studyEvents.count(), 0);
});

test("corrupt input and failed migration never set the completion marker or delete the source", async t => {
  const { db, storage } = fixture(t, { [STORAGE_KEY]: "{" });
  await assert.rejects(db.initialize(storage));
  storage.setItem(STORAGE_KEY, raw);
  const interrupt = () => { throw new Error("simulated quota failure"); };
  db.table("notes").hook("creating", interrupt);
  await assert.rejects(db.initialize(storage), /quota/);
  assert.equal(storage.getItem(STORAGE_KEY), raw);
  for (const table of db.tables) assert.equal(await table.count(), 0);
  db.table("notes").hook("creating").unsubscribe(interrupt);
  assert.deepEqual((await db.initialize(storage)).favorites, ["z", "a"]);
});

test("a second owner cannot import another account's v1 data or queued events", async t => {
  const { db, storage } = fixture(t, { [STORAGE_KEY]: raw, [LEGACY_EVENTS]: JSON.stringify([event]) });
  await db.initialize(storage);
  const other = new LearningDB("other", crypto.randomUUID());
  t.after(() => other.delete());
  assert.deepEqual(await other.initialize(storage), blankState());
  assert.equal(await other.studyEvents.count(), 0);
});

test("favorite edit writes only one row and one durable change, keeping the book untouched", async t => {
  const { db, storage } = fixture(t, { [STORAGE_KEY]: raw });
  const previous = await db.initialize(storage);
  const count = await db.syncQueue.count();
  const next = { ...previous, favorites: ["a"] };
  const changes = diffState(previous, next);
  assert.equal(changes.length, 1);
  db.table("customBooks").hook("updating", () => { throw new Error("unrelated book write"); });
  await db.save({ token: "x", changes, events: [event] });
  assert.equal(await db.syncQueue.count(), count + 1);
  assert.equal(await db.studyEvents.count(), 1);
  assert.deepEqual(await db.snapshot(), next);
});

test("failed edits survive restart, late receipts are idempotent, restore saves a recovery point", async t => {
  const { db, storage, kv } = fixture(t);
  const writer = new LocalWriter(db, storage);
  const before = await writer.start();
  const next = { ...before, favorites: ["a"] };
  const edit = { token: "1", changes: diffState(before, next), events: [event], restore: true };
  const fail = () => { throw new Error("interrupted"); };
  db.syncQueue.hook("creating", fail);
  await assert.rejects(writer.enqueue(edit));
  assert.deepEqual(await db.snapshot(), before);
  assert.equal(await db.studyEvents.count(), 0);
  db.syncQueue.hook("creating").unsubscribe(fail);
  const [key] = [...kv.keys()].filter(k => k.includes(":pending:"));
  assert.ok(key);
  assert.deepEqual(await new LocalWriter(db, storage).start(), next);
  storage.setItem(key, JSON.stringify(edit));
  await new LocalWriter(db, storage).start();
  assert.equal(await db.syncQueue.count(), 1);
  assert.deepEqual(await db.recovery.get("before-restore:1"), before);
  assert.equal(storage.getItem(key), null);
});

test("a fresh cloud read cannot overwrite edits made while hydration is pending", async t => {
  const { db, storage } = fixture(t);
  const local = await db.initialize(storage);
  await db.save({ token: "new", changes: diffState(local, { ...local, favorites: ["local"] }), events: [] });
  const remote = { ...local, favorites: ["cloud"] };
  const merged = await db.rebase({ state: remote, version: 1, meta: emptyMeta() });
  assert.deepEqual(merged.favorites, ["cloud", "local"]);
  assert.deepEqual(await db.snapshot(), merged);
  await assert.rejects(db.rebase({ state: null, version: 0, meta: emptyMeta() }));
  assert.deepEqual(await db.snapshot(), merged);
});

test("unreadable books and empty restore payloads are rejected before touching user state", async () => {
  for (const data of [{}, { customBooks: [{ id: "bad" }] }, { favorites: {} }]) {
    const file = new Blob([JSON.stringify({ format: "word-memory-web-backup", version: 1, data })]);
    await assert.rejects(readBackupFile(file));
  }
});

test("legacy progress survives an empty cloud snapshot even without a dirty flag", async t => {
  const { db, storage } = fixture(t, { [STORAGE_KEY]: raw });
  const local = await db.initialize(storage);
  const cloud = { ...blankState(), favorites: ["other"], viewed: { other: 40 } };
  const result = await db.rebase({ state: cloud, meta: emptyMeta(), version: 2 });
  assert.deepEqual(result.favorites, ["other", "z", "a"]);
  assert.deepEqual(result.viewed, { other: 40, z: 90 });
  assert.deepEqual(result.notes, local.notes);
  assert.deepEqual(result.spellingRecords, local.spellingRecords);
  assert.deepEqual(result.customBooks, local.customBooks);
  assert.equal(result.accent, "us");
  assert.deepEqual(await db.recovery.get("legacy"), local);
});

test("legacy snapshots never resurrect favorites removed by a newer device", async t => {
  const { db, storage } = fixture(t, { [STORAGE_KEY]: raw });
  await db.initialize(storage);
  const cloud = { ...blankState(), favorites: ["a"] };
  const state = await db.rebase({ state: cloud, version: 3, meta: { writers: { other: 2 }, favorites: { z: 100 } } });
  assert.deepEqual(state.favorites, ["a"]);
  assert.deepEqual((await db.recovery.get("legacy")).favorites, ["z", "a"]);
});

test("standalone mode retains legacy data and new edits without accumulating cloud uploads", async t => {
  const { db, storage } = fixture(t, {
    [STORAGE_KEY]: raw, [LEGACY_EVENTS]: JSON.stringify([event]),
  }, { localOnly: true });
  const writer = new LocalWriter(db, storage);
  const before = await writer.start();
  const after = { ...before, favorites: [...before.favorites, "new"] };
  await writer.enqueue({ token: "local-edit", changes: diffState(before, after), events: [{ ...event, id: "spell-2" }] });
  db.close();
  await db.open();
  assert.deepEqual(await db.initialize(storage), after);
  assert.equal(await db.syncQueue.count(), 0);
  assert.equal(await db.studyEvents.count(), 2);
  assert.deepEqual(await db.recovery.get("legacy"), before);
  assert.equal(storage.getItem(STORAGE_KEY), raw);
});
