import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { studioRequest } from "../worker/studio.js";

test("D1 studio enforces owner, admin, version, withdrawal, redaction and submission limit", async t=>{
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  for(const file of ["0001_reader","0002_memory_art","0003_studio","0003_studio"]) db.exec(readFileSync("cloudflare/migrations/"+file+".sql","utf8"));
  db.exec("insert into studio_operators values('a')");
  const env={DB:{prepare:s=>({bind:(...params)=>{
    const stmt=db.prepare(s);
    return {first:()=>stmt.get(...params),all:()=>({results:stmt.all(...params),meta:{}}),run:()=>({meta:stmt.run(...params)})};
  }})}};
  const rpc=(owner,input)=>studioRequest(env,{userId:owner},{owner,...input});
  const p={action:"publish",kind:"notice",id:"a-1",version:0,title:"testing",body:"example",live:true};
  assert.equal((await rpc("b",p)).status,403);
  assert.equal((await rpc("b",{owner:"a",action:"stats"})).status,403);
  assert.equal((await rpc("b",{action:"stats"})).status,403);
  assert.equal((await rpc("a",p)).status,200);
  assert.equal((await rpc("a",p)).status,409);
  const read={action:"read",id:p.id,version:1};
  assert.equal((await (await rpc("b",read)).json()).body,p.body);
  assert.equal((await rpc("a",{...p,version:1,live:false})).status,200);
  assert.equal((await rpc("b",read)).status,404);
  assert.equal((await rpc("a",read)).status,200);
  assert.equal((await (await rpc("b",{action:"index"})).json()).items.length,0);
  for(let i=1;i<=11;i++) assert.equal((await rpc("b",{action:"feedback",body:"test"})).status,i>10?429:200);
  const stats=await (await rpc("a",{action:"stats"})).json();
  assert.equal(stats.feedback.length,10);
  assert.ok(!("author" in stats.feedback[0]));
  assert.equal((await rpc("a",{action:"resolve",id:stats.feedback[0].id,resolved:true})).status,200);
});