import { bounded } from "../../agent/bounded.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Compass, Play } from "lucide-react";
import Usage from "./Usage.jsx";
import { examDays, readIntent } from "../../agent/intent.ts";
import { coachMessage } from "../../agent/activities.js";
import { run } from "../../agent/run.ts";
import { loadProfile } from "../../agent/profile.js";
import Activities from "./Activities.jsx";
import SaveWords from "./SaveWords.jsx";
import Profile from "./Profile.jsx";
import CoachPractice from "./CoachPractice.jsx";
import "./coach.css";

const scopes = { wrong:"近期错词", due:"到期复习", book:"本书练习" };
const labels = {getLearningStats:"查询拼写次数",getWrongWords:"筛选错词",getDueReviews:"查询到期词",buildPlan:"生成词单"};

function ExecutionLog({steps,online}) {
  return <details className="coach-log">
    <summary>执行记录 · {online ? "模型调度" : "本地规则"} · {steps.length} 步</summary>
    <ol>{steps.map(step=><li key={step.tool}>
      <span>{labels[step.tool]} · {step.count}</span>
      <small>{step.ms.toFixed(1)} ms{step.model && " · " + step.model + " " + Math.round(step.modelMs) + " ms"}
        {step.tokens != null && " · "+step.tokens+" tokens"}</small>
    </li>)}</ol>
  </details>;
}

