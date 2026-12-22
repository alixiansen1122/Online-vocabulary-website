import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultState, normalizeBackupState, readBackupFile } from "./services/backup.js";
import { diffState, replay } from "./core/changes.ts";
import { ALL_WORDS } from "./core/vocabulary.js";
import { publicTerms } from "./services/offlineWords.js";

test("offline words contain only the canonical public vocabulary", () => {
  assert.equal(publicTerms(ALL_WORDS).length, 3631);
  assert.deepEqual(publicTerms([{term:" tub "},{term:"TUB"},{term:"private custom phrase"}]),["tub"]);
  assert.deepEqual(publicTerms([{term:"resume"},{term:"résumé"}]),["resume","résumé"]);
});

test("obsolete queued audio options don't block later changes", () => {
  const edits = ["wordAudioSource","wordPreload","wordCache","wordRepeat"].map(key => ({section:"settings",key,value:2,at:1}));
  assert.deepEqual(replay(defaultState(),edits),{...defaultState(),wordRepeat:2});
});

test("account edits sync voice preferences without audio, old backups keep the selected accent", async () => {
  const before = defaultState();
  const settings = {wordRate:0.8,wordRepeat:3,wordAutoPlay:false};
  const updated = {...before,...settings};
  const edits = diffState(before,updated,42);
  assert.equal(edits.length,3);
  assert.ok(edits.every(e=>e.section==="settings"));
  assert.deepEqual(normalizeBackupState(replay(defaultState(),edits)),updated);
  const legacy = {...before,accent:"uk",favorites:["oxygen"]};
  for (const key of Object.keys(settings)) delete legacy[key];
  const backup = JSON.stringify({format:"word-memory-web-backup",version:1,data:legacy});
  const restored = await readBackupFile(new Blob([backup]));
  assert.deepEqual(restored,{...before,accent:"uk",favorites:["oxygen"]});
});
