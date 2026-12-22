import { candidates } from "./audit.js";
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Dexie from "dexie";
import { catalog, imageKey } from "./catalog.js";

/** @type {import("react").Context<ReturnType<typeof useGallery> | null>} */
export const GalleryContext = createContext(/** @type {ReturnType<typeof useGallery> | null} */ (null));
const cache = new Dexie("reader-art-cache-v1");
cache.version(1).stores({ images: "revision,accessed", lists: "owner" });

export function useGallery(user) {
  const owner = user?.userId;
  const transport = user?.transport;
  const [index,setIndex] = useState({ rows:[] });
  const [error,setError] = useState("");
  const [ready,setReady] = useState(false);
  const version = useRef(0);
  const call = useCallback(async input => {
    const response = await transport("/api/art", { method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ owner,...input }) });
    const value = await response.json();
    if(!response.ok || value.error) throw Error(value.error || "图册未同步");
    return value;
  },[owner,transport]);
  const refresh = useCallback(async () => {
    if(!transport) return;
    const token = ++version.current;
    try {
      const value = await call({action:"index"});
      if(token !== version.current) return;
      setIndex(value);
      setReady(true);
      setError("");
      cache.lists.put({owner,rows:value.rows}).catch(()=>{});
    } catch {
      if(token !== version.current) return;
      setError("图册未连接，当前仅显示已缓存的图片。");
      setReady(false);
    }
  },[call,owner,transport]);
  useEffect(()=>{
    if(!transport) return;
    let active=true;
    cache.lists.get(owner).then(value=>{ if(active && value) setIndex(value); }).catch(()=>{}).finally(()=>{if(active) refresh()});
    const visible=()=>{if(!document.hidden) refresh()};
    window.addEventListener("online",refresh);
    document.addEventListener("visibilitychange",visible);
    return ()=>{active=false; window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",visible)};
  },[refresh,owner,transport]);
  const load = useCallback(async row=>{
    const stored=await cache.images.get(row.revision).catch(()=>null);
    if(stored && stored.owner===owner) return stored.src;
    const {data}=await call({action:"read",term:row.term,revision:row.revision,shared:!!row.shared});
    if (!data) throw Error("未能读取图片");
    const src="data:image/webp;base64,"+data;
    const persist=async()=>{
      await cache.images.put({revision:row.revision,owner,src,accessed:Date.now()});
      const count=await cache.images.count();
      if(count>100) await cache.images.orderBy("accessed").limit(count-100).delete();
    };
    persist().catch(()=>{});
    return src;
  },[owner,call]);
  const entries = useMemo(()=>catalog(index.rows),[index]);
  return { ...entries, publisher:!!index.publisher, call, load, ready, refresh, error, signedIn:!!transport };
}

export function useCustomArt(gallery,word) {
  const options=word ? candidates(gallery,imageKey(word.term)) : [];
  const [choice,choose]=useState(null);
  useEffect(()=>{
    const seed=Math.random();
    const id=requestAnimationFrame(()=>choose({id:word?.id,seed}));
    return ()=>cancelAnimationFrame(id);
  },[word?.id]);
  const row=options.length<2 ? options[0] : choice?.id===word?.id && options[Math.floor(choice.seed*options.length)];
  const [entry,setEntry]=useState(null);
  const load=gallery.load;
  useEffect(()=>{
    if(!row) return;
    let active=true;
    load(row).then(src=>{if(active) setEntry({src,revision:row.revision})}).catch(()=>{});
    return ()=>{active=false};
  },[load,row]);
  return row && entry?.revision===row.revision ? entry : null;
}
