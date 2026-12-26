import {useInterface,modes} from "./preferences.js";
export function LayoutOptions({image,word,studio}){
  const {prefs,update}=useInterface();
  return <>
    <div className="ux-layout">{Object.entries(modes).map(([mode,name])=><button key={mode} type="button" aria-pressed={prefs.mode===mode} onClick={()=>update({mode})}>
      <i data-mode={mode}><b/><b/><b/></i>{name}</button>)}</div>
    <div className="ux-preview">
      <div><strong>{word?.term||"atmosphere"}</strong><span>{word?.meaning||"气氛，大气层"}</span><small>01 / 241 双语例句</small></div>
      {image?.src&&prefs.mode!=="simple"&&<img alt="记忆图大小预览" src={image.src}/>}
    </div>
    <button type="button" className="ux-link" onClick={()=>studio("appearance")}>主题与字体 ›</button>
  </>;
}
export function LocalControls({display=false}){
  const {prefs,update}=useInterface();
  const options=display?{compact:"紧凑列表",motion:"切词与界面动效"}:{auto:"专项练习答对后自动下一题",haptic:"轻微震动反馈",resume:"恢复上次页面与滚动位置"};
  return <>{display&&<label className="reading-option">辅助文字<input type="range" min="90" max="140" step="5" value={prefs.aux} onChange={e=>update({aux:+e.target.value})}/><output>{prefs.aux}%</output></label>}
    {Object.entries(options).map(([k,v])=><label key={k} className="reading-option">{v}<input role="switch" type="checkbox" checked={prefs[k]} onChange={e=>update({[k]:e.target.checked})}/></label>)}
    <p className="ux-hint">{display?"布局、紧凑列表、动效和辅助字号保存在此设备。":"以上设置在本机生效。震动需设备支持。恢复限同一账号和词书，优先遵循“先看学习中心”。"}</p>
  </>;
}
