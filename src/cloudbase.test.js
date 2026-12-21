import "fake-indexeddb/auto";
import { strict as assert } from "node:assert";
import test from "node:test";
import { fixtureDB } from "../scripts/cloudbase-fixture.mjs";
import { cloudTransport } from "./cloudbase/transport.js";
import { LearningDB, blankState } from "./services/database.ts";
import { pullHistory, syncEvents, syncState } from "./services/sync.ts";
import { diffState } from "./core/changes.ts";

test("CloudBase PostgreSQL RPC: RLS, CAS, staged uploads, retries, events and account isolation", async t => {
  const { db, client, asUser } = await fixtureDB();
  t.after(() => db.close());
  async function device(uid) {
    const owner = "cloudbase:test:" + uid;
    const local = new LearningDB(owner, crypto.randomUUID(), { acceptUnowned: false });
    t.after(() => local.delete());
    await local.initialize({ getItem: () => null });
    const request = cloudTransport(client(uid), uid, owner);
    const sync = (pull = false, send = request) => syncState(local, pull, () => {}, send);
    const edit = async (fields, events = []) => {
      const before = await local.snapshot();
      await local.save({ token: crypto.randomUUID(), changes: diffState(before, { ...before, ...fields }), events });
    };
    await sync(true);
    return { local, sync, request, edit };
  }
  const a = await device("alice"), b = await device("alice");
  const book = { id: "bk", title: "词书", chapters: [{ id: "c", words: [{ id: "a", term: "alpha", meaning: "🍎".repeat(85000) }] }] };
  await a.edit({ customBooks: [book], favorites: ["a"], viewed: { a: 1733344600000 } });
  await b.edit({ favorites: ["b"] });
  const offline = async (path, init) => {
    const result = await a.request(path, init);
    if (init.method === "PUT") throw new Error("lost response");
    return result;
  };
  await assert.rejects(a.sync(false, offline), /lost response/);
  assert.ok(await a.local.syncQueue.count());
  await a.sync(true);
  assert.equal(await a.local.syncQueue.count(), 0);
  await b.sync();
  await a.sync(true);
  assert.deepEqual((await a.local.snapshot()).favorites, ["a","b"]);
  assert.deepEqual((await b.local.snapshot()).customBooks, [book]);
  assert.equal((await asUser("bob","select * from reader_parts")).rows.length, 0);
  const bob = await device("bob");
  assert.deepEqual(await bob.local.snapshot(), blankState());
  await assert.rejects(client("bob").rpc("reader_sync", { p_uid: "alice", p_action: "read", p_input: {} }), /account changed/);
  await assert.rejects(asUser("bob","insert into reader_heads values ('eve',1,'[]')"), /row-level security/);
  await assert.rejects(db.exec("begin; set local role anon; select reader_sync('alice','read','{}'); commit;"), /permission denied/);
  await db.exec("rollback");
  await assert.rejects(client("alice").rpc("reader_sync", { p_uid: "alice", p_action: "commit", p_input: {
    version: 2, manifest: [{ id: crypto.randomUUID(), parts: 3 }],
  } }), /incomplete/);
  const events = Array.from({ length: 270 }, (_, i) => ({
    id: "e" + i, type: "word_viewed", wordId: String(i), occurredAt: 1700000000000 + i,
  }));
  await a.edit({}, events);
  await syncEvents(a.local, a.request);
  await a.edit({}, events);
  await syncEvents(a.local, a.request);
  assert.equal(await pullHistory(b.local, b.request), 270);
  assert.equal(await pullHistory(b.local, b.request), 0);
  assert.equal(await pullHistory(bob.local, bob.request), 0);
  await b.sync(true);
  assert.deepEqual((await b.local.snapshot()).customBooks, [book]);
});
