// Run with the staging directory printed by prepare-cloudbase-agent.mjs.
const assert=require("node:assert/strict");
const path=require("node:path");
process.env.AGENT_ALLOWED_UIDS="demo";
process.env.ZHIPU_API_KEY="fixture";
global.fetch=async()=>Response.json({choices:[{message:{content:JSON.stringify({
  examples:[{en:"The river flows.",zh:"河水流淌。"}]
})}}]});
const {main}=require(path.resolve(process.argv[2],"functions/reader-agent"));
const request={mode:"sentences",terms:["river"],topic:"Travel",turns:[]};
(async()=>{
  for(const environment of [{TCB_UUID:"demo"},JSON.stringify({TCB_UUID:"demo"})]){
    const answer=await main(request,{environment});
    assert.equal(answer.content.examples.length,1);
  }
  assert.equal((await main({...request,TCB_UUID:"demo"},{})).error,"NO_SESSION");
  assert.equal((await main(request,{environment:{TCB_UUID:"demo",TCB_ISANONYMOUS_USER:true}})).error,"DENIED");
  console.log("PASS object/string contexts, anonymous and forged UID rejection");
})();
