import {test} from "node:test";
import assert from "node:assert/strict";
import {makeRound,scoreRound,orderPractice,undoPractice,validRound} from "./features/learn/progress.js";

import {motionLevel,restClock,BREAK_INTERVAL,milestones,timeOfDay,transition} from "./features/interface/behavior.js";
import {prepareSmart,recommend} from "./features/interface/smart.js";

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

test("动效沿用旧开关、尊重系统偏好，快切时不排队",()=>{
  assert.equal(motionLevel({}),"gentle");
  assert.equal(motionLevel({motion:false}),"off");
  assert.equal(motionLevel({rich:true}),"rich");
  assert.equal(motionLevel({rich:true},true),"off");
  const prev={time:50,book:"A",word:"a",index:1};
  assert.equal(transition(prev,"b","A",2,150,"gentle"),null);
  assert.equal(transition(prev,"b","A",2,250,"off"),null);
  assert.equal(transition(prev,"b","A",0,250,"gentle").direction,-1);
  assert.equal(transition(prev,"b","A",2,250,"rich").distance,22);
  assert.equal(transition(prev,"a","B",1,250,"gentle").flip,true);
});
test("山景按本地时段切换，连续天数奖励与休息提醒按阈值触发",()=>{
  const periods=[4,6,12,18].map(h=>timeOfDay(new Date(2026,2,1,h)));
  assert.deepEqual(periods,["evening","morning","afternoon","evening"]);
  assert.deepEqual(milestones(30).map(m=>m.earned),[true,true,false]);
  assert.equal(milestones(100)[2].earned,true);
  const before={at:0,ms:BREAK_INTERVAL-5000};
  assert.equal(restClock(before,5000,5000).remind,true);
  assert.equal(restClock(before,301000,5000).ms,5000);
});
test("智能题组优先到期、易错、近期浏览，词头去重，最多二十词",()=>{
  const list=Array.from({length:30},(_,i)=>({id:"w"+i,term:"word"+i,meaning:"义"+i}));
  const stored={viewed:Object.fromEntries(list.map((w,i)=>[w.id,i+1])),spellingRecords:{w1:{errors:2}}};
  const snapshot=structuredClone(stored);
  const run=recommend({words:list},stored,{},[list[4],list[4]]);
  assert.equal(run.items.length,20);
  assert.deepEqual(run.items.slice(0,3).map(w=>w.id),["w4","w1","w29"]);
  assert.deepEqual(stored,snapshot);
  assert.equal(recommend({words},{viewed:{},spellingRecords:{}},{},[]).items.length,0);
});
test("智能复习沿用未完成断点，不覆盖异常的本机进度",()=>{
  let raw=JSON.stringify({run:makeRound(words,"meaning",2,{}),skills:{}});
  const original=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  let writes=0;
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:()=>raw,setItem:()=>writes++}});
  try{
    const start=()=>prepareSmart("test",{id:"main",words},{viewed:{a:Date.now()},spellingRecords:{}});
    assert.equal(start(),"");
    raw="{";
    assert.match(start(),/无法读取/);
    assert.equal(writes,0);
    raw=null;
    assert.equal(start(),"");
    assert.equal(writes,1);
  }finally{
    if(original)Object.defineProperty(globalThis,"localStorage",original);
    else delete globalThis.localStorage;
  }
});
