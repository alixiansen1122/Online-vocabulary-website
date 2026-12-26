import {test} from "node:test";
import assert from "node:assert/strict";
import {makeRound,scoreRound,orderPractice,undoPractice,validRound} from "./features/learn/progress.js";

const words=["a","b","c"].map((term,i)=>({term,id:term,meaning:"义"+i}));
const byId=new Map(words.map(w=>[w.id,w]));
test("专项顺序及薄弱优先保留原词书顺序和内容",()=>{
  const skills={a:{meaning:{n:8,ok:8}},b:{meaning:{n:3,ok:1}}};
  const list=orderPractice(words,"weak",skills,{});
  assert.deepEqual(list.map(w=>w.id),["b","c","a"]);
  assert.deepEqual(orderPractice(words,"sequence",skills,{}).map(w=>w.id),["a","b","c"]);
  assert.equal(orderPractice(words,"weak",skills,{c:{errors:4}})[0].id,"c");
  assert.equal(makeRound(list,"meaning",2,skills).items.length,2);
});
test("撤销仅回退本题的用时、答案和分项成绩，保留历史表现及原始快照",()=>{
  const skills={a:{meaning:{n:8,ok:5},listen:{n:2,ok:1}}};
  const initial={skills,run:makeRound(words,"meaning",2,skills)};
  const first=scoreRound(initial,0,true);
  first.run.details=[{ms:85,reason:""}];
  const second=scoreRound(first,1,false);
  second.run.details=[...first.run.details,{ms:94,reason:"误选"}];
  const undone=undoPractice(second);
  assert.deepEqual(undone,first);
  assert.deepEqual(second.skills.b.meaning,{n:1,ok:0});
  assert.deepEqual(undoPractice(undone).skills,skills);
  assert.equal(validRound(undone.run,byId),true);
  assert.equal(undoPractice(initial),initial);
});
