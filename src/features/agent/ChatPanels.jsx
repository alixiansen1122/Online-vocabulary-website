import {useState} from "react";
import {defaultTeacher} from "../../agent/chatLibrary.js";
import {notePlainText} from "../../notes.js";
import {distinct} from "../../agent/chatTasks.js";
import {Plus,X} from "lucide-react";

export function Teachers({value,save}){
  const [index,pick]=useState(value.active);
  const [t,edit]=useState(value.list[index]);
  const field=k=>({value:t[k],onChange:e=>edit({...t,[k]:e.target.value})});
  const select=(k,label,items)=><label>{label}<select {...field(k)}>{items.map(s=><option key={s}>{s}</option>)}</select></label>;
  function change(i){pick(i);edit(value.list[i]||{...defaultTeacher,name:""});}
  return <form className="talk-stack" onSubmit={e=>{
    e.preventDefault();
    if(!t.name.trim())return;
    const list=[...value.list];
    list[index]={...t,name:t.name.trim()};
    save({list,active:index});
  }}>
    <div className="talk-row">{value.list.map((v,i)=><button type="button" key={i} aria-pressed={index===i} onClick={()=>change(i)}>{v.name}</button>)}
      {value.list.length<10&&<button type="button" onClick={()=>change(value.list.length)}><Plus size={15}/>新建老师</button>}</div>
    <div className="talk-fields">
      <label>老师名称<input required maxLength={24} {...field("name")}/></label>
      {select("style","教学风格",["温柔耐心","严格督促","幽默有趣","苏格拉底式提问"])}
      {select("language","回答语言",["中文","英文","中英双语"])}
      {select("depth","讲解程度",["简洁","标准","深入"])}
      {select("level","英语水平",["初中","高中","四级","六级","雅思","托福","商务英语"])}
      <label>目标分数<input placeholder="如 7.0" maxLength={24} {...field("target")}/></label>
    </div>
    <label>自定义指令<textarea rows={4} maxLength={560} placeholder="每次先给提示，等我作答后再讲解。" {...field("instructions")}/></label>
    <small>按账号保存在此浏览器，发送云端问题时使用当前配置。请不要填写隐私信息。</small>
    <div className="talk-row"><button className="talk-main" disabled={!t.name.trim()}>保存并使用</button>
      {value.list.length>1&&index<value.list.length&&<button type="button" onClick={()=>{
        if(window.confirm("删除这个老师配置？"))save({list:value.list.filter((_,i)=>i!==index),active:0});
      }}>删除老师</button>}</div>
  </form>;
}

export function Materials({learning,scope,value,save}){
  const {book,stored,wordById,wordBooks,selectedWord}=learning;
  const [words,choose]=useState(value.words);
  const [extra,write]=useState(value.extra);
  const [query,search]=useState("");
  const [notice,say]=useState("");
  function add(list){
    const all=distinct([...words,...list]);
    choose(all.slice(0,40));
    say(!list.length?"该范围暂无单词。":all.length>40?"本轮最多引用 40 词，已截取前 40 个。":"已选 "+all.length+" 词");
  }
  const notes=Object.keys(stored.notes).map(id=>wordById.get(id)).filter(Boolean);
  const sources=[["当前词书",book.words],...book.chapters.map((c,i)=>["第 "+(i+1)+" 章 · "+c.title,c.words]),
    ...wordBooks.filter(b=>b.notebook||b.id==="favorites").map(b=>["生词本 · "+b.title,b.words])];
  const matches=query.trim()?[...wordById.values()].filter(w=>w.term.toLowerCase().includes(query.toLowerCase().trim())).slice(0,8):[];
  function append(text){
    const next=[extra,text].filter(Boolean).join("\n");
    if(next.length>2600)say("资料超过 2600 字，请手动精简后再加入。");
    else{write(next);say("已加入下方资料，可继续编辑");}
  }
  return <div className="talk-stack">
    <div className="talk-row">
      {selectedWord&&<button onClick={()=>add([selectedWord])}>当前词</button>}
      <button disabled={!scope} onClick={()=>add(scope.mistakes())}>近 7 天错词</button>
      <button disabled={!scope} onClick={()=>add(scope.browsed(""))}>已浏览</button>
      <button disabled={!scope} onClick={()=>{
        const s=scope.summary(7);
        append("本书本机近七天拼写 "+s.attempts+" 次，错 "+s.errors+" 次，首答正确 "+s.firstTryCorrect+" 次。");
      }}>学习统计</button>
    </div>
    <select aria-label="添加词书或章节" value="" onChange={e=>{if(e.target.value)add(sources[Number(e.target.value)][1]);}}>
      <option value="">选择词书、章节或生词本…</option>
      {sources.map(([label,list],i)=><option key={i} value={i}>{label} · {list.length} 词</option>)}
    </select>
    <input aria-label="手动添加单词" placeholder="搜索词库，手动加词" value={query} onChange={e=>search(e.target.value)}/>
    {!!matches.length&&<div className="talk-row">{matches.map(w=><button key={w.id} onClick={()=>{add([w]);search("");}}>+ {w.term}</button>)}</div>}
    <div className="talk-row">{words.map(w=><button key={w.id} onClick={()=>choose(words.filter(v=>v.id!==w.id))}>{w.term} <X size={14}/></button>)}
      {!!words.length&&<button onClick={()=>choose([])}>清空选词</button>}</div>
    <select aria-label="引用单篇笔记" value="" onChange={e=>{
      const w=wordById.get(e.target.value);
      if(w)append(w.term+" · "+notePlainText(stored.notes[w.id]));
    }}><option value="">我的笔记 · 选择一篇引用</option>{notes.map(w=><option key={w.id} value={w.id}>{w.term}</option>)}</select>
    <label>文章、笔记或补充资料 · {extra.length}/2600<textarea rows={4} value={extra} maxLength={2600} onChange={e=>write(e.target.value)} placeholder="粘贴文章片段，或编辑上方加入的笔记与统计…"/></label>
    <small role="status">{notice}</small>
    <small>仅本轮使用。云端提问会发送所选英文词和上述文字，资料原文不写入本机对话记录。</small>
    <div className="talk-row"><button className="talk-main" onClick={()=>save({words,extra})}>使用所选资料</button>
      <button onClick={()=>save({words:[],extra:""})}>全部移除</button></div>
  </div>;
}
