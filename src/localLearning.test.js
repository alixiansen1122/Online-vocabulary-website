import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { LearningDB, checked, blankState } from "./services/database.ts";
import { backupPayload, readBackupBundle, validateBackup, STORAGE_KEY } from "./services/backup.js";
import { diffState } from "./core/changes.ts";
import { makeEvent } from "./services/studyEvents.ts";
import { localStats } from "./services/localStats.ts";
import { recordSpellingAttempt } from "./core/reviewScheduler.ts";

const time = Date.parse("2026-01-01T16:05Z");
const view = makeEvent({ wordId: "a", type: "word_viewed", occurredAt: time, bookId: "main", bookTitle: "IELTS" });
const spell = (correct, at = time) => makeEvent({ ...view, id: crypto.randomUUID(), type: "spelling_attempt", occurredAt: at, correct, review: true });
const save = (db, prev, next, events = []) => db.save({ token: crypto.randomUUID(), changes: diffState(prev, next), events });
async function database(t, data = null) {
  const db = new LearningDB("portable", crypto.randomUUID(), { localOnly: true });
  await db.initialize({ getItem: key => key === STORAGE_KEY && data ? JSON.stringify(data) : null, setItem() {} });
  t.after(() => db.delete());
  return db;
}

test("local statistics use China dates, one view per word per day, streaks across years and dated legacy views", () => {
  const stats = localStats([view, view, spell(false), spell(true)], {
    a: time, b: time - 86400000, c: time - 172800000,
  }, 2026, "2026-01-02");
  assert.deepEqual(stats.years, [2025, 2026]);
  assert.equal(stats.yearTotals.wordViews, 2);
  assert.equal(stats.activity.current, 3);
  assert.equal(stats.yearTotals.spellingAttempts, 2);
  assert.equal(stats.yearTotals.reviewCorrect, 1);
  assert.equal(stats.yearTotals.retryCorrect, 1);
  assert.equal(stats.books[0].words, 1);
  assert.equal(stats.books[0].spellingAttempts, 2);
});

test("v2 file roundtrip includes events, order, notes, custom books and spelling. Restore can itself be undone", async t => {
  const db = await database(t);
  const original = checked({
    meaningsHidden: false, favorites: ["b", "a"], viewed: { a: time }, notes: { a: "笔记" },
    customBooks: [{ id: "my", title: "测试", chapters: [{ id: "c", words: [{ id: "a", term: "apple" }] }] }],
    spellingRecords: recordSpellingAttempt({}, "a", { input: "a", correct: false, firstTry: true }, false, time),
  }, true);
  await save(db, blankState(), original, [view, spell(false)]);
  const snapshot = await db.completeSnapshot();
  const file = new Blob([JSON.stringify(snapshot)]);
  const incoming = await readBackupBundle(file);
  assert.deepEqual(incoming.data, original);
  const later = { ...original, favorites: ["b", "a", "c"], notes: {} };
  await save(db, original, later, [spell(true)]);
  const before = await db.completeSnapshot();
  await db.restoreLocal(incoming, 2);
  assert.deepEqual(await db.snapshot(), original);
  assert.deepEqual(await db.studyEvents.toArray(), snapshot.studyEvents);
  const [key] = await db.restorePoints();
  assert.ok(key.startsWith("before-restore:"));
  await db.restoreLocal(validateBackup(await db.loadPoint(key)), 3);
  assert.deepEqual(await db.snapshot(), later);
  assert.deepEqual(await db.studyEvents.toArray(), before.studyEvents);
});

test("incomplete or duplicate events, missing data and stale restore requests cannot overwrite newer progress", async t => {
  const db = await database(t);
  const state = checked({ favorites: ["a"] });
  await save(db, blankState(), state, [view]);
  for (const events of [[view, view], [{ ...view, wordId: "" }], null]) {
    assert.throws(() => validateBackup(backupPayload(state, events)));
  }
  assert.throws(() => validateBackup(backupPayload({ notes: {} }, [])));
  assert.throws(() => validateBackup(backupPayload({ ...state, spellingRecords: { a: { attempts: "3" } } }, [])));
  assert.throws(() => validateBackup(backupPayload({ ...state, viewed: { a: "unknown" } }, [])));
  await assert.rejects(db.restoreLocal({ data: blankState(), studyEvents: [] }, 0), /更新/);
  assert.deepEqual(await db.snapshot(), state);
  assert.deepEqual(await db.restorePoints(), []);
});

