import assert from "node:assert/strict";
import test from "node:test";
import { run } from "./agent/run.ts";
import { createService } from "../cloudfunctions/reader-agent/service.js";

const config={allowed:["test"],key:"fake-test-key"};
const identity={uid:"test"};
const chat={mode:"dialogue",terms:["river"],topic:"travel",turns:[]};
const plan={mode:"plan",request:"复习最近一周的错词",profile:null,results:[],
  filters:{days:7,scope:"wrong",minutes:10,minimum:1}};
function response(message,finish_reason="stop") {
  return Response.json({choices:[{message,finish_reason}],usage:{total_tokens:12}});
}

test("只请求智谱免费模型，关闭跳转，不允许客户端指定模型或地址",async()=>{
  let calls=0;
  const invoke=createService({config,request:async(url,options)=>{
    calls++;
    assert.equal(url,"https://open.bigmodel.cn/api/paas/v4/chat/completions");
    assert.equal(options.headers.Authorization,"Bearer fake-test-key");
    assert.equal(options.redirect,"error");
    const body=JSON.parse(options.body);
    assert.equal(body.model,"glm-4.7-flash");
    assert.equal(body.response_format,undefined);
    assert.equal(body.thinking.type,"disabled");
    assert.equal(body.stream,false);
    assert.ok(!options.body.includes(config.key));
    return response({content:'```json\n{"reply":"What did you see by the river?"}\n```'});
  }});
  await assert.rejects(invoke({...chat,model:"glm-4.7-flashx"},identity));
  await assert.rejects(invoke({...plan,endpoint:"https://example.invalid"},identity));
  const result=await invoke(chat,identity);
  assert.equal(result.content.reply,"What did you see by the river?");
  assert.equal(result.tokens,12);
  assert.equal(calls,1);
});

test("智谱工具选择只展示下一步合法操作，拒绝未取得的候选集合",async()=>{
  const offered=[];
  const invoke=createService({config,request:async(_,options)=>{
    const body=JSON.parse(options.body);
    assert.equal(body.tool_choice,"auto");
    offered.push(body.tools.map(t=>t.function.name));
    const args={scope:"wrong",minutes:10,due:"d1",candidates:"w1"};
    return response({tool_calls:[{id:"call_1",function:{name:"buildPlan",arguments:JSON.stringify(args)}}]},"tool_calls");
  }});
  await assert.rejects(invoke(plan,identity));
  const wrong={tool:"getWrongWords",count:2};
  await assert.rejects(invoke({...plan,results:[wrong]},identity));
  const result=await invoke({...plan,results:[wrong,{tool:"getDueReviews",count:1}]},identity);
  assert.equal(result.call.tool,"buildPlan");
  assert.deepEqual(offered,[
    ["getLearningStats","getWrongWords","getDueReviews"],
    ["getLearningStats","getDueReviews"],["buildPlan"]
  ]);
});

test("限流或上游不可用即停止，无付费回退，错误不含凭据",async()=>{
  for(const status of [401,429,503]){
    let count=0;
    const invoke=createService({config,request:async()=>{
      count++;
      return new Response(config.key,{status});
    }});
    await assert.rejects(invoke(chat,identity),/模型服务暂不可用/);
    assert.equal(count,1);
  }
  const disabled=createService({config:{allowed:["test"]},request:()=>assert.fail("unauthorized network")});
  await assert.rejects(disabled(chat,identity),/服务未配置/);
});

test("拒绝截断输出、额外文字及夹带的工具调用",async()=>{
  const content='{"reply":"Hello"}';
  for(const reply of [
    response({content},"length"),response({content:content+" extra"}),
    response({content,tool_calls:[{id:"x"}]}),response({content},"sensitive")
  ]) await assert.rejects(createService({config,request:async()=>reply})(chat,identity));
});