export default function CoachCard({user, book, books, edit, local, preferences, onAttempt, onOpenWord, onMeaning, onGoal, onUpgrade}) {
  const owner = user?.userId || "portable";
  const [profile, remember] = useState(()=>loadProfile(owner));
  const [filters, setFilters] = useState({minutes:profile.enabled ? profile.minutes : 10,days:7,minimum:1,scope:"wrong"});
  const [prompt, write] = useState("");
  const [online, consent] = useState(false);
  const [busy, wait] = useState(false);
  const [steps, trace] = useState([]);
  const [result, display] = useState(null);
  const [practice, start] = useState(null);
  const [error, say] = useState("");
  const controller = useRef(null);
  const byId = useMemo(()=>new Map(book.words.map(w=>[w.id,w])),[book.words]);
  const wantsSentences=/造句|例句|make sentences?/i.test(prompt);
  const deadline=examDays(prompt);
  const meaningOnly=onMeaning&&/释义|词义|不想拼写|不要拼写/.test(prompt);
  const entries = result?.plan.items || [];
  const words = entries.map(row=>byId.get(row.id)).filter(Boolean);
  const valid = words.length === entries.length && words.every(w=>result.terms.get(w.id) === w.term);
  useEffect(()=>()=>controller.current?.abort(),[]);

  function reset() {
    controller.current?.abort();
    controller.current = null;
    wait(false); trace([]); display(null); say(""); start(null);
  }
  function change(key,value) {
    reset(); write(""); setFilters({...filters,[key]:value});
  }
  async function generate(event) {
    event.preventDefault();
    reset();
    const task = new AbortController();
    controller.current = task;
    wait(true);
    const timer = setTimeout(()=>task.abort("timeout"),52000);
    try {
      const f = readIntent(prompt,filters);
      setFilters(f);
      const history = await bounded(local.coachHistory(),task.signal);
      const context={owner,history,book,records:preferences.spellingRecords,now:Date.now()};
      const sentences=wantsSentences;
      const options={
        request:prompt.trim() || "按照所选条件安排拼写练习",filters:f,signal:task.signal,
        profile:profile.enabled ? {goal:profile.goal,interest:profile.interest} : null,
        invoke:online && !sentences ? user.agent : undefined,
        onStep:step=>trace(previous=>[...previous,step])
      };
      let data;
      try{data=await run(context,options);}
      catch(e){
        if(!options.invoke||task.signal.aborted)throw e;
        trace([]);
        data=await run(context,{...options,invoke:undefined});
        say(coachMessage(e)+"。已按相同条件在本机生成词单。");
      }
      if (!task.signal.aborted) display({...data,sentences,terms:new Map(data.plan.items.map(({id})=>[id,byId.get(id).term]))});
    } catch (e) {
      if (task.signal.reason === "timeout") say("规划超时，请使用本地模式");
      else if (!task.signal.aborted) say(e.message);
    } finally {
      clearTimeout(timer);
      if (controller.current === task) wait(false);
    }
  }

  return <section className="coach" data-settings="学习设置 AI 学习教练 复习计划 错词" aria-label="学习教练">
    <header><Compass size={26}/><h2>{online ? "AI 学习教练" : "学习教练"}</h2><small>{book.title}</small></header>
    {user?.agent&&<Usage invoke={user.agent} onUpgrade={onUpgrade}/>}
    {!valid ? <div role="alert">词书已更新，请重新生成。<button onClick={reset}>返回</button></div>
      : practice ? <CoachPractice words={practice} preferences={preferences} onAttempt={(id,result,review)=>onAttempt(id,result,review,book)} close={()=>start(null)}/>
      : <>
        <form className="coach-stack" onSubmit={generate}>
          <div className="coach-command">
            <input aria-label="告诉教练你的计划" maxLength={300} value={prompt} disabled={busy}
              placeholder="用 10 分钟复习最近一周的错词" onChange={e=>{reset(); write(e.target.value);}}/>
            <button className="coach-primary" disabled={busy}>{busy ? "规划中…" : wantsSentences?"筛选目标词":"生成计划"}<ArrowRight size={16}/></button>
          </div>
          <div className="coach-row">
            <select aria-label="练习范围" value={filters.scope} disabled={busy} onChange={e=>change("scope",e.target.value)}>
              {Object.entries(scopes).map(([key,value])=><option key={key} value={key}>{value}</option>)}
            </select>
            <label><input type="number" min="1" max="60" aria-label="练习分钟" disabled={busy}
              value={filters.minutes || ""} onChange={e=>change("minutes",Number(e.target.value))}/> 分钟</label>
            {filters.scope==="wrong" && <>
              <label>近 <input type="number" min="1" max="30" aria-label="最近天数" disabled={busy}
                value={filters.days || ""} onChange={e=>change("days",Number(e.target.value))}/> 天</label>
              <label>错 ≥ <input type="number" aria-label="最少错误次数" min="1" max="99" disabled={busy}
                value={filters.minimum || ""} onChange={e=>change("minimum",Number(e.target.value))}/> 次</label>
            </>}
            {busy && <button type="button" onClick={reset}>取消</button>}
          </div>
          {wantsSentences?<small>本机筛选目标词，确认后再发送至智谱生成例句。</small>:user?.agent ? <label><input type="checkbox" checked={online} disabled={busy}
            onChange={e=>{reset();consent(e.target.checked);}}/> 使用云端 AI· 向智谱免费模型（GLM-4.7-Flash 或 GLM-4-Flash-250414）发送指令、启用的偏好和汇总数量，不发送学习明细</label>
            : <small>本地模式 · 支持分钟数、天数、错词次数和到期复习。也可以直接选条件。</small>}
        </form>
        {error && <p role="alert">{error}</p>}
        {result && <div className="coach-output coach-stack" aria-live="polite">
          <div className="coach-row">
            <h3>{scopes[filters.scope]} · {words.length} 词</h3>
            <span>预计 {result.plan.seconds/60} 分钟 · 另有 {result.plan.remaining} 词未选</span>
          </div>
          <small>{result.from} 至 {result.to}（北京时间）· 拼写 {result.stats.attempts} 次，错 {result.stats.errors} 次，首答正确 {result.stats.firstTryCorrect} 次</small>
          <small>{result.earliest ? "本机该词书最早拼写记录 "+result.earliest : "本机暂无该词书的拼写记录"} · 仅统计已保存到此设备的数据</small>
          {words.length ? <>
            <p>优先到期词，再按错误次数和最近错误时间排序。</p>
            <ul className="coach-words">{entries.map((row,i)=><li key={row.id}>
              <b>{words[i].term}</b> {row.due && "到期 "}{row.errors > 0 && "错 "+row.errors+" 次"}
            </li>)}</ul>
          </> : <p>没有符合条件的单词。可选择「本书练习」或调整范围后重新生成。</p>}
          <div className="coach-row">
            {!!words.length && !meaningOnly && <button className="coach-primary" onClick={()=>start(words)}><Play size={14}/>开始练习</button>}
            {!!words.length && onMeaning && <button className={meaningOnly?"coach-primary":""} onClick={()=>onMeaning(words)}>只复习释义</button>}
            <button onClick={reset}>取消计划</button>
          </div>
          {!!deadline&&<div className="coach-evidence">距考试 {deadline} 天 · 每天 {filters.minutes} 分钟，本书剩余 {book.words.filter(w=>!preferences.viewed[w.id]).length} 个未浏览词。
            {onGoal&&<button onClick={()=>onGoal(deadline,filters.minutes)}>记住备考目标</button>}</div>}
          {!!words.length && <SaveWords owner={owner} state={preferences} book={book} books={books}
            words={words} request={prompt} edit={edit}/>}
          {!!words.length && <Activities sentences={result.sentences} planWords={words} profile={profile} invoke={user?.agent} open={onOpenWord} start={start}/>}
        </div>}
        {!!steps.length && <ExecutionLog steps={steps} online={result?.online??online}/>}
        <Profile owner={owner} sync={user?.coachProfile} value={profile}
          update={next=>{remember(next);change("minutes",next.enabled ? next.minutes : 10);}}/>
      </>}
  </section>;
}
