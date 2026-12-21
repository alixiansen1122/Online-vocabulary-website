import "fake-indexeddb/auto";
import { strict as assert } from "node:assert";
import test from "node:test";
import { blankState, LearningDB } from "./services/database.ts";
import { STORAGE_KEY } from "./services/backup.js";
import { syncEvents, pullHistory } from "./services/sync.ts";
import { diffState, replay } from "./core/changes.ts";

const event = { id: "e1", type: "word_viewed", wordId: "one", occurredAt: 1700000000000 };
async function account(t) {
  const db = new LearningDB("account", crypto.randomUUID(), { acceptUnowned: false });
  t.after(() => db.delete());
  const original = { favorites: ["private"] };
  await db.initialize({ getItem: key => key === STORAGE_KEY ? JSON.stringify(original) : null });
  assert.deepEqual(await db.snapshot(), blankState());
  return db;
}

test("explicit account imports union progress and preserve events, source and recovery point", async t => {
  const db = await account(t);
  const data = { ...blankState(), favorites: ["one"], viewed: { one: 1700000000000 }, backgroundColor: "#F3E8C8" };
  await db.mergeBackup({ data, studyEvents: [event] }, 0);
  await assert.rejects(db.mergeBackup({ data }, 0), /更新/);
  const second = { ...data, favorites: ["two"], backgroundColor: "#FFFFFF" };
  const merged = await db.mergeBackup({ data: second, studyEvents: [event] }, 1);
  assert.deepEqual(merged.favorites, ["one", "two"]);
  assert.equal(merged.backgroundColor, data.backgroundColor);
  assert.equal((await db.restorePoints()).length, 4);
  assert.equal(await db.studyEvents.count(), 1);
  assert.ok(await db.syncQueue.count());
  await assert.rejects(syncEvents(db, async () => { throw Error("offline"); }));
  assert.equal(await db.studyEvents.count(), 1);
  await syncEvents(db, async () => Response.json({ saved: true, accepted: 1 }));
  assert.deepEqual((await db.completeSnapshot()).studyEvents, [event]);
  assert.equal(await db.studyEvents.count(), 0);
});

test("history checkpoint survives interruption and refuses a different account", async t => {
  const db = await account(t);
  const page = { owner: db.owner, events: [event], cursor: 5, more: true };
  await assert.rejects(pullHistory(db, async url => {
    if (url.endsWith("5")) throw Error("offline");
    return Response.json(page);
  }));
  assert.equal((await db.header()).historyThrough, 5);
  const end = { owner: "other", events: [{ ...event, id: "e2" }], cursor: 7, more: false };
  await assert.rejects(pullHistory(db, async () => Response.json(end)));
  assert.deepEqual(await db.allEvents(), [event]);
  await pullHistory(db, async url => {
    assert.ok(url.endsWith("5"));
    return Response.json({ ...end, owner: db.owner });
  });
  assert.equal((await db.allEvents()).length, 2);
});

test("offline changes to one book keep positions from other devices", () => {
  const original = blankState();
  const a = blankState(), b = blankState();
  a.bookNavigation.positions.main = "one";
  b.bookNavigation.positions.practice = "two";
  b.bookNavigation.targetId = "practice";
  assert.deepEqual(replay(b, diffState(original, a)).bookNavigation, {
    targetId: "practice", returnId: "main", positions: { main: "one", practice: "two" },
  });
});
