import test from "node:test";
import assert from "node:assert/strict";
import { defaultState, backupPayload, validateBackup } from "./services/backup.js";
import { canonicalShortcutKey, normalizeShortcutKeys } from "./core/readerSettings.js";
import { diffState, replay } from "./core/changes.ts";
import { leaveBook, rememberWord, switchDestination } from "./features/vocabulary/bookNavigation.js";

const books = [{ id: "main" }, { id: "second" }, { id: "third" }, { id: "favorites" }];

test("the quick switch returns to whichever list opened its target, including after restore", () => {
  let state = defaultState();
  state.bookNavigation.targetId = "second";
  const switchAt = word => {
    const { next } = switchDestination(books, state.activeBookId, state.bookNavigation);
    const nextState = leaveBook(state, state.activeBookId, word, next.id);
    const changes = diffState(state, nextState);
    assert.ok(changes.every(change => change.section === "settings"));
    assert.deepEqual(replay(structuredClone(state), changes), nextState);
    state = validateBackup(backupPayload(nextState, [])).data;
  };
  switchAt("alpha");
  assert.equal(state.activeBookId, "second");
  switchAt("beta");
  assert.equal(state.activeBookId, "main");
  assert.deepEqual(state.bookNavigation.positions, { main: "alpha", second: "beta" });
  state = leaveBook(state, "main", "gamma", "third");
  switchAt("delta");
  assert.equal(state.activeBookId, "second");
  assert.equal(state.bookNavigation.positions.second, "beta");
  switchAt("epsilon");
  assert.equal(state.activeBookId, "third");
  assert.deepEqual(state.bookNavigation.positions, { main: "gamma", second: "epsilon", third: "delta" });
});

test("empty lists and missing targets still allow a return trip", () => {
  const nav = { targetId: "missing", returnId: "removed", positions: { favorites: "cat" } };
  assert.equal(switchDestination(books, "main", nav).next.id, "favorites");
  assert.equal(switchDestination(books, "favorites", nav).next.id, "main");
  assert.equal(rememberWord(nav, "favorites", undefined), nav);
  assert.equal(rememberWord(nav, "favorites", "cat"), nav);
  assert.deepEqual(rememberWord(nav, "main", "dog").positions, { favorites: "cat", main: "dog" });
});

test("legacy v2 backups and custom keys remain valid without navigation settings", () => {
  const old = defaultState();
  delete old.bookNavigation;
  delete old.shortcutKeys.switchBook;
  old.shortcutKeys.memoryImage = "]";
  const payload = backupPayload(old, []);
  const { data } = validateBackup(payload);
  assert.equal(data.bookNavigation.targetId, "favorites");
  assert.equal(data.shortcutKeys.memoryImage, "]");
  assert.notEqual(data.shortcutKeys.switchBook, "]");
  assert.equal(canonicalShortcutKey("】"), normalizeShortcutKeys({}).switchBook);
  assert.equal(normalizeShortcutKeys({ switchBook: "8" }).switchBook, "8");
  delete old.viewed;
  assert.throws(() => validateBackup(payload), /缺少学习数据/);
});
