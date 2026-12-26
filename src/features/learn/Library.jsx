import {useEffect,useMemo,useRef,useState} from "react";
import {InteractiveText} from "../studio/InteractiveText.jsx";
import {passageWords} from "../studio/learning.js";
import {speakWord,cancelSpeech} from "../../offlineTts.js";
import {pages,listBooks,openBook,addBook,changeBook,removeBook,extract} from "./books.js";
import SaveWords from "../agent/SaveWords.jsx";

function Reader({doc,learning,begin,back}){
  const {owner,stored,lexicon,book,wordBooks,setStored,wordById}=learning;
  const chunks=useMemo(()=>pages(doc.text),[doc.text]);
  const [index,set]=useState(Math.min(chunks.length-1,doc.page));
  const [notes,note]=useState(doc.notes);
  const [focus,expand]=useState(false);
  const [jump,choose]=useState("");
  const [rate,speed]=useState(1);
  const [playing,play]=useState(-1);
  const [loop,repeat]=useState(false);
  const [line,pick]=useState(0);
  const [error,warn]=useState("");
  const epoch=useRef(0);
  const text=chunks[index];
  const lines=useMemo(()=>text.split(/(?<=[.!?。？！])\s+|\n+/).map(s=>s.trim()).filter(Boolean),[text]);
  const words=useMemo(()=>passageWords(lexicon,text),[lexicon,text]);
  useEffect(()=>()=>{epoch.current++;cancelSpeech();},[]);
  function stop(){epoch.current++;cancelSpeech();play(-1);}
  function listen(i,all){
    const id=++epoch.current;
    function say(k){
      if(id!==epoch.current)return;
      if(!lines[k])return play(-1);
      play(k);pick(k);
      speakWord(lines[k],stored.accent,{sentence:true,once:true,rate,onDone:()=>{
        if(all&&k<lines.length-1)setTimeout(()=>say(k+1),250);
        else if(loop)setTimeout(()=>say(i),600);
        else if(id===epoch.current)play(-1);
      }});
    }
    say(i);
  }
  function save(patch){changeBook(owner,doc.id,patch).catch(()=>warn("本机保存失败，请先复制笔记。"));}
  function go(n){stop();pick(0);set(n);save({page:n});}
  function ask(prompt,extra){stop();learning.onChat(true,undefined,prompt,extra);}
  return <div className={focus?"garden-focus":""}><section className="garden-reading">
    <div className="studio-row"><button onClick={back}>返回图书馆</button>
      <button onClick={()=>expand(!focus)}>{focus?"退出沉浸":"沉浸阅读"}</button>
      <button disabled={!index} onClick={()=>go(index-1)}>上一页</button>
      <form className="studio-row" onSubmit={e=>{e.preventDefault();if(+jump>0&&+jump<=chunks.length){go(+jump-1);choose("");}}}>
        <input type="number" min={1} max={chunks.length} aria-label="跳至页码" value={jump} placeholder={String(index+1)} onChange={e=>choose(e.target.value)}/> / {chunks.length}
        <button disabled={!jump}>跳转</button>
      </form>
      <button disabled={index===chunks.length-1} onClick={()=>go(index+1)}>下一页</button></div>
    <h2>{doc.title}</h2>
    <progress value={index+1} max={chunks.length}/>
    <article key={index}><InteractiveText reading learning={learning} text={text}/></article>
    <div className="studio-row"><select aria-label="分析句子" value={line} onChange={e=>{stop();pick(+e.target.value);}}>
      {lines.map((s,i)=><option key={i} value={i}>{i+1}. {s.slice(0,48)}</option>)}</select>
      <select aria-label="精听语速" value={rate} onChange={e=>{stop();speed(+e.target.value);}}>{[0.7,0.85,1,1.2].map(n=><option key={n} value={n}>{n}×</option>)}</select>
      <label><input type="checkbox" checked={loop} onChange={()=>{stop();repeat(!loop);}}/> 循环</label></div>
    <p lang="en">{lines[line]}</p>
    <div className="studio-row">{playing>=0?<button onClick={stop}>停止朗读</button>:<><button onClick={()=>listen(line,false)}>读选中句</button>
      <button onClick={()=>listen(line,true)}>从此句连读本页</button></>}
      {import.meta.env.VITE_READER_COACH==="true"&&<>
        <button onClick={()=>ask("分析这句话的主干、从句和搭配，再给出自然中文翻译。",lines[line])}>分析长难句</button>
        <button onClick={()=>ask("根据这段文字用英语出三道阅读理解题，等我作答后再讲解。",text)}>本页阅读理解</button></>}</div>
    <textarea aria-label="本页笔记" placeholder="本页笔记，自动保存在本机" maxLength={4000} value={notes[index]||""} onChange={e=>{
      const next={...notes,[index]:e.target.value};note(next);save({notes:next});
    }}/>
    {error&&<p role="alert">{error}</p>}
    {!!words.length&&<><button onClick={()=>begin(words.slice(0,20),true)}>测一测本页词汇 · {Math.min(20,words.length)} 词</button>
      <SaveWords key={index} owner={owner} book={{...book,words:[...wordById.values()]}} books={wordBooks} words={words} edit={setStored} state={stored} request="收藏"/></>}
  </section></div>;
}
export default function Library({learning,begin}){
  const {owner}=learning;
  const [docs,list]=useState([]);
  const [doc,open]=useState(null);
  const [text,write]=useState("");
  const [title,name]=useState("");
  const [error,warn]=useState("");
  const [trash,toggle]=useState(false);
  const [busy,lock]=useState(false);
  useEffect(()=>{
    let ok=true;
    if(!doc)listBooks(owner).then(v=>{if(ok)list(v);}).catch(()=>warn("浏览器无法读取图书馆，请检查存储权限。"));
    return ()=>{ok=false;};
  },[owner,doc]);
  async function act(fn){
    if(busy)return;
    lock(true);warn("");
    try{await fn();list(await listBooks(owner));}catch(e){warn("操作失败，请检查文件和存储空间。"+e.message);}finally{lock(false);}
  }
  async function add(body,fileName){
    open(await addBook(owner,title||fileName||"",body));name("");write("");
  }
  if(doc)return <Reader {...{doc,learning,begin}} back={()=>open(null)}/>;
  return <section><h2>个人图书馆</h2>
    <small>全文和笔记保存在当前浏览器。支持 TXT、文字版 PDF、DOCX 和无加密 EPUB，每份不超过 12 MB。AI 分析前可检查所选片段。</small>
    <fieldset disabled={busy}><div className="studio-row"><input aria-label="文章标题" placeholder="文章标题" maxLength={90} value={title} onChange={e=>name(e.target.value)}/>
      <input type="file" aria-label="导入文章" accept=".txt,.pdf,.docx,.epub" onChange={e=>{const f=e.target.files[0];e.target.value="";if(f)act(async()=>add(await extract(f),f.name));}}/></div>
      <textarea rows={4} aria-label="文章正文" placeholder="也可以直接粘贴英文文章…" value={text} onChange={e=>write(e.target.value)}/>
      <div className="studio-row"><button className="primary" disabled={!text.trim()} onClick={()=>act(()=>add(text))}>保存并阅读</button>
        <button onClick={()=>toggle(!trash)}>{trash?"查看书架":"回收站"}</button></div>
      <p role="status">{busy?"处理中…":error}</p>
      {docs.filter(d=>d.trash===trash).map(d=><div key={d.id} className="studio-row">
        <button disabled={trash} onClick={()=>act(async()=>open(await openBook(owner,d.id)))}>{d.title} · 第 {d.page+1} 页</button>
        <small>{d.count} 字符</small><button onClick={()=>act(()=>changeBook(owner,d.id,{trash:!trash}))}>{trash?"还原":"移入回收站"}</button>
        {trash&&<button onClick={()=>{if(confirm("永久删除这篇文章和笔记？"))act(()=>removeBook(owner,d.id));}}>永久删除</button>}
      </div>)}
    </fieldset>
  </section>;
}
