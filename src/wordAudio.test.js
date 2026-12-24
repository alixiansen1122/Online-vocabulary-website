import { upgradeWordVoices } from "./services/voiceUpgrade.js";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { recordingFor, planRecordings, wordSource } from "./services/leda.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultState, normalizeBackupState, readBackupFile } from "./services/backup.js";
import { diffState, replay } from "./core/changes.ts";
import { ALL_WORDS } from "./core/vocabulary.js";
import { publicTerms } from "./services/offlineWords.js";

test("voice upgrade applies once and retains later browser selections", () => {
  const old = {...defaultState(), ukWordVoice:"browser", favorites:["a"], viewed:{a:42}};
  delete old.ledaNotice;
  const next = upgradeWordVoices(normalizeBackupState(old));
  assert.deepEqual(next, {...old, usWordVoice:"leda", ukWordVoice:"leda", ledaNotice:1});
  const acknowledged = {...next, ledaNotice:2, usWordVoice:"browser", ukWordVoice:"browser"};
  const synced = normalizeBackupState(replay(next,diffState(next,acknowledged,55)));
  assert.deepEqual(upgradeWordVoices(synced), acknowledged);
  assert.equal(replay(synced,[{section:"settings",key:"ledaNotice",value:1,at:66}]).ledaNotice,2);
});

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
  assert.equal(before.usWordVoice,"browser");
  assert.equal(before.ukWordVoice,"leda");
  const settings = {usWordVoice:"leda",ukWordVoice:"browser",wordRate:0.8,wordRepeat:3,wordAutoPlay:false};
  const updated = {...before,...settings};
  const edits = diffState(before,updated,42);
  assert.equal(edits.length,5);
  assert.ok(edits.every(e=>e.section==="settings"));
  assert.deepEqual(normalizeBackupState(replay(defaultState(),edits)),updated);
  const legacy = {...before,accent:"uk",favorites:["oxygen"]};
  for (const key of Object.keys(settings)) delete legacy[key];
  const backup = JSON.stringify({format:"word-memory-web-backup",version:1,data:legacy});
  const restored = await readBackupFile(new Blob([backup]));
  assert.deepEqual(restored,{...before,accent:"uk",favorites:["oxygen"]});
});

test("each built-in term has two valid Leda slices and private text does not form a URL", async () => {
  const terms = publicTerms(ALL_WORDS);
  const packs = await planRecordings(terms,["us","uk"]);
  assert.equal(packs.length,454);
  const bytes = new Map();
  for(const pack of packs) {
    assert.match(pack.url,/^\/leda\/(us|uk)\/[a-f0-9]{20}\.bin$/);
    const data = readFileSync(new URL("../public"+pack.url,import.meta.url));
    assert.equal(data.length,pack.size);
    assert.equal(createHash("sha256").update(data).digest("hex").slice(0,20),pack.hash);
    bytes.set(pack,data);
  }
  const hashes = new Set();
  for(const term of terms) for(const accent of ["us","uk"]) {
    const {pack,start,end} = await recordingFor(term,accent);
    const mp3 = bytes.get(pack).subarray(start,end);
    assert.ok(mp3[0]===255 && (mp3[1]&224)===224 || mp3.subarray(0,3).toString()==="ID3");
    hashes.add(createHash("sha256").update(mp3).digest("hex"));
  }
  assert.equal(hashes.size,7262);
  assert.equal(await recordingFor("secret example sentence","us"),undefined);
  assert.equal(await recordingFor(" TUB ","uk"),await recordingFor("tub","uk"));
  assert.notEqual(await recordingFor("resume","us"),await recordingFor("résumé","us"));
});

test("per-accent overrides and gestures merge independently and never discard old learning records", () => {
  const initial = {...defaultState(),favorites:["tub"],viewed:{tub:123}};
  const a = diffState(initial,{...initial,wordVoices:{"us:tub":"leda"},wordRepeat:5,oneHanded:true},10);
  const b = diffState(initial,{...initial,wordVoices:{"uk:tub":"browser"},swipeWords:false,thumbAction:"compare"},20);
  const state = normalizeBackupState(replay(structuredClone(initial),[...a,...b]));
  assert.equal(wordSource(state," TUB ","us"),"leda");
  assert.equal(wordSource(state,"tub","uk"),"browser");
  assert.equal(wordSource(state,"tube","us"),"browser");
  assert.equal(wordSource(state,"tube","uk"),"leda");
  assert.equal(state.wordRepeat,5);
  assert.deepEqual([state.oneHanded,state.swipeWords,state.thumbAction],[true,false,"compare"]);
  const edits=diffState(state,{...state,wordVoices:{"uk:tub":"browser"}},30);
  const restored = replay(state,edits);
  assert.equal(wordSource(restored,"tub","us"),"browser");
  assert.equal(wordSource(restored,"tub","uk"),"browser");
  assert.deepEqual(restored.viewed,initial.viewed);
  assert.deepEqual(restored.favorites,initial.favorites);
});
