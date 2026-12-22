import { useCallback, useEffect, useState } from "react";
export function useCommunity(user) {
  const [index,save]=useState();
  const [message,say]=useState("");
  const [busy,wait]=useState(false);
  const owner=user?.userId, transport=user?.transport;
  const call=useCallback(async input=>{
    const response=await transport("/api/studio",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({owner,...input})});
    const value=await response.json();
    if(!response.ok||value.error) throw Error(value.error || "请求失败，请重试");
    return value;
  },[transport,owner]);
  const refresh=useCallback(async()=>{save(await call({action:"index"}));},[call]);
  useEffect(()=>{
    if(transport) call({action:'index'}).then(save).catch(()=>say("暂时无法获取公告，请稍后刷新"));
  },[call,transport]);
  async function run(fn) {
    wait(true);say("");
    try { say(await fn() || ""); } catch(e) { say(e.message); } finally {wait(false);}
  }
  return {call,index,refresh,message,run,busy,connected:!!transport};
}
