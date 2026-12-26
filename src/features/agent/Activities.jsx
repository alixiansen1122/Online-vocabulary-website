import { useEffect, useRef, useState } from "react";
import { validateActivity, validateContent } from "../../../cloudfunctions/reader-agent/protocol.js";
import { coachMessage, evidence, fragments, localActivity, targets } from "../../agent/activities.js";
import { bounded } from "../../agent/bounded.ts";

function Reading({data,words,open}) {
  const [answer,choose] = useState(null);
  const parts = fragments(data.passage,words);
  const missing = words.filter(w=>!parts.some(p=>p.word===w));
  return <div className="coach-stack">
    <p className="coach-text" lang="en">{parts.map(({text,word},i)=>word ?
      <button key={i} className="coach-term" title={word.meaning} onClick={()=>open(word.id)}>{text}</button> : text)}</p>
    <small>点击高亮单词可离开本轮，进入词条查看释义和笔记。</small>
    {!!missing.length && <p>短文未覆盖 · {missing.map(w=>w.term).join(" · ")}</p>}
    <strong>{data.question}</strong>
    {data.choices.map((text,i)=><button key={i} disabled={answer!==null} onClick={()=>choose(i)}>{text}</button>)}
    {answer===null ? <button onClick={()=>choose(-1)}>跳过此题</button>
      : <p role="status">{answer===data.answer ? "回答正确" : "参考答案 · "+data.choices[data.answer]}</p>}
  </div>;
}

export default function Activities({sentences,planWords,profile,invoke,open,start}) {
  const words=targets(planWords);
  const [mode,select]=useState("");
  const [topic,change]=useState(profile.enabled && profile.interest || "Travel");
  const [cloud,allow]=useState(false);
  const [turns,record]=useState([]);
  const [reply,write]=useState("");
  const [examples,setExamples]=useState([]);
  const [reading,show]=useState(null);
  const [finished,finish]=useState(false);
  const [busy,wait]=useState(false);
  const [error,say]=useState("");
  const active=useRef(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  const usage=evidence(words,turns);
  const missing=usage.filter(item=>!item.examples.length).map(item=>item.word);
  function close() {
    active.current?.abort(); active.current=null;
    wait(false); select(""); record([]); show(null); setExamples([]); write(""); say(""); finish(false);
  }
  async function ask(kind,history=[]) {
    if (active.current) return;
    const controller=new AbortController();
    active.current=controller;
    const timer=setTimeout(()=>controller.abort("timeout"),52000);
    const input={mode:kind,terms:words.map(w=>w.term.trim()),topic:topic.trim(),turns:history};
    wait(true); say("");
    try {
      validateActivity(input);
      const value=cloud ? (await bounded(invoke(input),controller.signal)).content : localActivity(input);
      if (controller.signal.aborted) return;
      validateContent(kind,value,input.terms);
      select(kind);
      if(kind==="sentences")setExamples(value.examples);
      else if (kind==="reading") show(value);
      else {record([...history,value.reply]);write("");}
    } catch (e) {
      if (!controller.signal.aborted) say(coachMessage(e));
      else if(controller.signal.reason==="timeout")say("生成超时，请稍后再试");
    } finally {
      clearTimeout(timer);
      if (active.current===controller) {active.current=null;wait(false);}
    }
  }
  function send(event) {
    event.preventDefault();
    if (!reply.trim() || busy) return;
    const history=[...turns,reply.trim()];
    if (history.length>=10) {record(history);finish(true);write("");}
    else ask("dialogue",history);
  }
  if (!words.length) return null;
  return <details open={sentences||undefined} className="coach-extra" onToggle={e=>{if(!e.currentTarget.open)close();}}>
    <summary>{sentences?"逐词造句":"情景对话与阅读 · 造句"} · {words.length} 个目标词</summary>
    <div className="coach-stack">
      <p>目标词 · {words.map(w=>w.term).join(" · ")}</p>
      {sentences&&!mode&&<small>已在本机筛选，最多 5 词。{invoke?"请确认下方授权，再点击「生成双语例句」。":"请登录已开通云端教练的账号生成例句。"}</small>}
      {!mode && <>
        <input maxLength={60} aria-label="练习主题" value={topic} disabled={busy} onChange={e=>change(e.target.value)}/>
        {invoke && <label><input type="checkbox" checked={cloud} disabled={busy} onChange={e=>allow(e.target.checked)}/> 同意发送以上目标词、主题及本轮对话给智谱免费模型（GLM-4.7-Flash 或 GLM-4-Flash-250414）</label>}
        <small>{cloud ? "例句和对话使用通用额度，阅读使用阅读额度。请核对释义和答案。" : "本地模板练习 · 不联网，不计入拼写成绩。"}</small>
        <div className="coach-row">
          {invoke&&<button className="coach-primary" disabled={!cloud||busy||!topic.trim()} onClick={()=>ask("sentences")}>生成双语例句</button>}
          <button disabled={busy || !topic.trim()} onClick={()=>ask("dialogue")}>开始情景对话</button>
          <button disabled={busy || !topic.trim()} onClick={()=>ask("reading")}>阅读与答题</button>
        </div>
      </>}
      {mode && <strong>{cloud ? "云端 AI" : "本地模板"} · {topic}</strong>}
      {mode==="sentences"&&examples.map((item,i)=><article key={words[i].id}>
        <b>{words[i].term}</b><p lang="en">{item.en}</p><p>{item.zh}</p>
      </article>)}
      {reading && <Reading data={reading} words={words} open={open}/>}
      {mode==="dialogue" && <>
        <div className="coach-conversation">{turns.map((text,i)=><p key={i}><b>{i%2?"我":"教练"} · </b>{text}</p>)}</div>
        {!finished && <form className="coach-stack" onSubmit={send}>
          <textarea rows={2} value={reply} maxLength={500} disabled={busy} aria-label="英文回答" onChange={e=>write(e.target.value)}/>
          <div className="coach-row"><button className="coach-primary" disabled={!reply.trim() || busy}>提交回答</button>
            <button type="button" disabled={busy} onClick={()=>finish(true)}>结束对话</button></div>
        </form>}
        <small>只匹配你的回答中的完整词形，命中不代表掌握。最多 5 轮。</small>
        {usage.map(({word,examples})=><p key={word.id}><b>{word.term}</b> · {examples.join(" / ") || "尚未使用"}</p>)}
        {finished && !!missing.length && <button onClick={()=>start(missing)}>练习未使用的 {missing.length} 个词</button>}
      </>}
      {error && <p role="alert">{error}</p>}
      {(busy || mode) && <button onClick={close}>{busy ? "取消生成" : "返回选题"}</button>}
    </div>
  </details>;
}
