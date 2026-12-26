import {useState} from "react";
import {levels,types,checkedWorkshop} from "../../../cloudfunctions/reader-agent/studio.js";
import {coachMessage} from "../../agent/activities.js";
import {containsTerm} from "../../examples.js";
import {uniqueTerms} from "../../agent/study.js";
import {InteractiveText} from "../studio/InteractiveText.jsx";

const nextId=()=>crypto.randomUUID();
function Selector({label,items,value,set}){
  return <label>{label} <select value={value} onChange={e=>set(e.target.value)}>
    {items.map(v=><option key={v}>{v}</option>)}</select></label>;
}

function Passage({result,learning,answer}){
  const {content,terms,answers}=result;
  const missing=terms.filter(t=>!containsTerm(content.passage,t));
  return <article className="coach-answer">
    <h3>{result.topic} · {result.level}</h3>
    <small>覆盖 {terms.length-missing.length}/{terms.length} 个目标词 · 点击英文查词或收藏</small>
    {!!missing.length&&<p>未按原形出现的词 · {missing.join(" · ")}</p>}
    <InteractiveText learning={learning} reading text={content.passage} targets={terms}/>
    <details><summary>查看译文</summary><p>{content.translation}</p></details>
    {content.questions.map((q,i)=><div className="coach-stack" key={i}>
      <strong>{i+1}. {q.question}</strong>
      <div className="coach-row">{q.choices.map((c,j)=><button key={j} aria-pressed={answers[i]===j} onClick={()=>answer(i,j)}>{c}</button>)}</div>
      {answers[i]!=null&&<p role="status">{answers[i]===q.answer?"回答正确":"参考答案为 "+q.choices[q.answer]} · {q.explanation}</p>}
    </div>)}
  </article>;
}

