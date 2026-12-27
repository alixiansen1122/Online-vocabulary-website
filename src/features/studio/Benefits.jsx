import {useEffect,useState} from "react";
import {scenery,palettes} from "./appearance.js";
import Usage from "../agent/Usage.jsx";
const features=[
 ["通用 AI / 天",5,15,100],["阅读 / 天","1 篇","3 篇","20 篇"],["批改 / 天","1 次","2 次","10 次"],
 ["风景主题、字体和壁纸","预览","✓","✓"],["学习报告","近 7 天","含年度","含年度"],["金色年轮海报","—","✓","✓"]
];


export default function Benefits({go,info,invoke,trial,busy}){
  const [scene,pick]=useState(0);
  const [auto,play]=useState(()=>!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [category,select]=useState(2);
  useEffect(()=>{
    if(!auto)return;
    const timer=setInterval(()=>pick(i=>(i+1)%scenery.length),4200);
    return ()=>clearInterval(timer);
  },[auto]);
  return <>
    <div className="support-vista">
      <img key={scene} alt={palettes[scene][0]} src={scenery[scene]}/>
      <div><b>{palettes[scene][0]}</b><button onClick={()=>play(!auto)}>{auto?"暂停轮播":"自动轮播"}</button></div>
    </div>
    <div className="support-thumbs">{scenery.map((url,i)=><button key={url} aria-label={palettes[i][0]} aria-pressed={scene===i} onClick={()=>{pick(i);play(false);}}><img alt="" src={url}/></button>)}</div>
    <small>4 款全屏动态壁纸，每天可试用 1 分钟。另有 7 套风景主题支持动静切换。自定义图片和字体只保存在当前设备。</small>
    <div className="studio-row"><button onClick={()=>go("appearance")}>试用动态主题</button><button onClick={()=>go("report")}>查看学习报告</button><button onClick={()=>go("poster")}>预览打卡海报</button></div>
    <Usage invoke={invoke}/>
    <table aria-label="会员权益对比"><thead><tr>{["权益","免费","永久","AI Pro"].map(s=><th key={s}>{s}</th>)}</tr></thead>
      <tbody>{features.map(([label,...cells])=><tr key={label}><th>{label}</th>{cells.map((s,i)=><td key={i}>{s}</td>)}</tr>)}</tbody></table>
    {info?.legacy&&<p>原永久支持者每天保留通用 50 次、阅读 10 篇、作文 5 次。</p>}
    <small>云端 AI 需登录，受模型可用性限制。阅读、批改另有限额。</small>
    {info?.trial&&!info.pro&&invoke&&<div className="member-note"><strong>AI Pro 单次体验</strong>
      <select aria-label="选择体验项目" value={category} onChange={e=>select(Number(e.target.value))}>
        {["通用","阅读","作文"].map((s,i)=><option key={s} value={i+1}>{s} +1</option>)}</select>
      <button disabled={busy} onClick={()=>trial(category)}>免费领取 1 次</button><small>每个账号限一次，仅领取当天有效。</small></div>}
    <button onClick={()=>go("coach")}>打开 AI 教练</button>
  </>;
}
