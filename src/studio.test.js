import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import JSZip from "jszip";
import Dexie from "dexie";
import { LearningDB } from "./services/database.ts";
import { rows } from "./core/changes.ts";
import {EBBINGHAUS_INTERVAL_DAYS,enrollCard,forecast,rate,queue,stageOf,formatDueLabel} from "./features/studio/schedule.js";
import {dotLevelOf,levelOf,comparison,passageWords,dictionary,analyzeErrors} from "./features/studio/learning.js";
import {chinaDayStart} from "./studyStats.js";
import {publicationBook,warning} from "./features/studio/publications.js";
import {readBundle} from "./features/studio/bundle.js";
import {candidates,checkText,missingText} from "./features/images/audit.js";
import {createRichNote} from "./notes.js";
import {archiveDaily,archive} from "./services/vault.js";
import {diffState,replay} from "./core/changes.ts";
import {defaultState,validateBackup,backupPayload} from "./services/backup.js";
const sea={term:"sea",meaning:"海洋",id:"sea"}, now=Date.now();
test("existing complete backup migrates and FSRS grades replay independently of spelling",()=>{
  const old=defaultState();
  for(const k of ["cards","startHome","mobileAction","dailyNew","dailyReview"]) delete old[k];
  const state=validateBackup(backupPayload(old,[])).data;
  assert.equal(state.startHome,false);
  for(let rating=1;rating<=4;rating++) {
    const card=rate(null,rating,now);
    const later=rate(card,3,card.due);
    const next={...state,cards:{sea:card},dailyNew:22};
    const changed=replay(structuredClone(state),diffState(state,next));
    assert.deepEqual(validateBackup(backupPayload(changed,[])).data,next);
    assert.equal(queue([sea],next,now).due.length,0);
    assert.equal(queue([sea],next,card.due).due.length,1);
    assert.ok(levelOf(next,"sea")>0);
    assert.deepEqual(replay({...state,cards:{sea:later}},diffState(state,next)).cards.sea,later);
    assert.deepEqual(changed.spellingRecords,{});
  }
});
test("v2 database upgrade keeps existing rows, receipts and unsent work intact",async t=>{
  const name=crypto.randomUUID();
  const old=new Dexie(name);
  old.version(2).stores({...Object.fromEntries([...rows.filter(r=>!["cards","notebooks","bookMarks","lookupWords"].includes(r)),"settings"].map(k=>[k,"id,order"])),
    meta:"",syncQueue:"++seq",studyEvents:"id",history:"id",recovery:"",receipts:""});
  await old.favorites.put({id:"old",value:true,order:1});
  await old.receipts.put(1,"edit");
  await old.syncQueue.add({section:"favorites",key:"old",value:true,at:now});
  await old.recovery.put({data:{favorites:["old"]}},"prior");
  old.close();
  const db=new LearningDB("me",name);
  t.after(()=>db.delete());
  const data=await db.snapshot();
  assert.deepEqual(data.favorites,["old"]);
  assert.deepEqual(data.cards,{});
  assert.equal(await db.receipts.get("edit"),1);
  assert.equal(await db.syncQueue.count(),1);
  assert.deepEqual((await db.recovery.get("prior")).data.favorites,["old"]);
});
test("daily vault rotates per owner and cannot evict another user's backup",async()=>{
  const save=day=>archiveDaily("alpha",day,async()=>({day}));
  for(let i=1;i<=9;i++)await save("2026-12-0"+i);
  assert.equal((await archive("alpha")).length,7);
  assert.equal((await archive("alpha","2026-12-09")).day,"2026-12-09");
  assert.deepEqual(await archive("beta"),[]);
});
test("personal image bundle validates before merge and rejects corrupt gallery",async()=>{
  const zip=new JSZip();
  zip.file("learning.json",JSON.stringify(backupPayload(defaultState(),[])));
  zip.file("images.json",JSON.stringify([{term:"sea",signature:"1".repeat(64)}]));
  const read=async()=>readBundle(await zip.generateAsync({type:"uint8array"}));
  await assert.rejects(read());
  zip.file("images/0.webp","RIFF0000WEBPtest");
  assert.equal((await read()).images[0].term,"sea");
  assert.equal(createRichNote({type:"doc",content:[{type:"image",attrs:{src:"https://bad.example/a.png"}}]}).plainText,"");
  assert.equal(createRichNote({type:"doc",content:[{type:"image",attrs:{src:"data:image/webp;base64,"+btoa("RIFF0000WEBPtest")}}]}).plainText,"[图片]");
});
test("reader vocabulary and OCR check full words, not substrings, and personal slots take priority",()=>{
  assert.match(checkText("Sea 海洋",sea),/英文匹配.*释义匹配/);
  assert.match(checkText("seal",sea),/未读到/);
  assert.match(missingText([{word:sea}],false),/海洋/);
  assert.deepEqual(candidates({personal:new Map([["@2:sea",2]]),common:new Map([["sea",1]])},"sea"),[2]);
  assert.equal(passageWords(dictionary([sea]),"seas, sea!").length,1);
  assert.equal(comparison(sea,[{term:"seal"}])[0].length,1);
  assert.match(analyzeErrors({sea:{errors:2,lastWrongInput:"see"}},new Map([["sea",sea]])).letters,/a → e/);
});
test("book editions preserve IDs and removed entries and warn at quota boundaries",()=>{
  const item={id:"ocean",body:"sea,海洋\nfish,鱼",version:1,title:"A"};
  const book=publicationBook(item);
  const update=publicationBook({...item,body:"Sea,大海",version:2},book);
  assert.equal(update.chapters[0].words[0].id,book.chapters[0].words[0].id);
  assert.equal(update.chapters[1].words[0].term,"fish");
  assert.throws(()=>publicationBook({...item,body:"sea,海\nSea,海"}));
  assert.deepEqual([69,70,90].map(n=>warning(n,100)),["","留意用量","接近上限"]);
});

