import {MotionConfig,useReducedMotion} from "framer-motion";
import {motionLevel} from "./behavior.js";
import "./motion.css";
import {useCallback,useEffect,useMemo,useState} from "react";
import {Check,Undo2,X} from "lucide-react";
import {InterfaceContext,defaults} from "./preferences.js";
import {keyFor,read,write} from "../learn/progress.js";
import "./experience.css";

function Snackbar({message,close}){
  useEffect(()=>{
    if(!message)return;
    const timer=setTimeout(close,message.undo?6500:2200);
    return ()=>clearTimeout(timer);
  },[message,close]);
  if(!message)return null;
  return <div className="ux-toast" role="status"><Check size={16}/><span>{message.text}</span>
    {message.undo&&<button type="button" onClick={()=>{close();message.undo();}}><Undo2 size={15}/>撤销</button>}
    <button aria-label="关闭消息" type="button" onClick={close}><X size={16}/></button></div>;
}
export default function Experience({owner,children}){
  const key=keyFor(owner,"ui");
  const [prefs,set]=useState(()=>({...defaults,...read(key,{})}));
  const [message,send]=useState(null);
  const close=useCallback(()=>send(null),[]);
  const notify=useCallback((text,undo)=>send(old=>old?.undo&&!undo?old:{text,undo}),[]);
  const update=useCallback(patch=>{
    const next={...prefs,...patch};
    set(next);
    if(!write(key,next))notify("存储空间不足，此次更改只在当前页面有效");
    else if(!Object.hasOwn(patch,"aux"))notify("已保存到本机");
    if(patch.resume===false)write(keyFor(owner,"location"),null);
  },[key,owner,prefs,notify]);
  const level=motionLevel(prefs,useReducedMotion());
  const value=useMemo(()=>({owner,prefs,update,notify,level}),[owner,prefs,update,notify,level]);
  useEffect(()=>{
    const viewport=window.visualViewport;
    const resize=()=>document.documentElement.style.setProperty("--ux-height",(viewport?.height||window.innerHeight)+"px");
    resize();viewport?.addEventListener("resize",resize);
    return ()=>{viewport?.removeEventListener("resize",resize);document.documentElement.style.removeProperty("--ux-height");};
  },[]);
  return <InterfaceContext.Provider value={value}>
    <MotionConfig reducedMotion={level==="off"?"always":"user"}>
    <div className="ux-scope" data-level={level} data-view={prefs.mode} data-compact={prefs.compact} data-motion={level!=="off"} style={{"--ux-aux":prefs.aux/100}}>
      {children}
      <Snackbar message={message} close={close}/>
    </div>
    </MotionConfig>
  </InterfaceContext.Provider>;
}
