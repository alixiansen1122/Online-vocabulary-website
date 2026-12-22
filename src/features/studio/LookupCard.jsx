import { useEffect, useState } from "react";
import { Check, Copy, Search, Star, X } from "lucide-react";
import { destination, includesWord, lookupKey } from "../vocabulary/notebooks.js";
import { lookup, passageWords } from "./learning.js";

const cache=new Map();
const endpoint=import.meta.env?.VITE_EXAMPLES_URL || "/api/examples";

export function LookupCard({learning,phrase,reading,copy,close,status}) {
  const {stored,lexicon,wordBooks,onSaveLookup,open}=learning;
  const term=lookupKey(phrase);
  const local=lexicon.get(term);
  const base=lookup(lexicon,term);
  const [book,choose]=useState(stored.exampleBookId);
  const target=destination(wordBooks,book);
  const [manual,edit]=useState("");
  const [result,report]=useState(()=>cache.get(term));
  const [request,query]=useState(()=>!reading && !local?.meaning && !cache.has(term)?1:0);
  const canSearch=/^[a-z][a-z '-]*$/.test(term);
  const busy=!!request && canSearch && result===undefined;
  const entry=result?.entry;
  const id=local?.id || "lookup:"+term;
  const saved=includesWord(stored,target.id,id);
  const meaning=local?.meaning || entry?.meaning || manual.trim();
  const split=!local && !entry && !busy && term.includes(" ") ? passageWords(lexicon,term) : [];
  const sourceURL=entry?.source==="爱词霸" ? "https://www.iciba.com/word?w=" : "https://dict.youdao.com/result?lang=en&word=";
  useEffect(()=>{
    if(!request || !canSearch) return;
    const controller=new AbortController();
    let active=true;
    const timer=setTimeout(async()=>{
      const timeout=setTimeout(()=>controller.abort(),9500);
      try {
        const r=await fetch(endpoint+"?mode=lookup&word="+encodeURIComponent(term),{signal:controller.signal,
          credentials:"omit",referrerPolicy:"no-referrer"});
        if(!r.ok) throw Error();
        const data=await r.json();
        if(!active) return;
        if(data.entry?.meaning) {
          if(cache.size>=150) cache.delete(cache.keys().next().value);
          cache.set(term,data);
          report(data);
        } else report({error:"没有查到完整释义"});
      } catch { if(active)report({error:"联网查询失败，请重试"}); }
      finally {clearTimeout(timeout);}
    },200);
    return ()=>{active=false;clearTimeout(timer);controller.abort();};
  },[request,term,canSearch]);

  function toggle() {
    const word=local ? {...local,meaning} : {id,term,meaning,phonetic:entry?.phonetic||"",source:"摘录",roots:[]};
    onSaveLookup(target.id,word,!saved);
  }
  return <div className="study-lookup" role="region" aria-label="选词释义" lang="zh">
    <div className="lookup-head">
      <strong>{phrase}</strong>
      <button type="button" onClick={()=>copy(phrase)} aria-label="复制选词"><Copy size={16}/>{status||"复制"}</button>
      <button type="button" onClick={close} aria-label="关闭查词"><X size={17}/></button>
    </div>
    {local?.meaning && local.meaning!==entry?.meaning && <div className="lookup-meaning">{local.pos} {local.meaning}</div>}
    {!local && base && <div>原形参考 · {base.term} · {base.meaning}</div>}
    <div aria-live="polite">
      {busy && <small>正在联网查词…</small>}
      {result?.error && <small>{result.error}</small>}
      {entry && <div className="lookup-meaning">{entry.phonetic && <small>/{entry.phonetic}/ </small>}{entry.meaning}</div>}
    </div>
    {!!split.length && <small>分词参考 · {split.map(w=>w.term+" "+w.meaning).join(" / ")}</small>}
    {!local?.meaning && !entry && !busy && !saved && <input aria-label="手填释义" maxLength={500}
      placeholder="可手填释义，也可直接收藏" value={manual} onChange={e=>edit(e.target.value)}/>}
    <div className="lookup-links">
      {canSearch && <button type="button" disabled={busy} onClick={()=>{report(undefined);query(n=>n+1);}}>
        <Search size={15}/>{result?.error?"重新查询":"联网查词"}</button>}
      <a href={sourceURL+encodeURIComponent(phrase)} target="_blank" rel="noreferrer">{entry?.source || "有道词典"} ↗</a>
      {local && (!id.startsWith("lookup:") || saved) && <button type="button" onClick={()=>open(local.id)}>查看单词</button>}
    </div>
    <div className="lookup-save">
      <select aria-label="本次添加到词书" value={target.id} onChange={e=>choose(e.target.value)}>
        {wordBooks.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}
      </select>
      <button type="button" aria-pressed={saved} title={saved?"从「"+target.title+"」移除":"添加到「"+target.title+"」"}
        disabled={busy && !local && !saved} onClick={toggle}>
        {saved?<><Check size={16}/>已加入</>:<><Star size={16}/>{target.id==="favorites"?"加入生词本":"加入词书"}</>}
      </button>
    </div>
  </div>;
}
