import {createHash} from "node:crypto";
import {validateInput} from "./service.js";
import {checkedWorkshop} from "./studio.js";
import {chatCategory} from "./chat.js";
import {relay} from "./relay.js";

export function ledger(env,request=fetch){
  return async (uid,p)=>{
    if(!env.COACH_KEY||!env.COACH_PUBLIC||!env.COACH_ENV)throw Object.assign(Error(),{code:"CONFIG"});
    const pipe=p.op==="publish"||p.op==="clear";
    const res=await request("https://"+env.COACH_ENV+".api.tcloudbasegateway.com/v1/rdb/rest/rpc/"+(pipe?"reader_chat_publish":"reader_coach_meter"),{
      method:"POST",redirect:"error",headers:{"Content-Type":"application/json",apikey:env.COACH_PUBLIC,Authorization:"Bearer "+env.COACH_PUBLIC},
      signal:AbortSignal.timeout(pipe?1700:4000),body:JSON.stringify({p_key:env.COACH_KEY,p_uid:uid,p})});
    if(!res.ok)throw Object.assign(Error(),{code:"CONFIG"});
    return res.json();
  };
}

export async function metered(input,{uid,pilot,anonymous},service,rpc,library){
  if(!uid||anonymous||/^(null|undefined|anonymous)$/i.test(uid))return {error:"DENIED"};
  if(input?.mode==="status")return rpc(uid,{op:"status",pilot});
  if(input?.mode==="metrics"){
    if(!(await rpc(uid,{op:"status",pilot})).admin)return {error:"DENIED"};
    return rpc(uid,{op:"metrics"});
  }
  validateInput(input);
  let cache;
  if(input.mode==="tutor"){
    const key=input.term.toLowerCase();
    if(Object.hasOwn(library,key)){
      if(!input.context&&!input.question&&!input.previous&&input.task==="单词精讲")
        cache=createHash("sha256").update("lesson-v1:"+library[key]).digest("hex");
      input={...input,context:(library[key]+"\n"+input.context).slice(0,1600)};
    }
  }
  const category=input.mode==="chat"?chatCategory(input.question):["article","reading"].includes(input.mode)?2:input.mode==="essay"?3:1;
  const permit=await rpc(uid,{op:"reserve",category,pilot,cache});
  if(permit.error)return {error:permit.error};
  if(cache&&permit.cached)return {content:checkedWorkshop(input,permit.cached),cached:true};
  if(!permit.ticket)return {error:"DENIED"};
  const start=Date.now();
  let result;
  const pipe=input.mode==="chat"&&input.stream?relay(input.stream,rpc,uid,permit.ticket):null;
  try{
    result=await service(input,{uid,reserved:true,...(pipe?{onText:pipe.push}:{})});
    // Complete required local queries in one round so one plan costs one request.
    if(input.mode==="plan" && result.call.tool!=="buildPlan"){
      const done=new Set([result.call,...result.additional,...input.results].map(x=>x.tool));
      for(const tool of input.filters.scope==="wrong"?["getWrongWords","getDueReviews"]:["getDueReviews"])
        if(!done.has(tool))result.additional.push({callId:"local-"+tool,tool,args:{}});
    }
    return result;
  }catch(e){
    if(e.code!=="STOPPED")throw e;
    // A learner may already have received most of the response.
    result={error:"STOPPED"};
    return result;
  }finally{
    if(pipe)await pipe.close();
    await rpc(uid,{op:"finish",ticket:permit.ticket,ok:!!result,ms:Date.now()-start,
      model:result?.model,tokens:result?.tokens,cache,content:cache?result?.content:undefined});
  }
}
