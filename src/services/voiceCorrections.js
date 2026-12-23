import { voiceKey } from "./leda.js";

// Only public, operator-approved recordings are shared. Personal voice choices live in ReaderState.
let current;
export async function studio(user, request) {
  if (!user?.transport) throw Error("请先登录账号");
  const response = await user.transport("/api/studio", {
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({owner:user.userId, ...request}),
  });
  const value = await response.json();
  if (!response.ok || value.error) throw Error(value.error || "暂时无法连接，请稍后重试");
  return value;
}

export function attachVoices(user) {
  const session = {user, entries:new Map(), clips:new Map()};
  current = session;
  const refresh = () => {
    if (!document.hidden && user?.transport && navigator.onLine !== false) {
      refreshVoices(session).catch(()=>{ /* Offline listening still uses the packaged clips. */ });
    }
  };
  const timer = setTimeout(refresh, 600);
  window.addEventListener("online",refresh);
  document.addEventListener("visibilitychange",refresh);
  return () => {
    if (current === session) current = null;
    clearTimeout(timer);
    window.removeEventListener("online",refresh);
    document.removeEventListener("visibilitychange",refresh);
  };
}

async function refreshVoices(session) {
  const token = session.token = Symbol();
  const {items} = await studio(session.user,{action:"voices"});
  if (session.token !== token || current !== session) return;
  session.entries = new Map(items.map(item=>[item.title,item]));
}

export function correctedRecording(term, accent) {
  const session = current;
  const key = voiceKey(term,accent);
  const item = session?.entries.get(key);
  if (!item?.live) return null;
  const revision = item.id + "/" + item.version;
  if (!session.clips.has(revision)) {
    const job = studio(session.user,{action:"read",id:item.id,version:item.version}).then(row=>{
      if (!row.live || row.kind !== "voice" || row.title !== key || row.body.length > 256000) throw Error("录音版本已变更");
      const data = Uint8Array.from(atob(row.body),c=>c.charCodeAt(0));
      return new Blob([data],{type:"audio/mpeg"});
    }).catch(()=>{ session.clips.delete(revision); return null; });
    if (session.clips.size >= 12) session.clips.delete(session.clips.keys().next().value);
    session.clips.set(revision,job);
  }
  return session.clips.get(revision);
}

export async function publishVoice(user, key, body, previous) {
  if (!key || key.length>80) throw Error("词条过长");
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(key));
  const id = "voice-"+Array.from(new Uint8Array(bytes).slice(0,20), b=>b.toString(16).padStart(2,"0")).join("");
  await studio(user,{action:"publish",id,title:key,kind:"voice",version:previous?.version || 0,live:!!body,body:body || "-"});
  if (current?.user === user) await refreshVoices(current);
}
