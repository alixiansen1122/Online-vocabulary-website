import {useEffect,useRef,useState} from "react";
import {X, Sparkles} from "lucide-react";
import {lessons} from "../../../cloudfunctions/reader-agent/studio.js";
import {coachMessage} from "../../agent/activities.js";
import {diagnose,distinctSynonyms} from "../../agent/study.js";
import {createRichNote,noteDocument,plainTextToDocument} from "../../notes.js";
import reviewed from "../../data/reviewed-synonyms.json";
import {staticBilingualExamples} from "../vocabulary/examples.js";
import Usage from "./Usage.jsx";

export default function WordTutor({word,onUpgrade,sentence,record,note,onChangeNote,invoke,close,chat}){
  const dialog=useRef();
  const examples=staticBilingualExamples(word);
  const related=distinctSynonyms(word.term,reviewed.entries[word.term.toLowerCase()]?.items);
  const [task,pick]=useState(sentence?"例句解析":lessons[0]);
  const [question,write]=useState(sentence||"");
  const [reply,show]=useState(null);
  const [busy,wait]=useState(false);
  const [message,say]=useState("");
  const [added,mark]=useState(false);
  const [guess,choose]=useState("");
  const diagnosis=diagnose(word.term,record?.lastWrongInput);
  useEffect(()=>{
    const el=dialog.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  function select(t){
    pick(t);write(t==="例句解析"?examples[0]?.en?.slice(0,500)||"":"");
    show(null);say("");mark(false);choose("");
  }
  const text=reply?[reply.title,reply.body,reply.example,reply.translation].join("\n"):"";
  async function ask(retry=false){
    wait(true);say("");
    try{
      const input=retry?{...reply.input,question:(reply.input.question+" 换一种讲法。").slice(0,500)}
        :{mode:"tutor",term:word.term,task:reply?"自由提问":task,question:question.trim(),context:"",
          previous:reply?(reply.input.question+"\n"+text).slice(0,1200):""};
      const {content,cached}=await invoke(input);
      show({...content,cached,input});write("");mark(false);
    }catch(e){say(coachMessage(e));}finally{wait(false);}
  }
  function append(){
    const doc=noteDocument(note);
    const merged={...doc,content:[...doc.content,...plainTextToDocument(text).content]};
    const next=createRichNote(merged);
    if(JSON.stringify(next.content)!==JSON.stringify(merged)||!next.plainText.includes(reply.example)){
      say("笔记空间不足，请先复制内容。");return;
    }
    onChangeNote(next);mark(true);say("已追加到本词笔记");
  }
  const quiz=related[0];
  return <dialog className="coach tutor-pane" ref={dialog} aria-label="单词助手" onKeyDown={e=>e.stopPropagation()}
    onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===dialog.current)close();}}>
    <div className="coach-stack">
      <header><Sparkles size={20}/><h2>单词助手</h2>{chat&&<button onClick={chat}>自由对话</button>}<button aria-label="关闭单词助手" onClick={close}><X size={18}/></button></header>
      <div><h3 lang="en">{word.term}</h3><small>{word.phonetic}</small><p>{word.pos} {word.meaning}</p></div>
      {diagnosis&&<p className="coach-evidence">上次写成 {record.lastWrongInput}，{diagnosis}</p>}
      <div className="coach-row">{(invoke?lessons:lessons.slice(0,2)).map(t=><button key={t} disabled={busy} aria-pressed={t===task} onClick={()=>select(t)}>{t}</button>)}</div>
      {task==="单词精讲"&&<div className="coach-evidence">
        {word.roots?.map((r,i)=><p key={i}>{r.part} {r.note}</p>)}
        {examples[0]&&<><p lang="en">{examples[0].en}</p><small>{examples[0].zh}</small></>}
        <small>本地词书{invoke&&" · 继续生成可查看搭配、易错点和雅思用法"}</small>
      </div>}
      {task==="例句解析"&&!!examples.length&&<select aria-label="选择例句" disabled={busy} value={question} onChange={e=>{write(e.target.value);show(null);}}>
        <option value="">选择例句或粘贴句子</option>
        {sentence&&!examples.some(e=>e.en===sentence)&&<option value={sentence}>{sentence}</option>}{examples.map(({en},i)=><option key={i} value={en.slice(0,500)}>{en}</option>)}</select>}
      {task==="近义辨析"&&(quiz?<div className="coach-stack">
        <p>辨一辨 · 哪个词最符合这条词库提示？</p><p>{quiz.usage||quiz.meaning}</p>
        <div className="coach-row">{[word.term,...related.map(r=>r.term)].sort().map(t=><button key={t} onClick={()=>choose(t)}>{t}</button>)}</div>
        {guess&&<div><b>{guess===quiz.term?"答对了":"参考答案为 "+quiz.term}</b>
          {related.map(r=><p key={r.term}>{r.term} · {r.meaning} {r.usage}</p>)}</div>}
      </div>:<p>本地暂无辨析资料。{invoke&&"可在下方指定要比较的词。"}</p>)}
      {reply&&<article className="coach-answer" aria-live="polite"><small>{reply.cached?"公共词条缓存":"AI 生成"} · 请核对词义</small>
        <h4>{reply.title}</h4><p>{reply.body}</p><p lang="en">{reply.example}</p><small>{reply.translation}</small>
        <div className="coach-row"><button disabled={busy} onClick={()=>ask(true)}>重新生成</button>
          <button onClick={async()=>{try{await navigator.clipboard.writeText(text);say("已复制");}catch{say("请手动选择复制");}}}>复制</button>
          <button disabled={added||busy} onClick={append}>{added?"已加入笔记":"追加到笔记"}</button></div>
      </article>}
      {invoke&&<form className="coach-stack" onSubmit={e=>{e.preventDefault();ask();}}>
        <textarea aria-label="向助手提问" maxLength={500} value={question} disabled={busy} rows={3}
          placeholder={reply?"继续追问，例如换一个学术场景":task==="例句解析"?"输入例句":"例如，在雅思写作里怎么用？"} onChange={e=>write(e.target.value)}/>
        <small>点击生成会将单词、公开词书资料、输入内容和上轮回答发送至智谱。请勿输入隐私信息。</small>
        <button className="coach-primary" disabled={busy||((reply||task==="自由提问"||task==="例句解析")&&!question.trim())}>{busy?"正在生成…":reply?"追问":"生成讲解"}</button>
      </form>}
      {message&&<p role="status">{message}</p>}<Usage invoke={invoke} onUpgrade={onUpgrade}/>
    </div>
  </dialog>;
}
