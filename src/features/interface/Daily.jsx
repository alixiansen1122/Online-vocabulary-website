import {useState} from "react";
import {ArrowRight,BookOpen,Layers,History} from "lucide-react";
import {duration} from "../studio/studyTime.js";
import {keyFor,read} from "../learn/progress.js";

export default function Daily({learning,today,stats,due,done,learned,elapsed,newBatch,reviews,begin,go,viewedCount}){
  const {owner,book,stored,selectedWord,wordById,open,reviewCenter}=learning;
  const [pending]=useState(()=>{
    const mix=read(keyFor(owner,"mix",book.id),{}).run;
    if(mix?.items?.[mix.index])return {label:"继续专项第 "+(mix.index+1)+" 题",area:"mixed"};
    for(const [kind,name] of [["session","记忆卡或测验"],["meaning","释义"],["spell","拼写"]]){
      const s=read(keyFor(owner,kind,book.id),null);
      if(s?.words?.length)return {label:"继续"+name+" · 第 "+((s.position??s.index)+1)+" 词",area:kind==="session"?(s.quiz?"quiz":"review"):kind};
    }
    return null;
  });
  const next=pending|| (due.length?{area:"review",label:"先复习到期的 "+due.length+" 词"}:null);
  const pct=Math.round(100*(Math.min(learned,stored.dailyNew)+Math.min(done,stored.dailyReview))/Math.max(1,stored.dailyNew+stored.dailyReview));
  const recent=Object.entries(stored.viewed).sort((a,b)=>b[1]-a[1]).map(([id])=>wordById.get(id)).filter(w=>w&&w.id!==selectedWord?.id).slice(0,4);
  return <section className="studio-hero studio-resume ux-daily">
    <div className="ux-dayline"><span>{today} · 连续 {stats?.activity.current||0} 天</span><span>今日 {duration(elapsed)}</span></div>
    <div className="ux-daybody">
      <div><small>{book.title} / 已读 {viewedCount} 词</small>
        <h2>{selectedWord?.term||"选择单词"}</h2>
        <div className="studio-row">
          <button className={next?"":"primary"} disabled={!selectedWord} onClick={()=>open(selectedWord.id)}>继续学习 <ArrowRight size={16}/></button>
          <button onClick={()=>reviewCenter("meaning")}>复习中心</button>
        </div>
        {next&&<button className="primary" onClick={()=>{
          if(["meaning","spell"].includes(next.area))reviewCenter(next.area);
          else if(next.area==="mixed"){learning.continueMix();go("mixed");}
          else if(!pending&&due.length)begin(reviews);
          else go(next.area);
        }}>{next.label} <ArrowRight size={16}/></button>}
      </div>
      <div className="ux-tasks">
        <div><strong>今日任务</strong><b>{pct}%</b></div>
        <progress aria-label="今日目标" max={100} value={pct}/>
        <button disabled={!newBatch.length} onClick={()=>begin(newBatch)}><BookOpen size={17}/>新学单词 <b>{learned} / {stored.dailyNew}</b></button>
        <button onClick={()=>reviewCenter("meaning")}><Layers size={17}/>复习评卡 <b>{done} / {stored.dailyReview}</b></button>
      </div>
    </div>
    {!!recent.length&&<div className="ux-recent"><History size={14}/>最近学习 {recent.map(w=><button key={w.id} onClick={()=>open(w.id)}>{w.term}</button>)}</div>}
  </section>;
}
