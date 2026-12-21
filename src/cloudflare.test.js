import test from "node:test";
import assert from "node:assert/strict";
import { diffState, emptyMeta, replay } from "./core/changes.ts";
import { defaultState, validateBackup, backupPayload } from "./services/backup.js";

test("an older offline position cannot take over the active book or newer shortcut", () => {
  const first = defaultState();
  const desktop = structuredClone(first);
  const phone = structuredClone(first);
  desktop.activeBookId = "practice";
  desktop.bookNavigation.positions = { main:"chapter1-word10", practice:"abc" };
  desktop.shortcutKeys.next = "F8";
  phone.bookNavigation.positions = { main:"chapter1-word8" };
  phone.shortcutKeys.previous = "F7";
  phone.shortcutKeys.next = "F9";
  const meta = emptyMeta();
  const state = replay(structuredClone(first),diffState(first,desktop,200),meta);
  replay(state,diffState(first,phone,100),meta);
  assert.equal(state.activeBookId,"practice");
  assert.deepEqual(state.bookNavigation.positions,desktop.bookNavigation.positions);
  assert.equal(state.shortcutKeys.next,"F8");
  assert.equal(state.shortcutKeys.previous,"F7");
  replay(state,diffState(first,phone,300),meta);
  assert.equal(state.activeBookId,"main");
  assert.equal(state.bookNavigation.positions.main,"chapter1-word8");
  assert.equal(state.bookNavigation.positions.practice,"abc");
});

test("legacy backup defaults and account-specific display options survive round trips", () => {
  const raw = defaultState();
  for (const field of ["savedColors", "quickTheme", "expandMemoryImages", "hideShortcutHints", "bookNavigation"]) delete raw[field];
  const restored = validateBackup(backupPayload(raw,[])).data;
  assert.equal(restored.expandMemoryImages,true);
  assert.equal(restored.quickTheme,false);
  assert.deepEqual(restored.savedColors,[]);
  Object.assign(restored,{quickTheme:true,expandMemoryImages:false,hideShortcutHints:true,backgroundColor:"#DDEEFF"});
  assert.deepEqual(validateBackup(backupPayload(restored,[])).data,restored);
});

test("custom colors deduplicate, merge offline additions, and respect later removals", () => {
  const initial = defaultState();
  const meta = emptyMeta();
  const phone = { ...initial, savedColors: ["#ABABAB"] };
  const desktop = { ...initial, savedColors: ["#CDEFFF"] };
  const shared = replay(structuredClone(initial), diffState(initial, phone, 10), meta);
  replay(shared, diffState(initial, desktop, 20), meta);
  assert.deepEqual(shared.savedColors, ["#ABABAB", "#CDEFFF"]);
  replay(shared, diffState(phone, initial, 30), meta);
  replay(shared, diffState(initial, phone, 15), meta);
  assert.deepEqual(shared.savedColors, ["#CDEFFF"]);
  const data = { ...initial, savedColors: ["#cdefff", "#CDEFFF", "#F3E8C8"] };
  assert.deepEqual(validateBackup(backupPayload(data, [])).data.savedColors, ["#CDEFFF"]);
});
