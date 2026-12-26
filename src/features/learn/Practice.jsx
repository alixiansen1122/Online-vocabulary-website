import {useEffect,useMemo,useState} from "react";
import {Headphones,Layers,Play,Volume2} from "lucide-react";
import {cancelSpeech,speakWord} from "../../offlineTts.js";
import {shuffle} from "../studio/learning.js";
import {cloze,keyFor,makeRound,names,scoreRound,validRound,read,write} from "./progress.js";
import {useSaved} from "./useSaved.js";
import CloudCopy from "./CloudCopy.jsx";
import Recorder from "./Recorder.jsx";

function Exercise({item,word,accent,words,submit}){
  const {kind}=item;
  const [text,edit]=useState("");
  const [answer,show]=useState(null);
  const sound=kind==="listen"||kind==="spell";
  const reverse=kind==="reverse"||kind==="usage";
  const correct=reverse||kind==="spell"?word.term:word.meaning;
  const options=useMemo(()=>{
    if(kind==="spell")return [];
    const others=new Set();
    for(const w of shuffle(words)){
      const s=reverse?w.term:w.meaning;
      if(s&&s!==correct&&w.term!==word.term&&w.meaning!==word.meaning)others.add(s);
      if(others.size===3)break;
    }
    return shuffle([correct,...others]);
  },[kind,correct,reverse,words,word]);
  useEffect(()=>{
    if(sound)speakWord(word.term,accent,{once:true});
    return ()=>cancelSpeech();
  },[sound,word,accent]);
  const prompt=kind==="meaning"?word.term:kind==="reverse"?word.meaning:kind==="usage"?cloze(word):kind==="listen"?"听读音，选出释义":"请写下听到的单词";
  return <div className="garden-question">
    <small>{names[kind]}</small><h2>{prompt}</h2>
    {(sound||answer!==null)&&<button onClick={()=>speakWord(word.term,accent)}><Volume2 size={16}/>播放读音</button>}
    {kind==="spell"?<form className="studio-row" onSubmit={e=>{e.preventDefault();if(answer===null)show(text.trim().toLowerCase()===correct.toLowerCase());}}>
      <input placeholder="输入听到的单词" aria-label="听写答案" autoComplete="off" spellCheck={false} value={text} disabled={answer!==null} onChange={e=>edit(e.target.value)}/>
      <button className="primary" disabled={answer!==null||!text.trim()}>核对</button>
    </form>:<div className="studio-grid">{options.map(o=><button key={o} disabled={answer!==null} aria-pressed={answer!==null&&o===correct} onClick={()=>show(o===correct)}>{o}</button>)}</div>}
    {answer===null?<button onClick={()=>show(false)}>暂时不会</button>:<div role="status">
      <h3>{answer?"答对了":"再记一下"} · {word.term}</h3><p>{word.meaning}</p>
      <button className="primary" onClick={()=>submit(answer)}>记录并继续 →</button></div>}
  </div>;
}

