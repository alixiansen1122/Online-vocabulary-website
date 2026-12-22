import { test } from "node:test";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { defaultState, normalizeBackupState, readBackupFile } from "./services/backup.js";
import { diffState, replay } from "./core/changes.ts";
import { ALL_WORDS } from "./core/vocabulary.js";
import { wordLibrary, selectClips, clipFor } from "./services/wordAudio.js";

test("every built-in entry has a pair of size-matched public clips, duplicates share files", async () => {
  const index = await wordLibrary();
  assert.equal(Object.keys(index).length, 3631);
  for (const word of ALL_WORDS) {
    for (const accent of ["us","uk"]) assert.ok(clipFor(index,word.term,accent),word.id);
  }
  const clips = selectClips(index,ALL_WORDS,["us","uk"]);
  assert.equal(clips.length,7262);
  for (const {url,size} of clips) {
    assert.match(url,/^\/word-audio\/(us|uk)\/[0-9a-f]{16}\.mp3$/);
    assert.equal(statSync(new URL("../public"+url,import.meta.url)).size,size);
  }
  assert.equal(clipFor(index,"toString","us"),null);
  assert.equal(clipFor(index,"__proto__","us"),null);
  assert.equal(clipFor(index,"private custom phrase","uk"),null);
  assert.notEqual(clipFor(index,"résumé","us").url,clipFor(index,"resume","us").url);
});

test("account edits sync voice preferences without audio, old backups keep the selected accent", async () => {
  const before = defaultState();
  const settings = {wordAudioSource:"browser",wordRate:0.8,wordRepeat:3,wordCache:false,wordPreload:false,wordAutoPlay:false};
  const updated = {...before,...settings};
  const edits = diffState(before,updated,42);
  assert.equal(edits.length,6);
  assert.ok(edits.every(e=>e.section==="settings"));
  assert.deepEqual(normalizeBackupState(replay(defaultState(),edits)),updated);
  const legacy = {...before,accent:"uk",favorites:["oxygen"]};
  for (const key of Object.keys(settings)) delete legacy[key];
  const backup = JSON.stringify({format:"word-memory-web-backup",version:1,data:legacy});
  const restored = await readBackupFile(new Blob([backup]));
  assert.deepEqual(restored,{...before,accent:"uk",favorites:["oxygen"]});
});
