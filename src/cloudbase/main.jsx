import Skeleton from "../features/interface/Skeleton.jsx";
import { providers, takeCallback, finishSocial } from "./social.js";
import { loginStorage } from "./loginStorage.js";
import { Suspense } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import "../reader-theme.css";
import "../mobile.css";
import AccountGate from "./AccountGate.jsx";

const env = import.meta.env.VITE_CLOUDBASE_ENV_ID?.trim();
const accessKey = import.meta.env.VITE_CLOUDBASE_PUBLISHABLE_KEY?.trim();
const region = import.meta.env.VITE_CLOUDBASE_REGION?.trim() || "ap-shanghai";

const social = providers.filter(p => p.id === "qq"
  ? import.meta.env.VITE_QQ_LOGIN === "true" : import.meta.env.VITE_WECHAT_LOGIN === "true");
let callback = takeCallback(env, social);

async function initialize() {
  if (!env || !accessKey) return null;
  const { default: cloudbase } = await import("@cloudbase/js-sdk");
  const storage = loginStorage(env);
  const app = cloudbase.init({ storage, env, region, accessKey, persistence: "local",
    auth: { detectSessionInUrl:false } });
  const auth = app.auth();
  const socialResult = callback && await finishSocial(auth, callback);
  callback = null;
  const agent = import.meta.env.VITE_READER_AGENT === "true" ? async data => {
    let result;
    try{
      ({result}=await app.callFunction({name:"reader-agent",data},{timeout:60000}));
      if(typeof result==="string")result=JSON.parse(result);
    }catch{throw Object.assign(Error("无法连接教练"),{coachCode:"NETWORK"});}
    if (!result || result.error) throw Object.assign(Error("教练服务暂时不可用"),{coachCode:result?.error||"UPSTREAM"});
    if(!["status","metrics"].includes(data.mode))window.dispatchEvent(new Event("coach-usage"));
    return result;
  } : undefined;
  return { env, region, storage, agent, auth, socialResult, db: app.rdb(), syncOrders: () => app.callFunction({name:'reader-afdian',data:{action:'sync'}}) };
}

// Preserve existing sessions. A clean visitor can choose local study without downloading the SDK.
let pending;
function loadClient() {
  return pending ??= initialize().catch(error => { pending = null; throw error; });
}
function mayHaveSession() {
  try { return localStorage.length > 0 || sessionStorage.length > 0; }
  catch { return true; }
}
createRoot(document.getElementById("root")).render(<Suspense fallback={<Skeleton/>}><AccountGate env={env} loadClient={env && accessKey ? loadClient : null} social={social} resume={!!callback || mayHaveSession()} /></Suspense>);
