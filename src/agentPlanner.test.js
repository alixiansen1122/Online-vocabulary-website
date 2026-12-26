import test from "node:test";
import assert from "node:assert/strict";
import { buildPlan } from "./agent/planner.ts";

const row = (id,errors=0,due=false,lastWrongAt=0) => ({id,errors,due,lastWrongAt});
const data = { days:7, rows:[row("a",1),row("b",2,true),row("c",0,true)] };
const criteria = { scope:"wrong",minutes:1,days:7,minimum:1 };
const ids = p => p.items.map(r=>r.id);
test("1 分钟内只选错词，按时长和错误门槛收窄",()=>{
  assert.deepEqual(ids(buildPlan(data,criteria)),["b","a"]);
  assert.deepEqual(ids(buildPlan(data,{...criteria,scope:"due"})),["b","c"]);
  assert.deepEqual(ids(buildPlan(data,{...criteria,minimum:3})),[]);
  for(const minutes of [0,0.5,61,NaN]) assert.throws(()=>buildPlan(data,{...criteria,minutes}));
});
test("优先到期，再按错误数、时间、ID 排序，40 词硬上限",()=>{
  const rows = [row("a",3),row("y",3,false,2),row("x",3,false,2),row("z",1,true),
    ...Array.from({length:100},(_,i)=>row(String(i),1))];
  const plan = minutes=>buildPlan({rows,days:7},{...criteria,minutes});
  assert.deepEqual(ids(plan(2)), ["z","x","y","a"]);
  assert.equal(plan(60).items.length,40);
  assert.equal(plan(10).remaining,84);
  assert.deepEqual(ids(plan(5)),ids(plan(10)).slice(0,10));
});

import { rememberFirst, evaluate } from "./agent/evaluate.ts";
test("4/10 首答正确，重试仍需巩固 6 个，未作答单列",()=>{
  const words = Array.from({length:11},(_,i)=>String(i));
  let first = new Map();
  for (const id of words.slice(0,10)) {
    first = rememberFirst(first,id,Number(id)<4);
    first = rememberFirst(first,id,true);
  }
  assert.deepEqual(evaluate(words,first),{missed:words.slice(4,10),unanswered:["10"],answered:10,correct:4,reinforce:true});
});
