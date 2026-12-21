import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultState } from "./services/backup.js";
import { createReaderStore } from "./stores/readerStore.ts";
import { eventBatch } from "./services/studyEvents.ts";

test("edits notify persistence once, hydration never queues a write or changes other sessions", () => {
  const a = createReaderStore(defaultState()), b = createReaderStore(defaultState());
  const settings = a.store.getState().settings;
  let count = 0;
  a.subscribeEdits(() => count++);
  a.update(old => ({ ...old, favorites: ["cat"] }));
  assert.equal(a.store.getState().settings, settings);
  assert.deepEqual(b.snapshot().favorites, []);
  a.hydrate(b.snapshot());
  a.update(old => old);
  assert.equal(count, 1);
});

test("bulk queue deduplicates views by Shanghai date, never distinct attempts", () => {
  const first = { type: "word_viewed", wordId: "a", occurredAt: Date.parse("2026-01-01T15:59:59Z") };
  const attempt = { ...first, type: "spelling_attempt" };
  const batch = eventBatch([first, first, { ...first, occurredAt: first.occurredAt + 1000 }, attempt, attempt]);
  assert.equal(batch.length, 4);
  assert.equal(batch[0].id, "word_viewed:2026-01-01:a");
  assert.equal(batch[1].id, "word_viewed:2026-01-02:a");
  assert.notEqual(batch[2].id, batch[3].id);
});
