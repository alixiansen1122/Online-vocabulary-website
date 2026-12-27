import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fixtureDB} from "../scripts/cloudbase-fixture.mjs";

test("wallpapers: authenticated, one shared 60s window, Shanghai rollover, paid and revoked", async t=>{
  const {db,asUser}=await fixtureDB();
  t.after(()=>db.close());
  await db.exec("create table auth.users(sub text,type text,username text,email text)");
  await db.exec(`create table public.reader_wallpapers(
    who text primary key,chosen text check(chosen in ('summer','mist','coast','snow')),
    trial_start timestamptz,trial_scene text check(trial_scene in ('summer','mist','coast','snow'))
  );
  insert into reader_wallpapers values ('old','snow','2026-06-01 00:01:00+08','mist')`);
  for(const name of ["studio","support","membership","wallpaper","wallpaper"]){
    await db.exec(readFileSync(new URL("../cloudbase/"+name+".sql",import.meta.url),"utf8"));
  }
  assert.equal((await db.query(`select count(*)::int n from reader_wallpapers
    where who='old' and chosen='snow' and trial_scene='mist' and trial_start='2026-06-01 00:01:00+08'`)).rows[0].n,1);
  const call=async(who,op="status",scene,uid=who)=>(await asUser(who,"select public.reader_wallpaper($1,$2::jsonb) a",[uid,JSON.stringify({action:"wall."+op,scene,paid:true})])).rows[0].a;
  await assert.rejects(call("a","select","summer","b"));
  await assert.rejects(call("a","select","bad"));
  await assert.rejects(asUser("a","select * from reader_wallpapers"));
  assert.equal((await call("a")).used,false);
  const first=await call("a","select","summer");
  assert.equal(first.scene,"summer");assert.equal(first.paid,false);
  assert.ok(first.remainingMs<=60000&&first.remainingMs>59000);
  await db.exec("update reader_wallpapers set trial_start=now()-interval '25 seconds' where who='a'");
  const sameDay=(await call("a")).used;
  await call("a","clear");
  const again=await call("a","select","mist");
  assert.equal(again.scene,"mist");
  if(sameDay) assert.ok(again.remainingMs<=35000 && again.remainingMs>33000);
  const station=await call("a","select","station");
  assert.equal(station.scene,"station");
  assert.ok(station.remainingMs<=again.remainingMs);
  await db.exec("update reader_wallpapers set trial_start=now()-interval '61 seconds' where who='a'");
  if((await call("a")).used)assert.equal((await call("a","select","coast")).scene,null);
  assert.equal((await call("b")).used,false);
  await db.exec("update reader_wallpapers set trial_start=now()-interval '1 day'");
  assert.equal((await call("a","select","snow")).scene,"snow");
  await db.exec("insert into support_members(who,enabled,changed_by) values('b',true,'admin')");
  assert.equal((await call("b","select","coast")).paid,true);
  assert.equal((await call("b")).scene,"coast");
  assert.equal((await call("b","select","station")).paid,true);
  assert.equal((await call("b")).scene,"station");
  await db.exec("update support_members set enabled=false where who='b'");
  assert.equal((await call("b")).scene,null);
  assert.equal((await call("b")).used,false);
  await db.exec("insert into support_orders(who,sku,channel,code,payment,granted) values('c','monthly','爱发电','CIYA0123456789ABCDEF0123456789ABCDEF','demo',now())");
  assert.equal((await call("c","select","station")).paid,true);
  await db.exec("update support_orders set granted=now()-interval '2 months' where who='c'");
  assert.equal((await call("c")).scene,null);
});
