import {useState} from "react";
import {SlidersHorizontal} from "lucide-react";
import {useInterface} from "./preferences.js";
export function DayGoals({learning,learned,done,begin,newBatch}){
  const {stored,setStored,reviewCenter}=learning;
  const {notify}=useInterface();
  const [editing,edit]=useState(false);
  function save(e){
    e.preventDefault();
    const {dailyNew,dailyReview}=e.currentTarget.elements;
    const next={dailyNew:dailyNew.valueAsNumber,dailyReview:dailyReview.valueAsNumber};
    if(!Object.values(next).every(n=>Number.isInteger(n)&&n>0&&n<=500))return;
    setStored(s=>({...s,...next}));edit(false);notify("今日目标已更新");
  }
  return <div className="leaf-goals">
    <div className="leaf-pair">{[[learned,"dailyNew","新学单词"],[done,"dailyReview","复习评卡"]].map(([n,key,title])=>
      <button key={key} disabled={key==="dailyNew"&&!newBatch.length}
        onClick={()=>key==="dailyNew"?begin(newBatch):reviewCenter("meaning")}>
        <span>{title}<b><span key={n}>{n}</span> / {stored[key]}</b></span>
        <span className="leaf-track"><i style={{width:Math.min(100,n*100/stored[key])+"%"}}/></span>
      </button>)}</div>
    <button aria-label="调整目标" title="调整目标" aria-expanded={editing} onClick={()=>edit(!editing)}><SlidersHorizontal size={16}/></button>
    {editing&&<form onSubmit={save} className="studio-row">
      <label>新学目标 <input type="number" required min={1} max={500} name="dailyNew" defaultValue={stored.dailyNew}/></label>
      <label>评卡目标 <input type="number" required min={1} max={500} name="dailyReview" defaultValue={stored.dailyReview}/></label>
      <button type="submit" className="primary">保存目标</button>
      <button type="button" onClick={()=>edit(false)}>取消</button><small>全站按词去重，每项 1–500 词。专项练习单独统计。</small>
    </form>}
  </div>;
}
