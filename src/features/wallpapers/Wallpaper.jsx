import {lazy,Suspense} from "react";
import {Check,Play} from "lucide-react";
import {useWallpaper,WallpaperProvider,useTrialSeconds} from "./useLiveWallpaper.js";
import {scenes} from "./scenes.js";
import "./wallpapers.css";

const MovingScene=lazy(()=>import("./MovingScene.jsx"));

function Clock({grant}){
  const seconds=useTrialSeconds(grant);
  return <span className="pixel-clock">试用剩余 {seconds} 秒</span>;
}

export function WallpaperPage({wall,children,...rest}){
  return <WallpaperProvider value={wall}><div {...rest} data-wall={wall.scene?.id}>
    {wall.scene&&<Suspense fallback={null}><MovingScene key={wall.scene.id} scene={wall.scene}/></Suspense>}
    {children}
  </div></WallpaperProvider>;
}

export function WallpaperPicker(){
  const wall=useWallpaper();
  if(!wall)return null;
  const {member,connected,warning,scene,busy,exhausted,running,grant}=wall;
  return <div className="pixel-picker" role="group" aria-label="动态壁纸">
    <div className="pixel-title">
      <b>动态壁纸</b>
      {scene&&<button type="button" disabled={busy} onClick={wall.clear}>恢复原背景</button>}
      {!scene&&<span>订阅专属</span>}
    </div>
    <div className="pixel-grid">
      {scenes.map(item=><button type="button" key={item.id}
        aria-pressed={item===scene} aria-label={item.name}
        disabled={busy||!connected||!!exhausted||!grant}
        onClick={()=>wall.choose(item.id)}>
        <img src={item.thumb} loading="lazy" alt=""/>
        <span>{item===scene?<Check size={14}/>:<Play size={11} fill="currentColor"/>}{item.name}</span>
      </button>)}
    </div>
    <div className="pixel-note">
      {warning?<>{warning} <button type="button" onClick={wall.retry}>重试</button></>:
        !connected?"登录后可每天试用 1 分钟。":
        !grant?"正在确认壁纸权益…":
        member?"永久支持者和 AI Pro 可不限时使用。":
        exhausted?"今日试用已结束，北京时间零点刷新。":
        running?<Clock key={grant.anchor} grant={grant}/>:"点选即开始，每天共用 60 秒，切换或退出不暂停。"}
    </div>
  </div>;
}