test("fixed Ebbinghaus 1/3/7/14/30 schedule aligns to China midnight and separates legacy windows",()=>{
  const day0Late=Date.parse("2026-12-25T23:55:00+08:00");
  const day1Early=Date.parse("2026-12-26T00:01:00+08:00");
  const enrolled=enrollCard(day0Late);
  assert.equal(enrolled.due,chinaDayStart("2026-12-26"));
  assert.equal(enrolled.reps,0);
  const s0={...defaultState(),ebbinghausSince:chinaDayStart("2026-12-25"),cards:{sea:enrolled}};
  assert.equal(queue([sea],s0,day0Late).due.length,0);
  assert.equal(queue([sea],s0,day1Early).due.length,1);

  let card=enrolled;
  const expected=[3,7,14,30,30];
  let at=day1Early;
  for(const days of expected){
    card=rate(card,3,at);
    assert.equal(card.scheduled_days,days);
    at=card.due;
  }
  assert.equal(stageOf(card),EBBINGHAUS_INTERVAL_DAYS.length);
  const mastered=rate(card,4,at);
  assert.equal(formatDueLabel(mastered,at),"已掌握");

  const recent={id:"recent",term:"recent"},older={id:"older",term:"older"},glanced={id:"glanced",term:"glanced"};
  const mixed={
    ...defaultState(),
    ebbinghausSince:chinaDayStart("2026-12-25"),
    viewed:{
      recent:Date.parse("2026-12-22T12:00:00+08:00"),
      older:Date.parse("2026-12-10T12:00:00+08:00"),
      glanced:Date.parse("2026-12-25T10:00:00+08:00"),
    },
  };
  const q=queue([recent,older,glanced],mixed,Date.parse("2026-12-26T08:00:00+08:00"));
  assert.deepEqual(q.due.map(w=>w.id),["recent"]);
  assert.deepEqual(q.legacyOlder.map(w=>w.id),["older"]);
  assert.equal(q.due.some(w=>w.id==="glanced"),false);

  const fState={
    ...defaultState(),
    ebbinghausSince:chinaDayStart("2026-12-25"),
    cards:{
      sea:enrollCard(Date.parse("2026-12-26T09:00:00+08:00")),
      recent:rate(enrollCard(Date.parse("2026-12-25T10:00:00+08:00")),3,Date.parse("2026-12-26T09:00:00+08:00")),
      older:rate(null,4,Date.parse("2026-12-26T09:00:00+08:00")),
    },
  };
  const days=forecast([sea,recent,older],fState,7,Date.parse("2026-12-26T10:00:00+08:00"));
  assert.equal(days.length,7);
  assert.equal(days[0].count,0);
  assert.equal(days[1].count,1);
  assert.equal(days[3].count,1);
});

test("dot mode defaults to 5-tier mastery and supports daily refresh with due highlight",()=>{
  const today=Date.parse("2026-12-26T09:00:00+08:00");
  const base={
    ...defaultState(),
    ebbinghausSince:chinaDayStart("2026-12-25"),
    viewed:{
      a:Date.parse("2026-12-26T08:30:00+08:00"),
      b:Date.parse("2026-12-25T15:00:00+08:00"),
    },
    cards:{
      b:enrollCard(Date.parse("2026-12-25T15:00:00+08:00")),
    },
  };
  assert.equal(base.dailyDot,false);
  assert.equal(dotLevelOf(base,"a",today),"学习中");
  assert.equal(dotLevelOf(base,"b",today),"学习中");
  assert.equal(dotLevelOf(base,"c",today),"未学习");

  const daily={...base,dailyDot:true};
  assert.equal(dotLevelOf(daily,"a",today),"今日已看");
  assert.equal(dotLevelOf(daily,"b",today),"今日待复习");
  assert.equal(dotLevelOf(daily,"c",today),"今日未看");
});

test("replay preserves actual review over newer auto-enrollment and migrates backups without new settings",()=>{
  const old=defaultState();
  delete old.dailyDot;
  delete old.ebbinghausSince;
  const migrated=validateBackup(backupPayload(old,[])).data;
  assert.equal(migrated.dailyDot,false);
  assert.equal(migrated.ebbinghausSince,0);

  const reviewed=rate(null,3,Date.parse("2026-12-25T10:00:00+08:00"));
  const enrolledLater=enrollCard(Date.parse("2026-12-25T12:00:00+08:00"));
  const base={...migrated,cards:{sea:reviewed}};
  const incoming={...migrated,cards:{sea:enrolledLater}};
  const merged=replay(structuredClone(base),diffState(migrated,incoming));
  assert.deepEqual(merged.cards.sea,reviewed);
});