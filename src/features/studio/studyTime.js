import {useInterface} from "../interface/preferences.js";
import {restClock} from "../interface/behavior.js";
import {useEffect,useRef} from "react";
import {chinaDateKey} from "../../studyStats.js";

const key=(owner,date)=>"reader:time:v1:"+owner+":"+date;
export function hours(owner,date){
  try{
    const data=JSON.parse(localStorage.getItem(key(owner,date)));
    if(Array.isArray(data)&&data.length===24&&data.every(x=>Number.isFinite(x)&&x>=0))return data;
  }catch{/* ignore */}
  return Array(24).fill(0);
}
export function duration(ms){
  const seconds=Math.floor(ms/1000);
  if(seconds<60)return seconds+" 秒";
  const minutes=Math.floor(seconds/60);
  return minutes<60?minutes+" 分钟":Math.floor(minutes/60)+" 时 "+minutes%60+" 分";
}
export function record(owner,from,to){
  if(to<=from||to-from>15000)return;
  while(from<to){
    const date=chinaDateKey(from),hour=new Date(from+28800000).getUTCHours();
    const end=Math.min(to,from+3600000-from%3600000);
    const data=hours(owner,date);
    data[hour]=Math.min(3600000,data[hour]+end-from);
    try{localStorage.setItem(key(owner,date),JSON.stringify(data));}catch{/* ignore */}
    from=end;
  }
}
export function useStudyTime(owner,enabled){
  const {prefs,notify}=useInterface();
  const rest=useRef({ms:0,at:0});
  useEffect(()=>{
    if(!enabled)return;
    let last=Date.now(),until=0;
    function tick(){
      const now=Date.now();
      const end=Math.min(now,until);
      if(now-last<=15000&&end>last){
        record(owner,last,end);
        if(prefs.rest){
          rest.current=restClock(rest.current,now,end-last);
          if(rest.current.remind)notify("已连续学习 40 分钟，放松一下眼睛吧。");
        }
      }
      last=now;
    }
    function interact(e){
      if(!e.isTrusted||document.hidden||!document.hasFocus()||document.querySelector("dialog[open]"))return;
      if(Date.now()>=until)tick();
      until=Date.now()+60000;
    }
    function pause(){tick();until=0;}
    const events=["keydown","pointerdown","wheel","touchmove"];
    events.forEach(name=>window.addEventListener(name,interact,{capture:true,passive:true}));
    window.addEventListener("blur",pause);
    window.addEventListener("pagehide",pause);
    document.addEventListener("visibilitychange",pause);
    const timer=setInterval(tick,5000);
    return ()=>{
      pause();clearInterval(timer);
      events.forEach(name=>window.removeEventListener(name,interact,true));
      window.removeEventListener("blur",pause);
      window.removeEventListener("pagehide",pause);
      document.removeEventListener("visibilitychange",pause);
    };
  },[owner,enabled,prefs.rest,notify]);
}
