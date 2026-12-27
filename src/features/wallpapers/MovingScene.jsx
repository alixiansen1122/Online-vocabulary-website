import {useEffect,useRef} from "react";
import {start} from "./renderer.js";

export default function MovingScene({scene}){
  const root=useRef(null);
  useEffect(()=>{
    const container=root.current;
    const canvas=container.querySelector("canvas");
    const video=container.querySelector("video");
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    const controller=new AbortController();
    let raf,paint,loading=false,disposed=false,mode="",last=0,time=0,slow=0;
    const visible=()=>!document.hidden&&!reduced.matches&&!disposed;
    const show=next=>{
      mode=next;
      container.dataset.motion=next;
    };
    function fallback(){
      if(disposed||mode==="video")return;
      show("video");
      cancelAnimationFrame(raf);
      controller.abort();
      paint=null;
      video.src=scene.video;
      if(visible())void video.play().catch(()=>{});
    }
    function tick(now){
      if(!visible())return;
      const elapsed=now-last;
      if(!last||elapsed>=1000/30-1){
        // Use the decoded loop on devices where real-time rendering struggles.
        slow=last&&elapsed>100?slow+1:0;
        if(slow>=10){fallback();return;}
        if(last)time+=Math.min(120,elapsed)*.001;
        last=now;
        paint(time);
        if(!mode)show("webgl");
      }
      raf=requestAnimationFrame(tick);
    }
    async function load(){
      if(loading||!visible())return;
      loading=true;
      const w=Math.max(window.innerWidth,window.innerHeight*16/9);
      const h=Math.min(900,Math.ceil(w*Math.min(window.devicePixelRatio,1.5)/32)*18);
      try{
        paint=await start(canvas,h*16/9,h,scene.id,scene.motion,controller.signal);
        if(!controller.signal.aborted)run();
      }catch{
        if(!controller.signal.aborted)fallback();
      }
    }
    function run(){
      cancelAnimationFrame(raf);
      last=0;
      if(!visible())video.pause();
      else if(mode==="video")void video.play().catch(()=>{});
      else raf=requestAnimationFrame(paint?tick:load);
    }
    canvas.addEventListener("webglcontextlost",fallback);
    document.addEventListener("visibilitychange",run);
    reduced.addEventListener("change",run);
    run();
    return ()=>{
      disposed=true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("webglcontextlost",fallback);
      document.removeEventListener("visibilitychange",run);
      reduced.removeEventListener("change",run);
      controller.abort();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  },[scene]);
  return <div className="pixel-view" ref={root} aria-hidden="true">
    <img src={scene.url} alt="" draggable={false}/>
    <canvas/>
    <video muted loop playsInline preload="none" poster={scene.url}/>
  </div>;
}