test("仅主模型繁忙时切换免费 Flash，冷却一分钟后恢复主模型",async()=>{
  let time=0;
  const models=[];
  const invoke=createService({config,now:()=>time,request:async(_,options)=>{
    const body=JSON.parse(options.body);
    models.push(body.model);
    if (models.length===1) return Response.json({error:{code:"1305"}},{status:429});
    if(body.model==="glm-4-flash-250414") assert.equal(body.thinking,undefined);
    return response({content:'{"reply":"Where is the river?"}'});
  }});
  assert.equal((await invoke(chat,identity)).model,"glm-4-flash-250414");
  time=59999;
  assert.equal((await invoke(chat,identity)).model,"glm-4-flash-250414");
  time=60000;
  assert.equal((await invoke(chat,identity)).model,"glm-4.7-flash");
  assert.deepEqual(models,["glm-4.7-flash","glm-4-flash-250414","glm-4-flash-250414","glm-4.7-flash"]);
});

test("限额和鉴权错误不重试，备用模型失败即停止，所有尝试均计入上限",async()=>{
  for(const [status,code,expected] of [[429,1302,1],[429,1113,1],[401,1305,1],[429,1305,2]]) {
    let calls=0;
    const invoke=createService({config,now:()=>0,request:async()=>{
      calls++;
      return Response.json({error:{code}},{status});
    }});
    await assert.rejects(invoke(chat,identity),/模型服务暂不可用/);
    assert.equal(calls,expected);
    for(let i=expected;i<20;i++) await assert.rejects(invoke(chat,identity),/模型服务暂不可用/);
    await assert.rejects(invoke(chat,identity),/频繁/);
    assert.equal(calls,20);
  }
});

const tool=(id,name,args={})=>({id,function:{name,arguments:JSON.stringify(args)}});
test("一批查询完整校验后在本地按预算生成计划，用量只统计一次",async()=>{
  let calls=0;
  const api=createService({config,request:async()=>{
    calls++;
    return response({tool_calls:[tool("q1","getWrongWords"),tool("q2","getDueReviews")]},"tool_calls");
  }});
  const now=Date.now();
  const book={id:"book",words:[{id:"1",term:"river"}]};
  const history={owner:"test",events:[{id:"e1",bookId:book.id,wordId:"1",type:"spelling_attempt",correct:false,occurredAt:now}]};
  const result=await run({owner:"test",book,records:{},history,now},{...plan,
    invoke:data=>api(data,identity),signal:AbortSignal.timeout(3000)});
  assert.deepEqual(result.steps.map(s=>s.tool),["getWrongWords","getDueReviews","buildPlan"]);
  assert.deepEqual(result.steps.map(s=>s.tokens),[12,undefined,undefined]);
  assert.deepEqual(result.plan.items.map(item=>item.id),["1"]);
  assert.equal(calls,1);
});
test("拒绝整批含重复 ID、重复工具、非法参数或越权操作的查询",async()=>{
  for(const second of [tool("q1","getDueReviews"),tool("q2","getWrongWords"),
    tool("q2","getDueReviews",{owner:"other"}),tool("q2","deleteBook")]){
    const api=createService({config,request:async()=>response({
      tool_calls:[tool("q1","getWrongWords"),second]},"tool_calls")});
    await assert.rejects(api(plan,identity),/无效/);
  }
});

test("逐词造句需覆盖原词和中文译文，不能混入对话或伪造部分命中",async()=>{
  const input={...chat,mode:"sentences"};
  let examples=[{en:"The river flows.",zh:"河水流淌。"}];
  const api=createService({config,request:async()=>response({content:JSON.stringify({examples})})});
  assert.deepEqual((await api(input,identity)).content.examples,examples);
  await assert.rejects(api({...input,turns:["x"]},identity));
  examples=[{en:"A driver.",zh:"司机。"}];
  await assert.rejects(api(input,identity));
  examples=[];
  await assert.rejects(api(input,identity));
});
