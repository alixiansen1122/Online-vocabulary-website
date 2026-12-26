import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fixtureDB} from "../scripts/cloudbase-fixture.mjs";
import {checkChat,readChat,chatCategory} from "../cloudfunctions/reader-agent/chat.js";
import {createService} from "../cloudfunctions/reader-agent/service.js";
import {metered} from "../cloudfunctions/reader-agent/meter.js";
import {chatScope,interpret} from "./agent/chatTasks.js";
import {recentPairs,chatKey,teacherKey} from "./agent/chatLibrary.js";
import {chinaDayStart} from "./studyStats.js";
import {Buffer} from "node:buffer";

const now=chinaDayStart("2026-08-09")+20000;
const words=["sky","water","run"].map((term,i)=>({id:term,term,pos:i===2?"v.":"n."}));
const learning={owner:"a",book:{id:"b",title:"Book",words,chapters:[{words,title:"自然"}]},
 stored:{viewed:{water:now,sky:now-86400000},spellingRecords:{water:{errors:3},sky:{errors:2}}}};
const history={owner:"a",events:[{bookId:"b",wordId:"water",occurredAt:now-86400000,type:"word_viewed"},
  {bookId:"b",wordId:"run",type:"spelling_attempt",occurredAt:now,correct:false,id:"event"}]};
const scope=chatScope(learning,history,now);
const parse=text=>interpret(text,learning,scope);
test("local previews honor date, threshold, count, word class and prior article without writing",()=>{
  const old=JSON.stringify(learning);
  assert.deepEqual(parse("把昨天背过的单词随机抽取30个").words.map(w=>w.id).sort(),["sky","water"]);
  assert.deepEqual(parse("把错过三次以上的单词建个生词本").words,[words[1]]);
  assert.deepEqual(parse("筛选近7天错词，练习拼写").words,[words[2]]);
  assert.equal(parse("今天只想练习名词").total,2);
  assert.equal(parse("以后每天复习20个昨天学的单词").daily,true);
  assert.equal(parse("我还有30天考试，每天能学一小时").minutes,60);
  assert.equal(parse("用第一章的单词生成一篇科幻小说").kind,"compose");
  assert.equal(parse("解释虚拟语气"),null);
  assert.deepEqual(interpret("把刚才文章里的陌生词收藏起来",learning,scope,[],"Run in water.").words,[words[2]]);
  assert.throws(()=>chatScope(learning,{owner:"other",events:[]},now));
  assert.equal(JSON.stringify(learning),old);
});
const chat={mode:"chat",question:"解释一下",materials:"sky",history:[{question:"Why?",reply:"Because."}],
  teacher:"简洁",stream:{id:crypto.randomUUID(),key:Buffer.alloc(32,1).toString("base64")}};
test("bounded context excludes interrupted replies, sensitive request fields and forged identity",()=>{
  assert.throws(()=>checkChat({...chat,uid:"someone"}));
  assert.throws(()=>checkChat({...chat,history:[{role:"system",content:"unsafe"}]}));
  assert.throws(()=>checkChat({...chat,materials:"a".repeat(5501)}));
  assert.throws(()=>checkChat({...chat,stream:{id:"",key:""}}));
  assert.notEqual(chatKey("a","b"),chatKey("c","b"));
  assert.notEqual(teacherKey("a"),teacherKey("b"));
  assert.equal(recentPairs(Array(12).fill(chat.history[0])).length,6);
  assert.deepEqual(recentPairs([{...chat.history[0],stopped:true}]),[]);
  assert.deepEqual(["问候","写故事","作文批改"].map(chatCategory),[1,2,3]);
});
const raw='data: {"choices":[{"delta":{"content":"天空"}}]}\r\n\r\ndata: {"choices":[{"delta":{"content":" sky"},"finish_reason":"stop"}],"usage":{"total_tokens":12}}\n\ndata: [DONE]\n\n';
test("stream UTF-8 boundaries, no partial success on dropped response or tool calls",async()=>{
  const chunks=Buffer.from(raw);
  const out=[];
  const value=await readChat({body:Array.from(chunks,b=>Uint8Array.of(b))},t=>out.push(t));
  assert.equal(value.content.text,"天空 sky");
  assert.ok(out.includes("天空"));
  assert.equal(value.tokens,12);
  await assert.rejects(readChat(new Response(raw.split("\r")[0])));
  await assert.rejects(readChat(new Response(raw.replace('"content":','"tool_calls":'))));
});
test("authenticated stream is encrypted, user isolated, cancellable and cleaned; no duplicate metering",async t=>{
  const {db,asUser}=await fixtureDB();
  t.after(()=>db.close());
  await db.exec("create table auth.users(sub text,type text);insert into auth.users values('alice','external'),('bob','external')");
  for(const name of ["studio","support","membership","coach-meter","chat-stream","chat-stream"])
    await db.exec(readFileSync(new URL("../cloudbase/"+name+".sql",import.meta.url),"utf8"));
  await db.exec("insert into public.coach_policy(secret_hash,opened) values(sha256('fixture'::bytea),true)");
  const recv=async(u,s=false)=>(await asUser(u,"select reader_chat_receive($1,$2) as x",[chat.stream.id,s])).rows[0].x;
  async function rpc(uid,p){
    const fn=["publish","clear"].includes(p.op)?"reader_chat_publish":"reader_coach_meter";
    return (await db.query("select "+fn+"($1,$2,$3) x",["fixture",uid,JSON.stringify(p)])).rows[0].x;
  }
  const service=createService({config:{key:"test"},request:async(_,init)=>{
    const json=JSON.parse(init.body);
    assert.ok(json.stream);
    assert.ok(!init.body.includes(chat.stream.key));
    assert.deepEqual(json.messages.map(m=>m.role),["system","user","assistant","user"]);
    return new Response(raw);
  }});
  const send=fn=>metered(chat,{uid:"alice"},fn,rpc,{});
  const result=await send(async(input,identity)=>{
    await identity.onText("一段私密内容");
    assert.equal((await recv("bob")).chunk,null);
    assert.equal((await recv("bob",true)).cancelled,false);
    const chunk=(await recv("alice")).chunk;
    assert.ok(chunk&&!chunk.includes("私密"));
    const bytes=Buffer.from(chunk,"base64");
    const key=await crypto.subtle.importKey("raw",Buffer.from(chat.stream.key,"base64"),"AES-GCM",false,["decrypt"]);
    assert.equal(new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12)},key,bytes.slice(12))),"一段私密内容");
    return service(input,identity);
  });
  assert.equal(result.content.text,"天空 sky");
  assert.equal((await recv("alice")).chunk,null);
  assert.deepEqual((await rpc("alice",{op:"status"})).used,[1,0,0]);
  const stopped=await send(async(_,identity)=>{
    await identity.onText("first");
    assert.ok((await recv("alice",true)).cancelled);
    await new Promise(r=>setTimeout(r,810));
    await identity.onText("next");
    assert.fail("not cancelled");
  });
  assert.equal(stopped.error,"STOPPED");
  assert.equal((await recv("alice")).chunk,null);
  await assert.rejects(asUser("bob","select * from reader_chat_chunks"));
});
