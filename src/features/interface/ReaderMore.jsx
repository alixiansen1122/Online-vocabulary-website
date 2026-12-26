import {useState,useEffect,useRef} from "react";
import {Ellipsis,Moon,Sun,Check,Settings} from "lucide-react";
import {modes,useInterface} from "./preferences.js";

export default function ReaderMore({tools}){
  const {prefs,update}=useInterface();
  const [open,show]=useState(false);
  const root=useRef(null);
  useEffect(()=>{
    if(!open)return;
    const outside=e=>{if(!root.current?.contains(e.target))show(false);};
    const key=e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();show(false);root.current?.querySelector("button")?.focus();}};
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",key,true);
    return ()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",key,true);};
  },[open]);
  return <div className="ux-actions leaf-more" ref={root}>
    <button type="button" aria-label="更多" aria-expanded={open} title="更多 · 布局与夜间模式" onClick={()=>show(!open)}><Ellipsis size={20}/><span>更多</span></button>
    {open&&<div className="ux-pop">
      <button type="button" onClick={()=>{show(false);tools.onToggleNight();}}>{tools.dark?<Sun size={16}/>:<Moon size={16}/>}{tools.dark?"切换日间模式":"切换夜间模式"}</button>
      <strong>阅读布局</strong>
      {Object.entries(modes).map(([mode,name])=><button key={mode} type="button" aria-pressed={prefs.mode===mode} onClick={()=>{update({mode});show(false);}}>{name}模式{prefs.mode===mode&&<Check size={15}/>}</button>)}
      <button type="button" onClick={()=>{show(false);tools.configure("外观与字号");}}><Settings size={16}/>字号与动效</button>
    </div>}
  </div>;
}
