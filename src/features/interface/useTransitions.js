import {useCallback,useLayoutEffect,useRef} from "react";
import {transition} from "./behavior.js";
import {useInterface} from "./preferences.js";

export function useWordTransition(ref,id,book,index,hidden,favorite){
  const last=useRef(null);
  const {level}=useInterface();
  useLayoutEffect(()=>{
    const el=ref.current;
    if(!el||!id)return;
    const prev=last.current;
    const change=prev&&(prev.word!==id||book!==prev.book);
    const time=performance.now();
    last.current={word:id,book,index,time:!prev?-Infinity:change?time:prev.time,hidden,favorite};
    if(!prev||level==="off"||!el.animate)return;
    const play=(selector,frames,duration)=>{
      const node=el.querySelector(selector);
      if(!node)return;
      node.getAnimations().filter(a=>a.id==="reader-step").forEach(a=>a.cancel());
      if(frames)node.animate(frames,{id:"reader-step",duration,easing:"cubic-bezier(.2,.7,.3,1)"});
    };
    if(change){
      const t=transition(prev,id,book,index,time,level);
      const from=t?.flip?"perspective(1100px) rotateY(-10deg) translateX(12px)":"translateX("+t?.distance+"px)";
      play(".reader-detail-header",t&&[{opacity:.45,transform:from},{opacity:1,transform:"none"}],t?.ms);
    }else{
      if(prev.hidden&&!hidden)play(".field-meaning",[{opacity:0,transform:"translateY(-6px)"},{opacity:1,transform:"none"}],180);
      if(favorite&&!prev.favorite)play(".field-heading .field-star",[{transform:"scale(.82)"},{transform:"scale(1.26)"},{transform:"scale(1)"}],220);
    }
  },[id,book,index,level,hidden,favorite,ref]);
}

export function useZoomTransition(open,setOpen){
  const {level}=useInterface();
  const thumbnail=useRef(null),panel=useRef(null),closing=useRef(false);
  const frames=useCallback(()=>{
    if(level==="off"||!thumbnail.current||!panel.current?.animate)return null;
    const a=thumbnail.current.getBoundingClientRect(),b=panel.current.getBoundingClientRect();
    if(!a.width||!b.width)return null;
    const x=a.left+a.width/2-b.left-b.width/2,y=a.top+a.height/2-b.top-b.height/2;
    return [{transform:"translate("+x+"px,"+y+"px) scale("+Math.min(1,a.width/b.width)+")",opacity:.45},{transform:"none",opacity:1}];
  },[level]);
  useLayoutEffect(()=>{
    if(!open)return;
    closing.current=false;
    const values=frames();
    if(values)panel.current.animate(values,{duration:250,easing:"cubic-bezier(.2,.7,.3,1)"});
  },[open,frames]);
  const close=useCallback(()=>{
    if(closing.current)return;
    const values=frames();
    if(!values){setOpen(false);return;}
    closing.current=true;
    const el=panel.current;
    const finish=()=>{if(panel.current===el)setOpen(false);};
    el.animate(values.reverse(),{duration:185,easing:"ease-in"}).finished.then(finish,finish);
  },[frames,setOpen]);
  return {thumbnail,panel,close};
}
