import {useEffect,useState,useMemo} from "react";
import {chinaDayStart,shiftDateKey} from "../../studyStats.js";
import {hours,duration} from "../studio/studyTime.js";
import {calendar} from "./progress.js";

export default function Calendar({learning,begin,today}){
  const {local,owner,stored,wordById,open}=learning;
  const [date,setDate]=useState(today);
  const [limit,more]=useState(80);
  function pick(d){setDate(d);more(80);}
  const [history,load]=useState(null);
  useEffect(()=>{
    let ok=true;
    local.coachHistory().then(h=>{if(ok&&h.owner===owner)load(h);}).catch(()=>{if(ok)load(false);});
    return ()=>{ok=false;};
  },[local,owner]);
  const days=useMemo(()=>history&&calendar(history,owner,stored),[history,owner,stored]);
  const start=date.slice(0,7)+"-01";
  const monday=(new Date(chinaDayStart(start)+28800000).getUTCDay()+6)%7;
  const next=shiftDateKey(start,31).slice(0,7)+"-01";
  const count=Number(shiftDateKey(next,-1).slice(-2));
  const row=days?.get?.(date);
  const words=[...(row?.ids||[])].map(id=>wordById.get(id)).filter(Boolean);
  return <section><div className="studio-row"><h2>学习日历</h2>
    <button aria-label="上月" onClick={()=>pick(shiftDateKey(start,-1))}>‹</button>
    <input type="date" aria-label="回顾日期" value={date} max={today} onChange={e=>{if(e.target.value&&e.target.value<=today)pick(e.target.value);}}/>
    <button aria-label="下月" disabled={next>today} onClick={()=>pick(next)}>›</button>
    <button onClick={()=>pick(today)}>今天</button></div>
    <div className="garden-calendar">
      {[..."一二三四五六日"].map(d=><small key={d}>{d}</small>)}
      {Array.from({length:count},(_,i)=>{
        const key=shiftDateKey(start,i),n=days?.get?.(key)?.ids.size||0;
        return <button key={key} style={i?{}:{gridColumnStart:monday+1}} disabled={key>today} data-active={!!n}
          aria-label={key+" · "+n+" 词"} aria-pressed={date===key} onClick={()=>pick(key)}>{i+1}<span>{n||"·"}</span></button>;
      })}
    </div>
    <p>{date} · 浏览或拼写 {row?.ids.size||0} 词 · 拼写 {row?.attempts||0} 次 · 错 {row?.errors||0} 次 · {duration(hours(owner,date).reduce((a,b)=>a+b,0))}</p>
    <small>北京时间，按本机可用记录去重。已删除的词不进入重练。</small>
    {history===false&&<p>暂时无法读取本机记录</p>}
    {!!words.length&&<><button className="primary" onClick={()=>begin(words)}>重练当天 {words.length} 词</button>
      <div className="studio-row">{words.slice(0,limit).map(w=><button key={w.id} onClick={()=>open(w.id)}>{w.term}</button>)}{limit<words.length&&<button onClick={()=>more(limit+80)}>查看更多</button>}</div></>}
  </section>;
}
