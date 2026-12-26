import cloudbase from "@cloudbase/node-sdk";
import { env } from "node:process";
import { createService } from "./service.js";

import {ledger,metered} from "./meter.js";
import library from "./library.json" with {type:"json"};
const service = createService({timeout:45000,config:{
  key:env.ZHIPU_API_KEY?.trim(),
  allowed:(env.AGENT_ALLOWED_UIDS || "").split(",").map(s=>s.trim()).filter(Boolean)
}});
export async function main(event, context) {
  try {
    // V2 may pass an already decoded environment. The SDK expects a JSON string.
    // Never use a UID supplied in the client event.
    const environment=context?.environment ?? context?.environ;
    const info=environment && typeof environment==="object"
      ? environment : cloudbase.getCloudbaseContext(context);

    const uid = info.TCB_UUID == null ? "" : String(info.TCB_UUID);
    if(!uid)return {error:"NO_SESSION"};
    const pilot=!!env.AGENT_ALLOWED_UIDS?.split(",").some(s=>s.trim()===uid);
    const anonymous=["true","1"].includes(String(info.TCB_ISANONYMOUS_USER)) || /anon/i.test(info.LOGINTYPE || "");
    if(!env.COACH_KEY){
      if(!pilot)return {error:"DENIED"};
      return await service(event,{uid,anonymous});
    }
    return await metered(event,{uid,pilot,anonymous},service,ledger(env),library);
  } catch (e) {
    // Never echo request text, credentials or upstream errors to the browser.
    const codes={"未授权":"DENIED","请求过于频繁":"BUSY","服务未配置":"CONFIG","无效的教练请求或响应":"FORMAT"};
    const error=["BUSY","CONFIG","UPSTREAM"].includes(e.code)?e.code:
      e.name==="TimeoutError"?"TIMEOUT":e.name==="SyntaxError"?"FORMAT":codes[e.message]||"UPSTREAM";
    console.warn("coach_error",error);
    return {error};
  }
}
