import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { artRequest } from "../worker/art.js";

test("D1 and R2 gallery isolates accounts, checks revision and limits publishing to assigned editors", async()=>{
  const db=new DatabaseSync(":memory:");
  db.exec(readFileSync("cloudflare/migrations/0002_memory_art.sql","utf8"));
  const objects=new Map();
  const env={ DB:{prepare:sql=>({bind:(...args)=>{
    const stmt=db.prepare(sql);
    return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})};
  }})},BOOKS:{put:(key,v)=>objects.set(key,new Response(v)),get:key=>objects.get(key)?.clone(),delete:keys=>[keys].flat().forEach(key=>objects.delete(key))} };
  const data=btoa("RIFF0000WEBPTEST");
  const request=(id,params={})=>artRequest(env,{userId:id},{owner:id,action:"save",term:"sea",revision:null,shared:false,signature:"1".repeat(64),data,...params});
  assert.equal((await request("bob",{shared:true})).status,403);
  db.exec("INSERT INTO art_publishers VALUES ('alice')");
  assert.equal((await request("alice",{shared:true})).status,200);
  assert.equal((await request("alice")).status,200);
  const list=async id=>(await (await request(id,{action:"index"})).json()).rows;
  const privateRow=(await list("alice")).find(x=>!x.shared);
  assert.equal((await list("bob")).length,1);
  assert.equal((await request("bob",{action:"read",revision:privateRow.revision})).status,409);
  assert.equal((await request("bob",{owner:"alice"})).status,403);
  assert.equal((await request("alice")).status,409);
  assert.equal((await request("alice",{revision:privateRow.revision})).status,200);
  const updated=(await list("alice")).find(x=>!x.shared);
  assert.equal((await request("alice",{action:"undo",revision:updated.revision})).status,200);
  assert.equal((await request("alice",{action:"reset",revision:privateRow.revision})).status,200);
  assert.equal(objects.size,1);
  db.close();
});
