import { useEffect, useState } from "react";
import { Check, LoaderCircle, X } from "lucide-react";
import { beginSocial } from "./social.js";
import { PhoneBinding } from "./PhoneLogin.jsx";
import { readerThemeStyle, DEFAULT_BACKGROUND_COLOR } from "../core/readerSettings.js";

function ProviderIcon({ id }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
    {id === "qq" ? <path fill="#1296db" d="M12 1.5c-4 0-6.3 3.3-6.3 7.2 0 .8-.7 1.2-.5 2.2C3.4 13.7 2 18 3 18.5c.6.3 1.7-1 2.6-2 .4 1.3 1 2.3 1.9 3.1-1.4.4-2.4 1-2.4 1.8 0 1.5 4.7 1.7 6.9.4 2.2 1.3 6.9 1.1 6.9-.4 0-.8-1-1.4-2.4-1.8.9-.8 1.5-1.8 1.9-3.1.9 1 2 2.3 2.6 2 1-.5-.4-4.8-2.2-7.6.2-1-.5-1.4-.5-2.2 0-3.9-2.3-7.2-6.3-7.2Z"/> : <>
      <g fill="#07b65b">
        <path d="M10 2.5c-5 0-9 3.2-9 7.3 0 2.3 1.3 4.3 3.5 5.7l-.9 3 3.2-1.9c.8.3 1.6.5 2.4.5-.3-.7-.5-1.4-.5-2.2 0-4.1 3.7-7.3 8.2-7.3l1.7.1C17.5 4.7 14.1 2.5 10 2.5Z"/>
        <path d="M23.5 15c0-3.4-3.1-6.1-6.9-6.1S9.7 11.6 9.7 15s3.1 6.1 6.9 6.1c.9 0 1.7-.1 2.5-.4l2.6 1.5-.7-2.5a5.8 5.8 0 0 0 2.5-4.7Z"/>
      </g>
      <g fill="white"><circle cx="6.7" cy="7.7" r="1.1"/><circle cx="13" cy="7.7" r="1.1"/><circle cx="14" cy="13.5" r=".95"/><circle cx="19" cy="13.5" r=".95"/></g>
    </>}
  </svg>;
}

export function ProviderButtons({ social, pending, disabled, linked = [], start, binding }) {
  return <div className="grid grid-flow-col auto-cols-fr gap-3">
    {social.map(p => {
      const done = linked.some(identity => identity.id === p.id);
      return <button type="button" key={p.id} disabled={disabled || done} onClick={() => start(p)}
        className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-sm font-bold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60">
        {pending === p.id ? <LoaderCircle size={20} className="animate-spin"/> : done ? <Check size={20}/> : <ProviderIcon id={p.id}/>}
        {done ? p.label+"已绑定" : binding ? "绑定"+p.label : p.label+"登录"}
      </button>;
    })}
  </div>;
}

export function LinkedAccounts({ social, client, uid, result, close, smsEnabled }) {
  const [linked, setLinked] = useState(null);
  const [pending, setPending] = useState("");
  const [error, setError] = useState(result?.error || "");
  useEffect(() => {
    if (!social.length) return;
    let alive = true;
    client.auth.getUserIdentities().then(({data,error})=>{
      if (error) throw error;
      if (alive) setLinked(data.identities || []);
    }).catch(()=>{
      if (alive) setError("暂时无法读取绑定状态，请稍后重新打开。");
    });
    return () => { alive=false; };
  }, [client, social]);
  async function bind(p) {
    setPending(p.id);
    setError("");
    try { await beginSocial(client, p, {uid}); }
    catch { setError("暂时无法打开"+p.label+"授权页，请稍后重试。"); setPending(""); }
  }
  return <div role="dialog" aria-modal="true" aria-label="登录方式" style={readerThemeStyle(DEFAULT_BACKGROUND_COLOR)}
    className="reader-theme fixed inset-0 z-[100] grid place-items-center overflow-auto bg-black/40 p-5"
    onKeyDown={e=>{if(e.key==="Escape" && !pending) close();}}>
    <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">登录方式</h2>
        <button autoFocus type="button" aria-label="关闭登录方式" className="rounded-lg p-2" disabled={!!pending} onClick={close}><X size={20}/></button>
      </div>
      <p className="my-4 text-sm leading-6 text-slate-600">绑定后可以用同一账号继续学习。绑定不会合并两个账号的记录，也不会转移会员权益。</p>
      {!!social.length && <ProviderButtons social={social} pending={pending} disabled={!linked || !!pending} linked={linked || []} start={bind} binding/>}
      {(error || result?.notice) && <p className="mt-3 text-sm" role={error ? "alert" : "status"}>{error || result.notice}</p>}
      {smsEnabled && <PhoneBinding auth={client.auth} uid={uid} pending={pending} setPending={setPending}/>}
    </div>
  </div>;
}
