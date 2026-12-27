import {createContext,useCallback,useContext,useEffect,useRef,useState} from "react";
import {useInterface} from "../interface/preferences.js";
import {scenes} from "./scenes.js";

const Context=createContext(null);
export const WallpaperProvider=Context.Provider;
export const useWallpaper=()=>useContext(Context);

function secondsLeft(data) {
  if(!data || data.paid)return 0;
  const elapsed=Math.max(Date.now()-data.at,performance.now()-data.anchor,0);
  return Math.max(0,Math.ceil((data.remainingMs-elapsed)/1000));
}

// Never persist a trial deadline in browser settings. Refreshes and parallel devices
// get the same window from the server, including when the browser clock changes.
export function useLiveWallpaper(user,member){
  const {notify}=useInterface();
  const owner=user?.userId;
  const transport=owner?.startsWith("cloudbase:")&&user?.transport;
  const [grant,setGrant]=useState(null);
  const [busy,setBusy]=useState(false);
  const [warning,warn]=useState("");
  const sequence=useRef(0);
  const pending=useRef(false);
  const request=useCallback(async (action,scene)=>{
    if(!transport||pending.current)return;
    const edit=action!=="wall.status";
    const seq=++sequence.current;
    if(edit){pending.current=true;setBusy(true);}
    const at=Date.now(),anchor=performance.now();
    try{
      const response=await transport("/api/wallpaper",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({owner,action,scene})});
      const data=await response.json();
      if(!response.ok||typeof data.paid!=="boolean"||!Number.isFinite(data.remainingMs))throw Error();
      if(seq!==sequence.current)return;
      warn("");
      setGrant({...data,at,anchor});
      if(action==="wall.select"&&!data.scene)notify("今天的试用已结束，明天可以再试。");
      else if(action==="wall.select"&&!data.paid)notify("已开启试用，今日所有壁纸共用 60 秒。");
      else if(edit)notify(data.scene?"动态壁纸已启用":"已关闭动态壁纸");
    }catch{
      if(seq!==sequence.current)return;
      warn("壁纸服务暂时无法连接");
      if(edit)notify("壁纸更改未同步，请联网后重试");
    }finally{
      if(edit){pending.current=false;setBusy(false);}
    }
  },[transport,owner,notify]);
  useEffect(()=>{
    if(!transport)return;
    const refresh=()=>{if(!document.hidden)void request("wall.status");};
    refresh();
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("online",refresh);
    return ()=>{
      document.removeEventListener("visibilitychange",refresh);
      window.removeEventListener("online",refresh);
    };
  },[request,transport,member]);
  useEffect(()=>{
    if(!grant||grant.paid||!grant.used)return;
    const timer=setTimeout(()=>request("wall.status"),Math.max(500,grant.resetMs+250));
    return ()=>clearTimeout(timer);
  },[grant,request]);
  useEffect(()=>{
    if(!grant||grant.paid||!grant.remainingMs)return;
    function expire(){
      if(secondsLeft(grant)>0)return;
      setGrant(current=>current===grant?{...current,scene:null,remainingMs:0,resetMs:grant.resetMs-(Date.now()-grant.at)}:current);
      if(grant.scene)notify("今天的壁纸试用已结束，已恢复原背景。");
    }
    const timer=setTimeout(expire,Math.max(0,grant.remainingMs-(performance.now()-grant.anchor))+15);
    document.addEventListener("visibilitychange",expire);
    return ()=>{clearTimeout(timer);document.removeEventListener("visibilitychange",expire);};
  },[grant,notify]);
  const running=secondsLeft(grant)>0;
  const scene=(grant?.paid?member:running)?scenes.find(s=>s.id===grant.scene):null;
  const exhausted=!member&&grant?.used&&!running;
  return {scene,member,grant,exhausted,running,busy,warning,connected:!!transport,
    choose:id=>request("wall.select",id),retry:()=>request("wall.status"),
    clear:()=>{if(grant?.scene)void request("wall.clear");}};
}

export function useTrialSeconds(grant){
  const [time,setTime]=useState(()=>secondsLeft(grant));
  useEffect(()=>{
    if(!grant?.remainingMs)return;
    const update=()=>setTime(secondsLeft(grant));
    const id=setInterval(update,250);
    return ()=>clearInterval(id);
  },[grant]);
  return Math.min(time,secondsLeft(grant));
}
