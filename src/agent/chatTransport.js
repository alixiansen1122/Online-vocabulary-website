// CloudBase event functions return the final answer. Read authenticated
// encrypted snapshots while it runs. Never re-issue a generation on failure.
export async function chatTransport(user,input,onText,signal){
  const {agent,chatReceive}=user;
  const stream=chatReceive&&globalThis.crypto?.subtle?{
    id:crypto.randomUUID(),key:btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  }:null;
  const bytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
  let timer,done=false,previous;
  async function poll(){
    if(done||signal.aborted)return;
    try{
      const {chunk}=await chatReceive(stream.id,false);
      if(chunk&&chunk!==previous){
        const data=bytes(chunk);
        const key=await crypto.subtle.importKey("raw",bytes(stream.key),"AES-GCM",false,["decrypt"]);
        const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:data.slice(0,12)},key,data.slice(12));
        if(!done&&!signal.aborted)onText(new TextDecoder().decode(plain));
        previous=chunk;
      }
      if(!done&&!signal.aborted)timer=setTimeout(poll,820);
    }catch{/* The authenticated final response remains available. */}
  }
  const stop=()=>{
    clearTimeout(timer);
    if(stream)chatReceive(stream.id,true).catch(()=>{});
  };
  signal.throwIfAborted();
  signal.addEventListener("abort",stop,{once:true});
  if(stream)timer=setTimeout(poll,950);
  try{
    const result=await agent({...input,stream});
    signal.throwIfAborted();
    if(!result?.content?.text?.trim())throw Object.assign(Error(),{coachCode:"FORMAT"});
    return result.content;
  }finally{
    done=true;
    clearTimeout(timer);
    signal.removeEventListener("abort",stop);
  }
}
