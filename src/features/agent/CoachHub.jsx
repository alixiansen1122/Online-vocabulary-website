import {useEffect,useMemo,useState} from "react";
import {queryHistory} from "../../agent/queries.ts";
import {chinaDayStart,shiftDateKey} from "../../studyStats.js";
import {loadProfile} from "../../agent/profile.js";
import {dailyWords,diagnose} from "../../agent/study.js";
import {coachMessage} from "../../agent/activities.js";
import CoachCard from "./CoachCard.jsx";
import Workshop from "./Workshop.jsx";

export default function CoachHub({learning,due,seen,fresh,today,views,mistakes,begin}){
  const {user,local,book,stored,setStored,onAttempt,open,wordBooks}=learning;
  const owner=user?.userId||"portable";
  const key="coach:goal:"+JSON.stringify([owner,book.id]);
  const [goal,save]=useState(()=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}});
  const [week,summary]=useState(null);
  const [size,resize]=useState(10);
  const [advice,show]=useState("");
  const [busy,wait]=useState(false);
  const [message,say]=useState("");
  const profile=loadProfile(owner);
  const minutes=goal?.minutes||(profile.enabled?profile.minutes:10);
  const left=goal?Math.round((chinaDayStart(goal.date)-chinaDayStart(today))/86400000):0;
  const wrong=useMemo(()=>{
    const ids=new Set(book.words.map(w=>w.id));
    return mistakes.filter(({word})=>ids.has(word.id)).sort((a,b)=>b.r.errors-a.r.errors);
  },[book,mistakes]);
  useEffect(()=>{
    let active=true;
    local.coachHistory().then(history=>{
      const result=queryHistory({owner,book,history,records:stored.spellingRecords,now:Date.now()},7);
      if(active)summary(result);
    }).catch(()=>{if(active)summary(false);});
    return ()=>{active=false;};
  },[book,local,owner,stored.spellingRecords,today]);
  const recent=useMemo(()=>{
    const byId=new Map(book.words.map(w=>[w.id,w]));
    return week?week.rows.filter(w=>w.errors).sort((a,b)=>b.errors-a.errors||b.lastWrongAt-a.lastWrongAt).map(r=>byId.get(r.id)):[];
  },[book,week]);
  const words=dailyWords(due,recent,seen,fresh,size);
  function remember(days,minutes){
    try{
      const value=days?{date:shiftDateKey(today,days),minutes}:null;
      if(value)localStorage.setItem(key,JSON.stringify(value));else localStorage.removeItem(key);
      save(value);say(value?"已保存在当前账号的本机备考目标中":"备考目标已清除");
    }catch{say("本机存储不可用");}
  }
  async function ask(){
    wait(true);
    try{
      const result=await user.agent({mode:"brief",today:views,week:week.attempts,mistakes:week.errors,due:due.length,minutes});
      show(result.content.advice);
    }catch(e){show(coachMessage(e));}finally{wait(false);}
  }
  return <>
    <section className="coach coach-stack">
      <header><h2>今日简报</h2><small>{today} · 本机记录</small></header>
      <div className="coach-facts">
        <div><b>{views??"—"}</b>今日浏览</div><div><b>{due.length}</b>本书到期</div>
        <div><b>{week?week.attempts:"—"}</b>近 7 天拼写</div><div><b>{week?week.errors:"—"}</b>其中错拼</div>
      </div>
      {week===false&&<small>暂未读到近 7 天记录，仍可练习到期词。</small>}
      {goal&&<div className="coach-evidence">{left>0?"距考试 "+left+" 天 · 每天 "+minutes+" 分钟，学完本书每天需新学 "+Math.ceil(fresh.length/left)+" 词。"+(fresh.length/left>minutes*2?"按每词 30 秒估算，建议缩小范围或增加时间。":""):"备考日期已到，欢迎调整目标。"}
        <button onClick={()=>remember(0)}>删除目标</button></div>}
      {message&&<p role="status">{message}</p>}
      <div className="coach-row"><b>建议复习</b>{[5,10,20].map(n=><button key={n} aria-pressed={size===n} onClick={()=>resize(n)}>{n} 词</button>)}
        <button className="coach-primary" disabled={!words.length} onClick={()=>begin(words)}>开始 {words.length} 张记忆卡</button>
      </div>
      <small>本书按到期、近 7 天错词、已浏览和新词的顺序补齐。实际评分沿用记忆卡进度。</small>
      <p lang="en">{words.map(w=>w.term).join(" · ")}</p>
      {user?.agent&&week&&views!==null&&<div className="coach-row">
        <button disabled={busy} onClick={ask}>{busy?"生成中…":"生成今日建议"}</button>
        <small>向智谱发送上方四项数量和 {minutes} 分钟预算 · 通用 1 次</small>
      </div>}
      {advice&&<p role="status">{advice}</p>}
      {!!wrong.length&&<details><summary>错拼诊断 · 本书 {wrong.length} 词</summary>
        {wrong.slice(0,30).map(({word,r})=><div key={word.id} className="coach-row">
          <button onClick={()=>open(word.id)}>{word.term}</button>
          <span>{r.lastWrongInput||"—"} · {diagnose(word.term,r.lastWrongInput)||"暂无可比对的输入"} · 累计错 {r.errors} 次</span>
        </div>)}
        <small>按累计错误排序，最多展示 30 词。仅比较最近一次错拼和正确字母。</small>
      </details>}
    </section>
    <CoachCard onUpgrade={()=>learning.onStudio("support")} user={user} local={local} book={book} books={wordBooks} preferences={stored} edit={setStored}
      onAttempt={onAttempt} onOpenWord={open} onMeaning={begin} onGoal={remember}/>
    <Workshop learning={learning} recent={recent} owner={owner}/>
  </>;
}
