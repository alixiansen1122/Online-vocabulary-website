import assert from "node:assert/strict";
import test from "node:test";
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
