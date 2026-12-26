import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { fixtureDB } from "../scripts/cloudbase-fixture.mjs";
import { checkedProfile } from "./agent/profile.js";
import { applyNotebook, previewNotebook } from "./agent/notebook.js";

test("教练偏好迁移可重放，两个账号隔离，拒绝伪造，支持删除",async t=>{
  const {db,asUser}=await fixtureDB();
  t.after(()=>db.close());
  const sql = readFileSync(new URL("../cloudbase/coach-profile.sql",import.meta.url),"utf8");
  await db.exec(sql);
  await db.exec(sql);
  const call = async (user,action,profile=null,as=user)=>(await asUser(user,
    "select public.reader_coach_profile($1,$2,$3::jsonb) as data",[as,action,JSON.stringify(profile)])).rows[0].data;
  const profile = checkedProfile({goal:"六级",interest:"科技",minutes:15,enabled:true});
  await call("a","save",profile);
  assert.equal(await call("b","load"),null);
  await assert.rejects(call("b","delete",null,"a"),/account changed/);
  assert.equal((await asUser("b","select * from public.reader_coach_profiles")).rows.length,0);
  await assert.rejects(call("a","save",{...profile,minutes:100}));
  assert.deepEqual(await call("a","load"),profile);
  await call("a","delete");
  assert.equal(await call("a","load"),null);
});

test("预览无写入，双击幂等，账号或词本变更后不能沿用确认",()=>{
  const state={notebooks:{},bookMarks:{},favorites:[]};
  const words=[{id:"x",term:"tree"}];
  const book={id:"source",words,title:"本书"};
  const ctx={owner:"test",book,books:[book]};
  const preview=previewNotebook({...ctx,state,words,title:"周复习"});
  assert.deepEqual(state.notebooks,{});
  assert.throws(()=>applyNotebook(state,preview,{...ctx,owner:"y"}));
  assert.throws(()=>applyNotebook(state,preview,{...ctx,book:{...book,words:[]}}));
  const next=applyNotebook(state,preview,ctx);
  assert.equal(Object.keys(next.bookMarks).length,1);
  assert.equal(applyNotebook(next,preview,ctx),next);
  const books=[...ctx.books,{id:preview.id,notebook:true,title:preview.name}];
  assert.throws(()=>previewNotebook({...ctx,state:next,words,target:preview.id,books}),/已全部/);
});
