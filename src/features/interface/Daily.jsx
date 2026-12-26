import {useEffect,useState} from "react";
import {ArrowRight,History} from "lucide-react";
import {duration} from "../studio/studyTime.js";
import {keyFor,read,write,validRound} from "../learn/progress.js";
import {DayArt,Finish} from "./DayArt.jsx";
import {DayGoals} from "./DayGoals.jsx";
import {timeOfDay} from "./behavior.js";

function Greeting({owner,today,streak,elapsed,now}){
  const key=keyFor(owner,"greeting");
  const [first]=useState(()=>read(key,"")!==today);
  useEffect(()=>{write(key,today);},[key,today]);
  const greeting={morning:"早上好",afternoon:"下午好",evening:"晚上好"}[timeOfDay(now)];
  return <div className="ux-dayline"><span>{first?greeting:today} · 连续 {streak} 天</span><span>今日 {duration(elapsed)}</span></div>;
}

export default function Daily({learning,today,stats,due,done,learned,elapsed,newBatch,begin,go,viewedCount,now}){
  const {owner,book,stored,selectedWord,wordById,open,reviewCenter}=learning;
  const [pending]=useState(()=>{
    const mix=read(keyFor(owner,"mix",book.id),{}).run;
    if(mix?.items?.[mix.index]&&validRound(mix,wordById)){
      const q=mix.items[mix.index];
      return {label:"继续专项第 "+(mix.index+1)+" 题",term:q.kind==="meaning"?q.term:"混合复习",area:"mixed",left:mix.items.length-mix.index};
    }
    for(const [kind,name] of [["session","记忆卡或测验"],["meaning","释义"],["spell","拼写"]]){
      const s=read(keyFor(owner,kind,book.id),null);
      if(s?.words?.length)return {label:"继续"+name+" · 第 "+((s.position??s.index)+1)+" 词",area:kind==="session"?(s.quiz?"quiz":"review"):kind,term:kind==="session"?s.quiz?"释义测验":"记忆卡":name+"复习"};
    }
    return null;
  });
  const recent=Object.entries(stored.viewed).sort((a,b)=>b[1]-a[1]).map(([id])=>wordById.get(id))
    .filter(w=>w&&w.id!==selectedWord?.id).slice(0,4);
  const resume=()=>{
    if(pending.area==="mixed"){learning.continueMix();go("mixed");}
    else if(["meaning","spell"].includes(pending.area))reviewCenter(pending.area);
    else go(pending.area);
  };
  const met=learned>=stored.dailyNew&&done>=stored.dailyReview;
  return <section className="studio-hero studio-resume ux-daily leaf-day">
    <Greeting key={today} {...{owner,today,elapsed,now}} streak={stats?.activity.current||0}/>
    <div className="leaf-cover">
      <DayArt date={now}/>
      <div className="leaf-intro">
        <small>{book.title} · {pending?.left?"还剩 "+pending.left+" 题":"已读 "+viewedCount+" 词"}</small>
        <h2>{pending?.term||selectedWord?.term||"选择单词"}</h2>
        <div className="studio-row">
          {pending&&<button className="primary" onClick={resume}>{pending.label}<ArrowRight size={16}/></button>}
          {!pending&&due.length>0&&<button className="primary" onClick={()=>begin(due.slice(0,stored.dailyReview))}>复习到期词 · {Math.min(due.length,stored.dailyReview)} 词<ArrowRight size={16}/></button>}
          <button className={!pending&&!due.length?"primary":""} disabled={!selectedWord} onClick={()=>open(selectedWord.id)}>继续学习 <ArrowRight size={16}/></button>
          {!pending&&!due.length&&<button onClick={()=>reviewCenter("meaning")}>复习中心</button>}
        </div>
      </div>
    </div>
    <DayGoals {...{learning,learned,done,newBatch,begin}}/>
    {met&&<Finish>今日目标达成，花园长出了新叶。</Finish>}
    {!!recent.length&&<div className="ux-recent"><History size={14}/>最近学习 {recent.map(w=><button key={w.id} onClick={()=>open(w.id)}>{w.term}</button>)}</div>}
  </section>;
}