test("event write failure rolls back the full restore transaction", async t => {
  const db = await database(t);
  const state = checked({ favorites: ["b"] });
  await save(db, blankState(), state, [view]);
  db.studyEvents.hook("creating", () => { throw new Error("quota"); });
  await assert.rejects(db.restoreLocal({ data: blankState(), studyEvents: [spell(true)] }, 1));
  assert.deepEqual(await db.snapshot(), state);
  assert.deepEqual(await db.studyEvents.toArray(), [view]);
  assert.equal((await db.header()).revision, 1);
  assert.deepEqual(await db.restorePoints(), []);
});

test("daily snapshots rotate independently of migration and manual snapshots. V1 keeps local events", async t => {
  const db = await database(t, { notes: { a: "old" } });
  const state = await db.snapshot();
  await save(db, state, state, [view]);
  for (let n = 1; n <= 5; n++) await db.dailySnapshot("2026-01-0" + n);
  const v1 = validateBackup(backupPayload({ favorites: ["b"] }), state);
  await db.restoreLocal(v1, 1);
  assert.deepEqual(await db.studyEvents.toArray(), [view]);
  assert.deepEqual((await db.snapshot()).notes, state.notes);
  const keys = await db.restorePoints();
  assert.deepEqual(keys.filter(k => k.startsWith("daily:")), ["daily:2026-01-05", "daily:2026-01-04", "daily:2026-01-03"]);
  assert.ok(keys.includes("legacy"));
  assert.equal((await db.loadPoint("legacy")).version, 1);
});

test("two tabs editing the same note or spelling record retain both contributions", async t => {
  const db = await database(t);
  const other = new LearningDB("portable", db.name, { localOnly: true });
  try {
    await Promise.all([db, other].map((tab, i) => {
      const attempt = { input: "abc", correct: false, firstTry: true, review: false };
      const next = checked({ notes: { a: "note" + i }, spellingRecords: recordSpellingAttempt({}, "a", attempt, false, time + i) });
      const changes = diffState(blankState(), next, time + i);
      changes.find(change => change.section === "spellingRecords").attempt = attempt;
      return tab.save({ changes, token: crypto.randomUUID(), events: [spell(false, time + i)] });
    }));
    const saved = await db.snapshot();
    assert.deepEqual([saved.notes.a.plainText, saved.noteConflicts.a[0].plainText].sort(), ["note0", "note1"]);
    assert.equal(saved.spellingRecords.a.attempts, 2);
    assert.equal(await db.studyEvents.count(), 2);
    assert.equal(await db.syncQueue.count(), 0);
  } finally { other.close(); }
});

test("undated legacy events survive a backup without adding a fictitious day", async t => {
  const db = await database(t);
  const event = { id: "legacy", type: "spelling_attempt", wordId: "a" };
  const bundle = validateBackup(backupPayload(blankState(), [event]));
  await db.restoreLocal(bundle, 0);
  const events = (await db.completeSnapshot()).studyEvents;
  assert.deepEqual(events, [event]);
  assert.deepEqual(localStats(events, {}, 2026).days, []);
});

test("a conflicting imagery edit creates a retrievable copy before replacing the row", async t => {
  const db = await database(t);
  const previous = checked({ imageries: { a: "原文" } });
  await save(db, blankState(), previous, [view]);
  const next = checked({ imageries: { a: "第二个标签页" } });
  const changes = diffState(blankState(), next);
  changes[0].before = null;
  await db.save({ token: crypto.randomUUID(), changes, events: [] });
  const [key] = await db.restorePoints();
  assert.ok(key.startsWith("conflict:"));
  assert.deepEqual((await db.loadPoint(key)).data, previous);
  assert.deepEqual((await db.loadPoint(key)).studyEvents, [view]);
  assert.deepEqual(await db.snapshot(), next);
});
