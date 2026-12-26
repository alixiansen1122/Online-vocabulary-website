import {diagnose,dailyWords,uniqueTerms,distinctSynonyms} from "./agent/study.js";
import {readIntent,examDays} from "./agent/intent.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fixtureDB} from "../scripts/cloudbase-fixture.mjs";
import {metered} from "../cloudfunctions/reader-agent/meter.js";
import {checkedWorkshop} from "../cloudfunctions/reader-agent/studio.js";

test("coach ledger isolates users, caps categories, refunds failures and restricts cached data",async t=>{
 const {db}=await fixtureDB();
 t.after(()=>db.close());
 await db.exec("create table auth.users(sub text,type text);insert into auth.users values('alice','external'),('bob','external')");
 for(const name of ["studio","support","membership","coach-meter","coach-meter"])
   await db.exec(readFileSync(new URL("../cloudbase/"+name+".sql",import.meta.url),"utf8"));
 await db.exec("insert into public.coach_policy(secret_hash) values(sha256('fixture'::bytea));insert into public.studio_operators(user_id) values('bob');insert into public.support_members(who,enabled,changed_by) values('bob',true,'bob')");
 async function rpc(uid,p,key="fixture"){
   return (await db.query("select reader_coach_meter($1,$2,$3) x",[key,uid,JSON.stringify(p)])).rows[0].x;
 }
 await assert.rejects(rpc("alice",{op:"status"},"wrong"));
 assert.equal((await rpc("ghost",{op:"status"})).error,"DENIED");
 await assert.rejects(rpc("alice",{op:"metrics"}));
 await assert.rejects(db.exec("begin;set local role anon; select * from public.coach_policy;commit;"));
 await db.exec("rollback");
 assert.equal((await rpc("alice",{op:"reserve",category:1})).error,"DENIED");
 await db.exec("update public.coach_policy set opened=true");
 assert.deepEqual((await rpc("bob",{op:"status"})).caps,[15,3,2]);
 const lesson={mode:"tutor",task:"单词精讲",term:"test",context:"",question:"",previous:""};
 const content={title:"测试",body:"测试",example:"It's a test.",translation:"这是个测试。"};
 const serve=async input=>{assert.ok(input.context.includes("教材"));return {content};};
 const action=(uid,input=lesson,service=serve)=>metered(input,{uid},service,rpc,{test:"教材"});
 await action("alice");
 assert.equal((await action("bob")).cached,true);
 assert.equal((await action("bob",{...lesson,question:"私人问题"})).cached,undefined);
 await assert.rejects(action("alice",{...lesson,context:"自定义"},async()=>{throw Error("timeout");}));
 assert.deepEqual((await rpc("alice",{op:"status"})).used,[1,0,0]);
 for(const category of [1,1,1,1,2,3])assert.ok((await rpc("alice",{op:"reserve",category})).ticket);
 for(const category of [1,2,3])assert.equal((await rpc("alice",{op:"reserve",category})).error,"QUOTA");
 assert.equal((await rpc("bob",{op:"metrics"})).failed,1);
});
test("feedback cites the actual submission, untrusted markup rejected",()=>{
 assert.throws(()=>checkedWorkshop({mode:"essay",essay:"First."},{feedback:"f",revision:"r",corrections:[{before:"different",after:"b",why:"c"}]}));
 assert.throws(()=>checkedWorkshop({mode:"brief"},{advice:"<script>"}));
});

test("diagnosis relies on actual typed input and recommendations de-duplicate words",()=>{
 assert.match(diagnose("rough","rouhg"),/颠倒/);
 assert.match(diagnose("rough","rogh"),/漏写 u/);
 assert.match(diagnose("rough","roughh"),/多写 h/);
 assert.match(diagnose("rough","roagh"),/替换/);
 assert.equal(diagnose("rough",""),"");
 const a={id:"a",term:"Test"},b={id:"b",term:"test"},c={id:"c",term:"word"};
 assert.deepEqual(dailyWords([a],[a,b],[c],[],2),[a,b]);
 assert.deepEqual(uniqueTerms([a,b,c],5),["test","word"]);
});
test("exam horizon stays separate from rolling error window",()=>{
 const prompt="还有45天考雅思，每天40分钟，复习近三天的错词";
 assert.equal(examDays(prompt),45);
 assert.deepEqual(readIntent(prompt,{minutes:10,days:7,scope:"wrong",minimum:1}),{minutes:40,days:3,scope:"wrong",minimum:1});
});

test("a spelling variant is never presented as a false distractor",()=>{
 const entries=JSON.parse(readFileSync(new URL("./data/reviewed-synonyms.json",import.meta.url),"utf8")).entries;
 const terms=distinctSynonyms("atmosphere",entries.atmosphere.items).map(s=>s.term);
 assert.ok(terms.includes("ambience")&&!terms.includes("ambiance")&&terms.includes("mood"));
});
