// Offline A12 experiment. Compare direct orchestration with isolated role payloads.
// No model requests. Exercise real query, planning, lesson and review logic.
import assert from "node:assert/strict";
import { run, localSteps } from "../src/agent/run.ts";
import { evaluate } from "../src/agent/evaluate.ts";
import { targets, localActivity } from "../src/agent/activities.js";
import { readIntent } from "../src/agent/intent.ts";

const now = Date.parse("2026-01-04T03:00:00Z");
const words = Array.from({length:50},(_,i)=>({id:String(i).padStart(2,"0"),term:"word"+i}));
const context = {owner:"test",book:{id:"test",words},now,records:{"04":{nextReviewAt:now}},
  history:{owner:"test",events:words.slice(0,25).map((w,i)=>({
    id:"event"+i,bookId:"test",wordId:w.id,type:"spelling_attempt",correct:false,occurredAt:now-i*3600000
  }))}};
const defaults = {minutes:10,days:7,scope:"wrong",minimum:1};
const cases = [
  ["我只有 10 分钟，帮我复习最近一周的错词",20],["改成五分钟",10],["今天到期复习",1],
  ["本书练习 3 分钟",6],["帮我练错了两次的词",0],["全书60分钟",40],["今天的错词",12]
];
async function benchmark(split,request) {
  let bytes = 0;
  function transfer(data) {
    if (!split) return data;
    const json=JSON.stringify(data);
    bytes+=Buffer.byteLength(json);
    return JSON.parse(json);
  }
  const start = performance.now();
  const output=await run(context,{request,filters:readIntent(request,defaults),
    invoke:async input=>({call:localSteps(input.filters)[input.results.length]}),
    signal:new AbortController().signal});
  const ids=output.plan.items.map(row=>row.id);
  const terms=targets(ids.map(id=>words[Number(id)])).map(w=>w.term);
  const lesson=terms.length ? localActivity(transfer({mode:"reading",terms,topic:"travel",turns:[]})) : null;
  const grade=transfer({ids,first:ids.map((id,i)=>[id,i%2===0])});
  const feedback=evaluate(grade.ids,new Map(grade.first));
  return {ms:performance.now()-start,bytes,content:{ids,lesson,feedback}};
}
const metrics=[[],[]];
for (let round=0;round<51;round++) {
  for(const [request,count] of cases) {
    const pair=[];
    for(const i of (round%2 ? [1,0] : [0,1])) {
      pair[i]=await benchmark(i,request);
      assert.equal(pair[i].content.ids.length,count);
      if (round) metrics[i].push(pair[i]);
    }
    assert.deepEqual(pair[0].content,pair[1].content);
  }
}
for(const [i,rows] of metrics.entries()) {
  rows.sort((a,b)=>a.ms-b.ms);
  console.log(i ? "isolated" : "direct",{
    runs:rows.length,medianMs:rows[Math.floor(rows.length/2)].ms.toFixed(4),
    p95Ms:rows[Math.floor(rows.length*0.95)].ms.toFixed(4),
    avgTransferBytes:Math.round(rows.reduce((n,r)=>n+r.bytes,0)/rows.length)
  });
}
