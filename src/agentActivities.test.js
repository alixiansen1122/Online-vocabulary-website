import test from "node:test";
import assert from "node:assert/strict";
import { evidence, fragments, targets, localActivity } from "./agent/activities.js";
import { validateActivity, validateContent } from "../cloudfunctions/reader-agent/protocol.js";
const words=targets(["ice","ice tea","C++","cat","Cat","dog","stay"].map((term,id)=>({id,term})));
test("高亮优先长词，保留原文，不把 cat 匹配为 catch",()=>{
  const text="Ice TEA, ice, C++ and catch. <b>Dog</b>";
  const parts=fragments(text,words);
  assert.equal(parts.map(p=>p.text).join(""),text);
  assert.deepEqual(parts.filter(p=>p.word).map(p=>p.word.term),["ice tea","ice","C++","dog"]);
  assert.equal(words.length,5);
});
test("只统计学习者使用的词，不把教练提问算入成绩",()=>{
  const rows=evidence(words,["dog","a cat","ice","catch"]);
  assert.deepEqual(rows.filter(r=>r.examples.length).map(r=>r.word.term),["cat"]);
});
test("本地阅读结构与云端一致，拒绝多余的工具请求和错误题目",()=>{
  const input={mode:"reading",terms:["red","boat"],topic:"travel",turns:[]};
  validateActivity(input);
  const reply=localActivity(input);
  validateContent("reading",reply);
  assert.throws(()=>validateContent("reading",{...reply,answer:4}));
  assert.throws(()=>validateContent("dialogue",{reply:"hi",tool:"write"}));
  assert.throws(()=>validateActivity({...input,turns:["learner"]}));
});

import { createService } from "../cloudfunctions/reader-agent/service.js";
test("模型对话和阅读走纯文本 JSON，不发送工具定义，畸形响应被拒绝",async()=>{
  const config={allowed:["a"],key:"fixture",model:"fixture",endpoint:"https://example.invalid"};
  let malformed=false;
  const service=createService({config,request:async (url,init)=>{
    assert.equal(url,config.endpoint);
    const body=JSON.parse(init.body);
    assert.ok(!body.tools);
    const input=JSON.parse(body.messages[1].content);
    const result=malformed ? {tool:"write"} : localActivity(input);
    return Response.json({choices:[{message:{content:JSON.stringify(result)}}]});
  }});
  for (const mode of ["reading","dialogue"]) {
    const input={mode,terms:["cat"],turns:[],topic:"travel"};
    assert.deepEqual((await service(input,{uid:"a"})).content,localActivity(input));
  }
  malformed=true;
  await assert.rejects(service({mode:"reading",terms:["cat"],turns:[],topic:"travel"},{uid:"a"}));
});
