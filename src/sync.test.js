import "fake-indexeddb/auto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { readState, writeState } from "../app/api/state/service.js";
import { LearningDB, blankState } from "./services/database.ts";
import { syncState, syncEvents } from "./services/sync.ts";
import { diffState, replay } from "./core/changes.ts";
import { createRichNote, plainTextToDocument } from "./notes.js";

// Exercise the actual D1 statements and conflict guards against SQLite, using a memory-only R2 bucket.
function server(t) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../drizzle/0000_shocking_marvel_apes.sql", import.meta.url), "utf8"));
  t.after(() => sqlite.close());
  const db = {
    prepare(sql) {
      return { bind(...args) {
        return { run: () => {
          const statement = sqlite.prepare(sql);
          if (/^SELECT/.test(sql)) return { results: statement.all(...args) };
          return { meta: statement.run(...args) };
        } };
      } };
    },
    async batch(stmts) {
      sqlite.exec("BEGIN");
      try {
        const result = stmts.map(statement => statement.run());
        sqlite.exec("COMMIT");
        return result;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const objects = new Map();
  const bucket = { put: async (id, text) => objects.set(id, text), get: async id => objects.has(id) ? new Response(objects.get(id)) : null };
  const user = { userId: "owner", email: "test@local", displayName: "test" };
  const ctx = { db, bucket, user };
  const request = (_, init) => init.method === "PUT" ? writeState(ctx, JSON.parse(init.body)) : readState(ctx);
  const read = async () => (await readState(ctx)).json();
  return { ctx, request, read, objects };
}

async function client(t) {
  const db = new LearningDB("owner", crypto.randomUUID());
  t.after(() => db.delete());
  await db.initialize({ getItem: () => null });
  const edit = async changes => db.save({ token: crypto.randomUUID(), changes, events: [] });
  const send = (request, pull = false) => syncState(db, pull, () => {}, request);
  return { db, edit, send };
}

const note = (text, at) => createRichNote(plainTextToDocument(text), at);
const change = (section, key, value, at = 1) => ({ section, key, value, at });
const book = title => ({ id: "bk", title, chapters: [{ id: "ch", words: [{ id: "w", term: "cat" }] }] });
const payload = (changes, version = 0) => ({ version, writer: crypto.randomUUID(), protocol: 2, owner: "owner", changes: changes.map((c, i) => ({ ...c, seq: i + 1 })) });

test("two devices rebase on 409, preserving both notes and independent progress", async t => {
  const { request, read } = server(t);
  const a = await client(t), b = await client(t);
  await a.edit([{ ...change("notes", "x", note("desktop", 100)), before: null }, change("viewed", "a", 300)]);
  await b.edit([{ ...change("notes", "x", note("phone", 200)), before: null }, change("viewed", "b", 400)]);
  await a.send(request);
  const statuses = [];
  await b.send(async (...args) => { const r = await request(...args); statuses.push(r.status); return r; });
  assert.deepEqual(statuses, [409, 200, 200]);
  const { state, version } = await read();
  assert.equal(version, 2);
  assert.deepEqual(state.viewed, { a: 300, b: 400 });
  assert.equal(state.notes.x.plainText, "phone");
  assert.equal(state.noteConflicts.x[0].plainText, "desktop");
  assert.deepEqual(await b.db.snapshot(), state);
  assert.equal(await b.db.syncQueue.count(), 0);
});

test("a lost response does not duplicate a spelling attempt, even across restart and another writer", async t => {
  const { request, read } = server(t);
  const a = await client(t), b = await client(t);
  const attempt = { ...change("spellingRecords", "x", {}, 10), attempt: { correct: false, firstTry: true, input: "oops", review: false } };
  await a.edit([attempt]);
  await assert.rejects(a.send(async (...args) => {
    assert.equal((await request(...args)).status, 200);
    throw new Error("lost response");
  }));
  assert.equal(await a.db.syncQueue.count(), 1);
  await b.edit([{ ...attempt, at: 15 }]);
  await b.send(request);
  a.db.close();
  await a.db.open();
  await a.send(request, true);
  assert.equal((await read()).state.spellingRecords.x.attempts, 2);
  assert.equal((await a.db.snapshot()).spellingRecords.x.attempts, 2);
  assert.equal(await a.db.syncQueue.count(), 0);
});

test("stale favorite additions do not resurrect a later cancellation", async t => {
  const { request, read } = server(t);
  const a = await client(t), b = await client(t);
  await a.edit([change("favorites", "x", true, 1), change("favorites", "x", null, 100)]);
  await a.send(request);
  await b.edit([change("favorites", "x", true, 50)]);
  await b.send(request);
  assert.deepEqual((await read()).state.favorites, []);
  assert.deepEqual((await b.db.snapshot()).favorites, []);
});

test("two concurrent initial book uploads only publish the winning pointer", async t => {
  const { ctx, objects, read } = server(t);
  const upload = title => writeState(ctx, payload([change("customBooks", "bk", book(title))]));
  const responses = await Promise.all([upload("one"), upload("two")]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  assert.equal(objects.size, 2);
  const expected = responses[0].ok ? "one" : "two";
  assert.equal((await read()).state.customBooks[0].title, expected);
  const update = await writeState(ctx, payload([change("favorites", "x", true)], 1));
  assert.equal(update.status, 200);
  assert.equal(objects.size, 2);
  assert.equal((await read()).state.customBooks[0].title, expected);
  objects.clear();
  assert.equal((await readState(ctx)).status, 503);
});

test("failed R2 uploads and stale legacy writes cannot move the version or delete existing books", async t => {
  const { ctx, read } = server(t);
  const original = { version: 0, state: blankState(), syncBooks: true, customBooks: [book("safe")] };
  assert.equal((await writeState(ctx, original)).status, 200);
  assert.equal((await writeState(ctx, { ...original, customBooks: [] })).status, 409);
  ctx.bucket.put = async () => { throw new Error("simulated R2 failure"); };
  await assert.rejects(writeState(ctx, payload([change("customBooks", "bk", book("new"))], 1)));
  assert.equal((await read()).version, 1);
  assert.equal((await read()).state.customBooks[0].title, "safe");
  assert.equal((await writeState(ctx, payload([change("customBooks", "bk", null)], 1))).status, 200);
  assert.deepEqual((await read()).state.customBooks, []);
});

test("requests cannot discard queued changes without a matching acknowledgement", async t => {
  const a = await client(t);
  await a.edit([change("favorites", "a", true)]);
  await assert.rejects(a.send(async () => Response.json({ saved: true, version: 1, through: 99 })));
  assert.equal(await a.db.syncQueue.count(), 1);
  const { request } = server(t);
  const sizes = [];
  await a.send(async (path, init) => {
    sizes.push(JSON.parse(init.body).changes.length);
    if (sizes.length === 1) await a.edit([change("favorites", "b", true)]);
    return request(path, init);
  });
  assert.deepEqual(sizes, [1, 1]);
});

test("events are delivered in batches and removed only after full confirmation", async t => {
  const { db } = await client(t);
  const events = Array.from({ length: 210 }, (_, i) => ({ id: String(i), wordId: "cat" }));
  await db.migrateViews(events);
  await assert.rejects(syncEvents(db, async () => Response.json({ saved: true, accepted: 2 })));
  assert.equal(await db.studyEvents.count(), 210);
  const counts = [];
  await syncEvents(db, async (_, init) => {
    const accepted = JSON.parse(init.body).events.length;
    counts.push(accepted);
    return Response.json({ saved: true, accepted });
  });
  assert.deepEqual(counts, [100, 100, 10]);
  await db.migrateViews(events);
  assert.equal(await db.studyEvents.count(), 0);
});

test("deleting a note during a concurrent edit preserves its contents", () => {
  const base = { ...blankState(), notes: { a: note("v1", 1) } };
  const changes = diffState(base, blankState(), 3);
  const updated = replay({ ...blankState(), notes: { a: note("v2", 2) } }, changes);
  assert.equal(updated.notes.a.plainText, "v2");
});

test("consecutive draft edits produce one conflict copy and acknowledge the last sequence", async t => {
  const { request, read } = server(t);
  const a = await client(t), b = await client(t);
  await a.edit([{ ...change("notes", "x", note("newer", 100)), before: null }]);
  await a.send(request);
  await b.edit([
    { ...change("notes", "x", note("d", 1)), before: null },
    { ...change("notes", "x", note("draft", 2)), before: note("d", 1) },
  ]);
  await b.send(request);
  const state = (await read()).state;
  assert.deepEqual(state.noteConflicts.x.map(n => n.plainText), ["draft"]);
  assert.deepEqual((await b.db.snapshot()).noteConflicts, state.noteConflicts);
  assert.equal(await b.db.syncQueue.count(), 0);
});

test("incomplete cloud response cannot erase a valid snapshot", async t => {
  const { db, edit, send } = await client(t);
  await edit([change("favorites", "x", true)]);
  await assert.rejects(send(async () => Response.json({
    protocol: 2, owner: "owner", version: 8, hasState: true, state: {}, meta: { writers: {}, favorites: {} },
  }), true));
  assert.deepEqual((await db.snapshot()).favorites, ["x"]);
  assert.equal(await db.syncQueue.count(), 1);
});
