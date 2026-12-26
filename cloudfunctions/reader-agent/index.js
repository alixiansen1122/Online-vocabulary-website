import cloudbase from "@cloudbase/node-sdk";
import { env } from "node:process";
import { createService } from "./service.js";

const service = createService({config:{
  key:env.AGENT_API_KEY, endpoint:env.AGENT_ENDPOINT, model:env.AGENT_MODEL,
  allowed:(env.AGENT_ALLOWED_UIDS || "").split(",").map(s=>s.trim()).filter(Boolean)
}});
export async function main(event, context) {
  try {
    const info = cloudbase.getCloudbaseContext(context);
    const uid = info.TCB_UUID;
    return await service(event,{uid, anonymous:["true","1"].includes(String(info.TCB_ISANONYMOUS_USER)) ||
      /anon/i.test(info.LOGINTYPE || "")});
  } catch {
    // Never echo request text, credentials or upstream errors to the browser.
    return {error:"无法完成云端请求，请检查账号授权、模型配置或稍后重试"};
  }
}