function archive(key){
  try{
    const items=JSON.parse(localStorage.getItem(key));
    return items.slice(0,10).filter(r=>Array.isArray(r.terms)&&r.answers&&checkedWorkshop({mode:"article"},r.content));
  }catch{return [];}
}
export default function Workshop({learning,owner,recent}){
  const {user,stored,book,wordBooks,selectedWord}=learning;
  const key="coach:reading:"+JSON.stringify([owner,book.id]);
  const [saved,remember]=useState(()=>archive(key));
  const [mode,change]=useState("article");
  const [scope,select]=useState("chapter");
  const [level,difficulty]=useState(levels[2]);
  const [type,question]=useState(types[0]);
  const [length,size]=useState("100");
  const [count,limit]=useState("5");
  const [topic,subject]=useState("环境与自然");
  const [essay,write]=useState("");
  const [result,show]=useState(null);
  const [feedback,review]=useState(null);
  const [message,say]=useState("");
  const [busy,wait]=useState(false);
  const [offset,skip]=useState(0);
  const reading=mode==="article";
  const notebooks=wordBooks.filter(b=>b.id==="favorites"||b.notebook);
  const chapter=book.chapters?.find(c=>c.words.some(w=>w.id===selectedWord?.id))||book.chapters?.[0];
  const pool=scope==="chapter"?chapter?.words||book.words:scope==="recent"?recent:
    scope==="seen"?book.words.filter(w=>stored.viewed[w.id]).sort((a,b)=>stored.viewed[b.id]-stored.viewed[a.id]):
      notebooks.find(b=>b.id===scope)?.words||[];
  const terms=uniqueTerms(pool.slice(offset),Number(count));
  function store(items){
    try{localStorage.setItem(key,JSON.stringify(items));remember(items);return true;}
    catch{say("保存失败，请检查本机存储空间。");return false;}
  }
  function answer(i,j){
    const next={...result,answers:{...result.answers,[i]:j}};
    show(next);
    if(saved.some(r=>r.id===next.id))store(saved.map(r=>r.id===next.id?next:r));
  }
  async function submit(){
    say("");wait(true);
    try{
      const input=reading?{mode,terms,level,topic:topic.trim(),type,length:Number(length)}:{mode,level,terms,essay};
      const {content}=await user.agent(input);
      checkedWorkshop(input,content);
      if(reading)show({id:nextId(),topic:topic.trim(),terms,level,content,answers:{}});
      else review(content);
    }catch(e){say(coachMessage(e));}finally{wait(false);}
  }
  return <section className="coach coach-stack">
    <header><h2>雅思读写</h2><small>独立额度</small></header>
    <div className="coach-row">{["article","essay"].map(m=><button key={m} disabled={busy} aria-pressed={mode===m}
      onClick={()=>{change(m);say("");}}>{m==="article"?"定制阅读":"作文批改"}</button>)}</div>
    <fieldset disabled={busy} className="coach-stack">
      <div className="coach-row">
        <label>取词 <select value={scope} onChange={e=>{select(e.target.value);skip(0);}}>
          <option value="chapter">当前章节</option><option value="recent">近 7 天错词</option>
          <option value="seen">已浏览</option>{notebooks.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}
        </select></label>
        <Selector label="目标词" items={["5","10","20"]} value={count} set={v=>{limit(v);skip(0);}}/>
        <Selector label="难度" items={levels} value={level} set={difficulty}/>
        {pool.length>Number(count)&&<button onClick={()=>skip(offset+Number(count)>=pool.length?0:offset+Number(count))}>换一组</button>}
      </div>
      <p className="coach-evidence">{terms.join(" · ")||"没有可用目标词，可换一个范围"}</p>
      {reading?<div className="coach-row">
        <Selector label="约多少词" items={["100","300","500","800"]} value={length} set={size}/>
        <Selector label="题型" items={types} value={type} set={question}/>
        <label>主题 <input value={topic} maxLength={60} onChange={e=>subject(e.target.value)}/></label>
      </div>:<textarea aria-label="英文作文" placeholder="粘贴英文段落或作文，获得逐处修改建议和润色稿" value={essay} rows={7} maxLength={4500} onChange={e=>{write(e.target.value);review(null);}}/>}
      <small>点击后发送目标词、难度和{reading?"主题、篇幅、题型":"作文正文"}至智谱。生成内容仅供练习，请核对答案。{reading?"长文可能需要几十秒。":"不要输入个人信息，不提供官方评分。"}</small>
      <button className="coach-primary" disabled={!user?.agent||(reading?!topic.trim()||!terms.length:!essay.trim())} onClick={submit}>
        {!user?.agent?"请登录后使用":busy?"生成中…":reading?"生成阅读练习":"批改作文"}</button>
    </fieldset>
    {message&&<p role="status">{message}</p>}
    {reading&&result&&<>
      <Passage key={result.id} learning={learning} result={result} answer={answer}/>
      {!saved.some(r=>r.id===result.id)&&<button disabled={saved.length>=10} onClick={()=>{if(store([result,...saved]))say("已保存文章和答题进度");}}>保存到本机</button>}
    </>}
    {reading&&!!saved.length&&<details><summary>本机阅读收藏 {saved.length}/10</summary>
      {saved.map(r=><div key={r.id} className="coach-row"><button disabled={busy} onClick={()=>{show(r);say("");}}>继续阅读 · {r.topic} · {Object.keys(r.answers).length}/{r.content.questions.length}</button>
        <button onClick={()=>{if(window.confirm("从本机移除这篇阅读及答题进度？"))store(saved.filter(x=>x.id!==r.id));}}>移除</button></div>)}
    </details>}
    {!reading&&feedback&&<article className="coach-answer">
      <h3>写作反馈</h3><p>{feedback.feedback}</p>
      {feedback.corrections.map((c,i)=><div className="coach-evidence" key={i}><del>{c.before}</del> → <strong>{c.after}</strong><p>{c.why}</p></div>)}
      <h3>参考改写</h3><p lang="en">{feedback.revision}</p>
    </article>}
  </section>;
}
