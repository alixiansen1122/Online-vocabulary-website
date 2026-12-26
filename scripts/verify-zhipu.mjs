// Explicit, synthetic integration check. Never read real user events or print model responses.
import { createService, model } from "../cloudfunctions/reader-agent/service.js";
import { run } from "../src/agent/run.ts";
import { containsTerm } from "../src/examples.js";

const key=process.env.ZHIPU_API_KEY?.trim();
if(!key) {
  console.error("缺少服务端环境变量 ZHIPU_API_KEY。没有发出请求。");
  process.exit(2);
}
const now=Date.now();
const owner="synthetic";
const words=[{id:"1",term:"travel"},{id:"2",term:"river"}];
const history={owner,events:words.map(w=>({type:"spelling_attempt",wordId:w.id,
  id:"event"+w.id,bookId:"demo",occurredAt:now,correct:false}))};
const report={primary:model,models:[],requests:0,reportedTokens:0,missingUsage:0,stage:"plan"};
const service=createService({config:{key,allowed:[owner]},request:async(url,opts)=>{
  report.requests++;
  const result=await fetch(url,opts);
  report.lastHttpStatus=result.status;
  return result;
}});
async function invoke(payload) {
  const answer=await service(payload,{uid:owner});
  report.models.push(answer.model);
  if(answer.tokens==null) report.missingUsage++;
  else report.reportedTokens+=answer.tokens;
  return answer;
}
try {
  const result=await run({owner,history,book:{id:"demo",words},records:{},now},{
    filters:{scope:"wrong",days:7,minutes:10,minimum:1},request:"最近一周的错词，练习10分钟",
    signal:AbortSignal.timeout(30000),invoke
  });
  report.tools=result.steps.map(step=>step.tool);
  if(result.plan.items.length!==2) throw Error();
  report.stage="book";
  const starter=await run({owner,history:{owner,events:[]},book:{id:"demo",words},records:{},now},{
    filters:{scope:"book",days:7,minutes:1,minimum:1},request:"本书练习 1 分钟",
    signal:AbortSignal.timeout(30000),invoke
  });
  report.bookTools=starter.steps.map(step=>step.tool);
  if(starter.plan.items.length!==2) throw Error();
  for(const mode of ["dialogue","reading"]) {
    report.stage=mode;
    const terms=words.map(w=>w.term);
    const {content}=await invoke({mode,terms,topic:"Travel",turns:[]});
    if(mode==="dialogue") {
      report.stage="dialogue-followup";
      await invoke({mode,terms,topic:"Travel",turns:[content.reply,"I travel by boat on the river."]});
    }
    if(mode==="reading" && !terms.every(t=>containsTerm(content.passage,t))) throw Error();
  }
  report.stage="complete";
} catch {
  process.exitCode=1;
} finally {
  console.log(JSON.stringify({...report,elapsedMs:Date.now()-now}));
}
