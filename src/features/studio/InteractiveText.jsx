import { fragments } from "../../agent/activities.js";
import { useState } from "react";
import { LookupCard } from "./LookupCard.jsx";
import "./lookup.css";
import { levelOf, lookup } from "./learning.js";

export function InteractiveText({learning, text, term, targets, reading=false, active=true, activate}) {
  const [phrase,select]=useState("");
  const [status,setStatus]=useState("");
  const [marked,mark]=useState("");
  if(!active && phrase) select("");
  if(!learning) return <p lang="en">{text}</p>;
  const {stored,lexicon}=learning;
  function pick(value) {
    const clean=value.trim().replace(/^[^a-z]+|[^a-z]+$/gi,"").replace(/\s+/g," ");
    if(clean) activate?.();
    select(clean.length<=100 ? clean : "");
    setStatus(clean.length>100?"请选择较短的单词或短语":"");
  }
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
      {(targets?fragments(text,targets.map(term=>({term}))):[{text}]).map(({text:part,word},index)=>part.split(/([a-z]+(?:['’-][a-z]+)*)/ig).map((s,i)=>{
        if(i%2===0) return s;
        const w=reading && lookup(lexicon,s);
        const cls=word?"field-highlight":reading ? (w ? levelOf(stored,w.id) ? "seen" : "fresh" : "") : target?.split(/\s+/).includes(s.toLowerCase()) ? "field-highlight" : "";
        return <span key={index+"-"+i} data-copy={marked && marked.toLowerCase().split(/\s+/).includes(s.toLowerCase()) || undefined}
          className={cls} onClick={e=>{if(!selection(e.currentTarget.parentElement)) pick(s);}}>{s}</span>;
      }))}
    </p>
    {!phrase && status && <small className="study-lookup">{status}</small>}
    {phrase && <LookupCard key={phrase} learning={learning} phrase={phrase} reading={reading} status={status}
      copy={copy} close={()=>{pick("");mark("");}}/>}
  </>;
}