export default function Practice({learning,due,todayViewed,listen=false}){
  const {owner,book,wordById,stored,user,selectedWord,open}=learning;
  const key=keyFor(owner,"mix",book.id);
  const [oldVersion,canRestore]=useState(()=>!!read(key+":previous",null));
  const [state,save,error]=useSaved(key,{run:null,skills:{}});
  const {skills,run}=state;
  const [mode,pick]=useState(listen?"listen":"mixed");
  const [size,sizeTo]=useState(20);
  const [pool,source]=useState("book");
  const [message,say]=useState("");
  const valid=validRound(run,wordById);
  const [playing,play]=useState(false);
  const [focus,choose]=useState("");
  const weak=book.words.filter(w=>stored.spellingRecords[w.id]?.errors>=3||
    Object.values(skills[w.id]||{}).some(s=>s.n>s.ok));
  const pools={book:book.words,due,today:todayViewed,weak,seen:book.words.filter(w=>stored.viewed[w.id]),favorite:book.words.filter(w=>stored.favorites.includes(w.id))};
  const current=valid?run.items[run.index]:null;
  const inspect=wordById.get(focus)||selectedWord||book.words[0];
  function begin(words){
    const next=makeRound(shuffle(words),mode,size,skills);
    if(!next.items.length)return say("没有适合这类题目的词，试试其他范围。");
    if(current&&!confirm("替换未完成的练习？已记录的答题表现会保留。"))return;
    say("");save({run:next,skills});play(true);
  }
  function restore(data){
    if(!data.skills||typeof data.skills!=="object"||data.run&&!validRound(data.run,wordById)||
      Object.values(data.skills).some(row=>!row||Object.entries(row).some(([k,s])=>!Object.hasOwn(names,k)||!Number.isInteger(s?.n)||!Number.isInteger(s?.ok)||s.ok<0||s.ok>s.n)))throw Error("词书或数据不匹配，请先同步词书");
    if(!confirm("用云端进度替换本机专项练习？会保留本机上个版本。"))throw Error("已取消");
    if(!write(key+":previous",state)||!save(data))throw Error("本机空间不足");
    canRestore(true);play(false);
  }
  const missed=valid?run.items.filter((_,i)=>run.answers[i]===false).map(x=>wordById.get(x.id)):[];
  return <>
    {listen&&<Recorder learning={learning}/>}
    <section><div className="studio-row">{listen?<Headphones size={19}/>:<Layers size={19}/>}<h2>{listen?"听力训练":"混合复习"}</h2></div>
      {error&&<p role="alert">{error}</p>}
      {playing&&current?<><div className="studio-row"><b>{run.index+1} / {run.items.length}</b>
        <button onClick={()=>play(false)}>暂停并返回</button></div><progress max={run.items.length} value={run.index}/>
        <Exercise key={run.index} item={current} word={wordById.get(current.id)} accent={stored.accent} words={book.words}
          submit={result=>{const next=scoreRound(state,run.index,result);save(next);if(next.run.index===run.items.length)play(false);}}/>
      </>:<>
        {current&&<div className="studio-row"><button className="primary" onClick={()=>play(true)}><Play size={16}/>继续第 {run.index+1} / {run.items.length} 题</button>
          <button onClick={()=>{if(confirm("放弃未完成的题目？"))save({...state,run:null});}}>放弃本轮</button></div>}
        {valid&&!current&&<div><p>完成 {run.index} 题 · 答对 {run.answers.filter(Boolean).length} 题</p>
          {!!missed.length&&<><div className="studio-row">{missed.map(w=><button key={w.id} onClick={()=>choose(w.id)}>{w.term}</button>)}</div>
          <button onClick={()=>begin(missed)}>重练错题</button></>}</div>}
        {run&&!valid&&<p>当前词书发生变化，请重新组卷。</p>}
        <div className="studio-row">
          <select aria-label="专项题型" value={mode} onChange={e=>pick(e.target.value)}>{Object.entries({mixed:"混合练习",...names}).map(([v,s])=><option key={v} value={v}>{s}</option>)}</select>
          <select aria-label="专项范围" value={pool} onChange={e=>source(e.target.value)}>{Object.entries({book:"本书",due:"到期",today:"今日浏览",weak:"薄弱词",seen:"已浏览",favorite:"已收藏"}).map(([v,s])=><option key={v} value={v}>{s} · {pools[v].length}</option>)}</select>
          <select aria-label="题数" value={size} onChange={e=>sizeTo(Number(e.target.value))}>{[5,10,20,30,50].map(n=><option key={n} value={n}>{n} 题</option>)}</select>
          <button className="primary" disabled={!pools[pool].length} onClick={()=>begin(pools[pool])}>开始专项练习</button>
        </div>
        <small>按词去重，优先练习薄弱题型。每次点击「记录并继续」保存进度，单独统计，不改变原有复习计划。</small>
        {message&&<p role="status">{message}</p>}
        <CloudCopy rpc={user?.learningRpc} doc={"round:"+book.id} title="本书专项练习与掌握度" value={state} restore={restore}
          describe={data=>data.run?"已完成 "+data.run.index+" / "+(data.run.items?.length||0):"仅掌握度"}/>
        {oldVersion&&<details><summary>恢复上一次读取前的本机版本</summary><button onClick={()=>{try{const old=read(key+":previous",null);if(old)restore(old);else say("暂无旧版");}catch(e){say(e.message);}}}>恢复旧进度</button></details>}
      </>}
    </section>
    {!playing&&inspect&&<section><h3 className="garden-score">分项表现 · <button onClick={()=>open(inspect.id)}>{inspect.term}</button></h3>
      <div className="garden-facts">{Object.entries(names).map(([k,name])=>{const v=skills[inspect.id]?.[k];return <div key={k}><small>{name}</small><strong>{v?v.ok+" / "+v.n:"未测"}</strong></div>;})}</div>
      <small>专项答对次数 / 作答次数</small>
      <div className="studio-row">{book.words.filter(w=>skills[w.id]).slice(-40).map(w=><button key={w.id} onClick={()=>choose(w.id)}>{w.term}</button>)}</div>
    </section>}
  </>;
}
