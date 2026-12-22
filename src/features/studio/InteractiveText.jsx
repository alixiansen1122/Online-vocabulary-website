import { useState } from "react";
import { levelOf, lookup, passageWords } from "./learning.js";

export function InteractiveText({learning, text, term, reading=false}) {
  const [phrase,select]=useState("");
  const [status,setStatus]=useState("");
  const [marked,mark]=useState("");
  if(!learning) return <p lang="en">{text}</p>;
  const {stored,lexicon,open,toggleFavorite}=learning;
  function pick(value) { select(value.slice(0,160)); setStatus(""); }
  function selection(el) {
    const s=window.getSelection();
    return s && el.contains(s.anchorNode) && el.contains(s.focusNode) ? s.toString().trim() : "";
  }
  async function copy(value) {
    pick(value);
    mark(value);
    try {await navigator.clipboard.writeText(value);setStatus("已复制");}
    catch {setStatus("请使用系统复制");}
  }
  const exact=phrase && lookup(lexicon,phrase);
  const matches=exact ? [exact] : passageWords(lexicon,phrase);
  const target=term?.toLowerCase();
  function collocation(targetEl) {
    const phrase=selection(targetEl.parentElement) || targetEl.textContent;
    if(!targetEl.matches("span") || /\s/.test(phrase)) return phrase;
    const words=[...targetEl.parentElement.querySelectorAll("span")], index=words.indexOf(targetEl);
    for(let n=Math.min(6,words.length);n>=2;n--) {
      for(let i=Math.max(0,index-n+1);i<=Math.min(index,words.length-n);i++) {
        const range=document.createRange();
        range.setStartBefore(words[i]); range.setEndAfter(words[i+n-1]);
        const value=range.toString();
        if(lexicon.has(value.toLowerCase().replace(/\s+/g," "))) return value;
      }
    }
    return phrase;
  }
  return <>
    <p lang="en" className={reading?"study-passage":"study-sentence"}
      onMouseUp={e=>{const s=selection(e.currentTarget);if(s) pick(s);}}
      onTouchEnd={e=>{const el=e.currentTarget;setTimeout(()=>{const s=selection(el);if(s) pick(s);},100);}}
      onDoubleClick={e=>copy(collocation(e.target))}>
      {text.split(/([a-z]+(?:['’-][a-z]+)*)/ig).map((s,i)=>{
        if(i%2===0) return s;
        const w=reading && lookup(lexicon,s);
        const cls=reading ? (w ? levelOf(stored,w.id) ? "seen" : "fresh" : "") : target?.split(/\s+/).includes(s.toLowerCase()) ? "field-highlight" : "";
        return <span key={i} data-copy={marked && marked.toLowerCase().split(/\s+/).includes(s.toLowerCase()) || undefined}
          className={cls} onClick={e=>{if(!selection(e.currentTarget.parentElement)) pick(s);}}>{s}</span>;
      })}
    </p>
    {phrase && <div className="study-lookup" lang="zh">
      <div className="studio-row"><b>{phrase}</b><button type="button" onClick={()=>copy(phrase)}>复制</button>{status}
        <button type="button" onClick={()=>pick("")}>关闭</button></div>
      {!exact && matches.length>0 && <small>词库未收录完整搭配，以下为分词释义</small>}
      {!matches.length && <small>词库暂未收录</small>}
      {matches.map(w=><div key={w.id} className="studio-row"><button type="button" onClick={()=>open(w.id)}>{w.term}</button>{w.meaning}
        <button type="button" onClick={()=>toggleFavorite(w.id)}>{stored.favorites.includes(w.id)?"取消收藏":"加入生词本"}</button></div>)}
    </div>}
  </>;
}