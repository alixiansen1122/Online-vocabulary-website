import test from "node:test";
import assert from "node:assert/strict";
import { defaultState, normalizeBackupState, readBackupFile } from "./services/backup.js";
import { normalizeShortcutKeys } from "./core/readerSettings.js";

test("version 1 backups preserve book IDs, progress, custom settings, notes and family favorites", async () => {
  const data = {
    favorites: ["cat", "family-cats"], notes: { cat: "猫\ncat" }, viewed: { cat: 129 },
    spellingRecords: { cat: { attempts: 2, errors: 1, lastAttemptAt: 240 } },
    familyWords: [{ id: "family-cats", term: "cats", meaning: "猫" }],
    customBooks: [{ id: "local", title: "test", chapters: [{ id: "ch", title: "ch", words: [{ id: "cat", term: "cat" }] }] }],
    imageries: { cat: "一只猫" }, accent: "uk", activeBookId: "local", searchHistory: ["cat"],
    backgroundColor: "#abcdef", shortcutKeys: { next: "j" }
  };
  const file = new Blob([JSON.stringify({ format: "word-memory-web-backup", version: 1, data })]);
  const state = await readBackupFile(file);
  for (const key of ["customBooks", "viewed", "favorites", "activeBookId", "searchHistory", "accent"]) assert.deepEqual(state[key], data[key]);
  assert.equal(state.spellingRecords.cat.attempts, 2);
  assert.equal(state.notes.cat.plainText, "猫\ncat");
  assert.equal(state.familyWords[0].id, "family-cats");
  assert.equal(state.imageries.cat.core, "一只猫");
  assert.equal(state.backgroundColor, "#ABCDEF");
  assert.equal(state.shortcutKeys.next, "j");
  assert.deepEqual(normalizeBackupState(JSON.parse(JSON.stringify(state))), state);
});

test("invalid and unsupported backups fail instead of producing a blank restore", async () => {
  for (const raw of ["{", "{}", '{"format":"word-memory-web-backup","version":2}', '{"format":"word-memory-web-backup","version":1,"data":null}']) {
    await assert.rejects(readBackupFile(new Blob([raw])));
  }
});

test("old keyboard mappings migrate while custom shortcuts survive", () => {
  assert.equal(normalizeShortcutKeys({ favorite: "f" }).favorite, "/");
  assert.equal(normalizeShortcutKeys({ favorite: "f", next: "j" }).favorite, "f");
  assert.equal(normalizeShortcutKeys({ favorite: "、" }).favorite, defaultState().shortcutKeys.favorite);
});

test("oversized notes cannot be silently truncated during import", async () => {
  const data = { notes: { cat: "x".repeat(50001) } };
  const file = new Blob([JSON.stringify({ format: "word-memory-web-backup", version: 1, data })]);
  await assert.rejects(readBackupFile(file), /笔记/);
});

test("partial v1 backups retain collections missing from the file", async () => {
  const before = normalizeBackupState({ notes: { cat: "old" }, spellingRecords: { x: { attempts: 6 } } });
  const file = new Blob([JSON.stringify({ format: "word-memory-web-backup", version: 1, data: { favorites: ["cat"] } })]);
  const result = await readBackupFile(file, before);
  assert.deepEqual(result.notes, before.notes);
  assert.deepEqual(result.spellingRecords, before.spellingRecords);
  assert.deepEqual(result.favorites, ["cat"]);
});

test("memory image shortcut defaults, remapping and old shortcut collisions", async () => {
  const defaults = defaultState().shortcutKeys;
  assert.equal(defaults.memoryImage, "=");
  const oldKeys = { ...defaults, favorite: "=", next: "]" };
  delete oldKeys.memoryImage;
  delete oldKeys.switchBook; // Neither action existed in this legacy key map.
  const legacy = normalizeShortcutKeys(oldKeys);
  for (const [action, key] of Object.entries(oldKeys)) assert.equal(legacy[action], key);
  assert.equal(new Set(Object.values(legacy)).size, Object.keys(legacy).length);
  assert.notEqual(legacy.switchBook, oldKeys.next);
  assert.equal(normalizeShortcutKeys({ memoryImage: "Escape" }).memoryImage, "=");
  const data = { shortcutKeys: { ...legacy, memoryImage: "8" } };
  const file = new Blob([JSON.stringify({ format: "word-memory-web-backup", version: 1, data })]);
  assert.deepEqual((await readBackupFile(file)).shortcutKeys, data.shortcutKeys);
});
