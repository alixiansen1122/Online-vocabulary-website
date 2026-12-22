import test from "node:test";
import assert from "node:assert/strict";
import {changeMark,includesWord,saveLookup,groupMarks,withNotebooks} from "./features/vocabulary/notebooks.js";
import {defaultState,validateBackup,backupPayload} from "./services/backup.js";
import {replay,diffState,emptyMeta} from "./core/changes.ts";
import {dictionaryResponse} from "../app/api/examples/dictionary.js";

test("named books merge separate words and preserve existing favorites and targets through backups",()=>{
  const old=defaultState();
  for(const k of ["notebooks","lookupWords","bookMarks","exampleBookId","favoriteBookId"])delete old[k];
  old.favorites=["legacy"];
  const initial=validateBackup(backupPayload(old,[])).data;
  assert.equal(initial.exampleBookId,"favorites");
  const a="notebook-a",b="notebook-b";
  const base={...initial,notebooks:{[a]:"阅读",[b]:"重点"},exampleBookId:a,favoriteBookId:b};
  const word={id:"lookup:for",term:"for",meaning:"为了"};
  const m=emptyMeta();
  const fromExample=saveLookup(base,a,word,true);
  const state=replay(structuredClone(initial),diffState(initial,fromExample,10),m);
  replay(state,diffState(base,changeMark(base,b,"legacy"),20),m);
  replay(state,diffState(base,changeMark(base,a,"other"),30),m);
  assert.ok(includesWord(state,a,"other"));
  assert.ok(includesWord(state,a,word.id));
  assert.ok(includesWord(state,b,"legacy"));
  const removed=changeMark(state,a,word.id);
  replay(state,diffState(state,removed,40),m);
  replay(state,diffState(base,fromExample,10),m);
  assert.equal(includesWord(state,a,word.id),false);
  assert.deepEqual(state.favorites,["legacy"]);
  assert.deepEqual(validateBackup(backupPayload(state,[])).data,state);
  assert.throws(()=>validateBackup(backupPayload({...state,bookMarks:{bad:true}},[])));
});

test("overlay preserves the source book and avoids duplicates",()=>{
  const sea={id:"1",term:"sea"},phrase={id:"lookup:red card",term:"red card"};
  const original={id:"main",words:[sea],chapters:[],total:1};
  const grouped=groupMarks(changeMark(changeMark(defaultState(),"main",sea.id),"main",phrase.id).bookMarks);
  const [book]=withNotebooks([original],{},grouped,new Map([[sea.id,sea],[phrase.id,phrase]]));
  assert.deepEqual(book.words,[sea,phrase]);
  assert.equal(original.words.length,1);
  assert.equal(book.chapters[0].title,"收藏补充");
});

test("lookup validates the term and falls back when a provider fails",async()=>{
  const fetcher=async address=>{
    if(address.includes("youdao"))throw Error("unavailable");
    const wordInfo={baesInfo:{symbols:[{parts:[{part:"prep.",means:["为了"]}]}]}};
    const data={props:{pageProps:{initialReduxState:{word:{wordInfo}}}}};
    return new Response('<script id="__NEXT_DATA__">'+JSON.stringify(data)+'</script>');
  };
  assert.equal((await dictionaryResponse("bad?word",fetcher)).status,400);
  assert.equal((await (await dictionaryResponse("for",fetcher)).json()).entry.meaning,"prep. 为了");
  const r=await dictionaryResponse("Red card",async address=>{
    assert.match(address,/red%20card/);
    return Response.json({ec:{word:[{trs:[{tr:[{l:{i:["红牌"]}}]}]}]}});
  });
  assert.equal((await r.json()).entry.meaning,"红牌");
});
