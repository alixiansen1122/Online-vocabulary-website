import {createCipheriv,randomBytes} from "node:crypto";
import {Buffer} from "node:buffer";

// Only encrypted, cumulative snapshots go to the temporary relay. The final
// answer always uses the normal, metered SDK response even if the relay fails.
export function relay(stream,rpc,uid,ticket){
  const key=Buffer.from(stream.key,"base64");
  let next=0,disabled=false,last="";
  async function send(op,body=""){
    try{
      const result=await rpc(uid,{op,ticket,id:stream.id,body});
      disabled=!result?.ok;
      if(result?.cancelled)return true;
    }catch{disabled=true;}
    return false;
  }
  return {
    async push(text){
      if(disabled||text===last||Date.now()<next)return;
      last=text;
      const iv=randomBytes(12);
      const cipher=createCipheriv("aes-256-gcm",key,iv);
      const data=Buffer.concat([iv,cipher.update(text,"utf8"),cipher.final(),cipher.getAuthTag()]);
      if(await send("publish",data.toString("base64")))throw Object.assign(Error("停止生成"),{code:"STOPPED"});
      next=Date.now()+780;
    },
    close:()=>send("clear")
  };
}
