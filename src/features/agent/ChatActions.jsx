import {useState} from "react";
import SaveWords from "./SaveWords.jsx";
import {SynonymQuiz} from "../studio/SynonymQuiz.jsx";
import Session from "../studio/Session.jsx";
import CoachPractice from "./CoachPractice.jsx";
import {createRichNote,noteDocument,plainTextToDocument} from "../../notes.js";

export function NoteAction({learning,text,done}){
  const {selectedWord,wordById,stored,changeNote}=learning;
  const [query,search]=useState(selectedWord?.term||"");
  const [message,say]=useState("");
  const words=[...wordById.values()].filter(w=>w.term.toLowerCase().includes(query.trim().toLowerCase())).slice(0,20);
  const [id,select]=useState(selectedWord?.id);
  const word=words.find(w=>w.id===id);
  function append(){
    const doc=noteDocument(stored.notes[id]);
    const merged={...doc,content:[...doc.content,...plainTextToDocument(text).content]};
    const next=createRichNote(merged);
    if(JSON.stringify(next.content)!==JSON.stringify(merged))return say("笔记空间不足，请手动复制。");
    changeNote(id,next);
    done("已追加到 "+word.term+" 的笔记");
  }
  return <div className="talk-stack">
    <input aria-label="查找笔记所属单词" value={query} onChange={e=>{search(e.target.value);select("");}}/>
    <select aria-label="笔记所属单词" value={id||""} onChange={e=>select(e.target.value)}>
      <option value="">选择单词…</option>
      {words.map(w=><option key={w.id} value={w.id}>{w.term} · {w.meaning}</option>)}
    </select>
    <p className="talk-quote">{text}</p>
    <small>确认后追加到单词笔记，沿用原来的学习数据同步方式。</small>
    <button disabled={!word} className="talk-main" onClick={append}>确认追加笔记</button>
    {message&&<small role="alert">{message}</small>}
  </div>;
}
export function Practice({task,learning,leave,close}){
  const [run,start]=useState({words:task.words,quiz:false,index:0,correct:0});
  const [now]=useState(Date.now);
  return <div className="talk-stack">
    <button onClick={leave}>← 返回对话</button>
    {task.kind==="compare"?<div className="study-studio"><SynonymQuiz sourceWords={task.words} accent={learning.stored.accent} open={id=>{close();learning.open(id);}}/></div>:
    task.kind==="spell"?<div className="coach"><CoachPractice words={task.words} preferences={learning.stored} onAttempt={learning.onAttempt} close={leave}/></div>:
    <div className="study-studio"><Session {...learning} run={run} start={start} now={now} exit={leave}
      go={k=>{close();learning.onStudio(k);}} open={id=>{close();learning.open(id);}}/></div>}
  </div>;
}

export function Task({task,learning,begin,attach,saveDaily,done,cancel}){
  const {owner,book,stored,wordBooks,wordById,setStored}=learning;
  const [words,choose]=useState(task.words||[]);
  const [message,say]=useState("");
  const valid=words.every(w=>wordById.get(w.id)?.term===w.term);
  function goal(){
    if(task.minutes<1||task.minutes>60)return say("当前教练支持每天 1–60 分钟，请调整目标。");
    try{
      localStorage.setItem("coach:goal:"+JSON.stringify([owner,book.id]),JSON.stringify({date:task.date,minutes:task.minutes}));
      done("备考目标已保存至本机，可在 AI 教练的今日简报查看。");
    }catch{say("本机空间不足，未保存目标。");}
  }
  return <div className="talk-stack talk-task">
    <small>本机预览 · 不扣 AI 额度</small>
    <h3>{task.label}</h3>
    {task.detail&&<p>{task.detail}</p>}
    {task.kind==="goal"&&<button className="talk-main" onClick={goal}>确认保存备考目标</button>}
    {task.words&&<>
      <p>匹配 {task.total} 词，已选 {words.length} 词。点击单词可移除。</p>
      {!words.length&&<small>暂无所选词，请更改范围或重新筛选。</small>}
      <div className="talk-row talk-picks">{words.map(w=><button key={w.id} title={w.meaning} onClick={()=>choose(words.filter(x=>x.id!==w.id))}>{w.term} ×</button>)}</div>
      {!valid?<small>词书有变化，请重新筛选。</small>:!!words.length&&<>
        {task.compare&&<details open><summary>形近辨析 · 点开词义核对</summary>{words.map(w=><p key={w.id}><b>{w.term}</b> {w.meaning}</p>)}</details>}
        {task.kind==="compose"?<button className="talk-main" onClick={()=>attach(words,task.prompt)}>引用词单，继续提问</button>:<>
          {task.kind!=="save"&&<div className="talk-row">
            <button className={task.kind==="review"?"talk-main":""} onClick={()=>begin({words,kind:"review"})}>开始释义复习</button>
            <button className={task.kind==="spell"?"talk-main":""} onClick={()=>begin({words,kind:"spell"})}>开始拼写</button>
            <button onClick={()=>begin({words,kind:"compare"})}>近义词辨析</button>
            <button onClick={()=>attach(words.slice(0,40),"")}>引用前 {Math.min(words.length,40)} 词提问</button>
          </div>}
          <SaveWords key={JSON.stringify(words.map(w=>w.id))} owner={owner} book={{...book,words:[...wordById.values()]}}
            books={wordBooks} words={words} state={stored} edit={setStored} request={task.kind==="save"?task.prompt+" 生词本":""}/>
        </>}
      </>}
      {task.daily&&<button onClick={()=>saveDaily(task.prompt)}>确认保存每日任务 · 每次打开手动开始</button>}
    </>}
    {message&&<small role="alert">{message}</small>}
    <button onClick={cancel}>返回对话</button>
  </div>;
}
