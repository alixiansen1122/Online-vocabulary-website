import test from "node:test";
import assert from "node:assert/strict";
import { imageKey, catalog, similar, matchName } from "./features/images/catalog.js";
import { defaultState, backupPayload, validateBackup } from "./services/backup.js";
import { diffState, replay, emptyMeta } from "./core/changes.ts";

test("personal art wins over shared, reset reveals current public version",()=>{
  const shared={term:"water",shared:true,revision:"latest"};
  const privateRow={term:"water",shared:false,revision:"mine"};
  assert.equal(catalog([privateRow,shared]).current(imageKey(" WATER ")),privateRow);
  assert.equal(catalog([shared]).current("water"),shared);
  const terms=new Set(["sea","carbon dioxide"]);
  assert.equal(matchName("pics/03-carbon_dioxide.webp",terms),"carbon dioxide");
  assert.equal(matchName("seaweed.webp",terms),"");
  assert.equal(matchName("SEA-011111112222.webp",terms),"sea");
  assert.equal(similar("00000000","00100010"),true);
  assert.equal(similar("11111111","00100010"),false);
});

test("pre-upgrade backups and older offline settings preserve spelling control and learning data",()=>{
  const old=defaultState();
  old.spellingSeparated=false;
  old.shortcutKeys={...old.shortcutKeys,spellingMode:"F6",next:"F8"};
  old.notes={word:"我的笔记"};old.favorites=["word"];
  for(const key of ["directMeanings","autoAdvance","plainTerm","focusSpeech","focusReveal","termScale","artScale","meaningScale","spellingScale","exampleScale"]) delete old[key];
  const restored=validateBackup(backupPayload(old,[])).data;
  assert.equal(restored.directMeanings,false);
  assert.equal(restored.spellingSeparated,false);
  assert.equal(restored.shortcutKeys.next,"F8");
  assert.ok(!Object.hasOwn(restored.shortcutKeys,"spellingMode"));
  assert.equal(restored.autoAdvance,false);
  assert.equal(restored.termScale,100);
  const next={...restored,directMeanings:true,autoAdvance:true,termScale:120};
  const meta=emptyMeta();
  const state=replay(structuredClone(restored),diffState(restored,next,20),meta);
  replay(state,diffState(next,restored,10),meta);
  assert.deepEqual(validateBackup(backupPayload(state,[])).data,next);
  assert.deepEqual(state.favorites,["word"]);
  assert.equal(state.notes.word.plainText,"我的笔记");
});
