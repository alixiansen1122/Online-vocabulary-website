import {useInterface} from "../interface/preferences.js";
import {useEffect,useMemo,useState} from "react";
import {groupWords,keyFor,recentErrors} from "./progress.js";
import {useSaved} from "./useSaved.js";
import {changeMark} from "../vocabulary/notebooks.js";
import SaveWords from "../agent/SaveWords.jsx";

const defaults={days:7,min:0,tag:"",pos:"",fresh:false,unique:true,query:""};
export default function Shelf({learning,begin}){
  const {notify}=useInterface();
  const {book,owner,stored,setStored,wordBooks,local}=learning;
  const [shelf,save,error]=useSaved(keyFor(owner,"shelf",book.id),{tags:{},rules:[]});
  const {tags,rules}=shelf;
  const [now]=useState(Date.now);
  const [history,load]=useState(null);
  const [cfg,set]=useState(defaults);
  const [name,title]=useState("");
  const [label,tag]=useState("");
  const [selected,pick]=useState([]);
  const [limit,more]=useState(60);
  useEffect(()=>{
    let active=true;
    local.coachHistory().then(h=>{if(active)load(h.owner===owner?h:false);}).catch(()=>{if(active)load(false);});
    return ()=>{active=false;};
  },[local,owner]);
  const errors=useMemo(()=>recentErrors(history,owner,cfg.days,now),[history,owner,cfg.days,now]);
  const pool=useMemo(()=>book.words.filter(w=>!cfg.query||(w.term+" "+w.meaning).toLowerCase().includes(cfg.query.toLowerCase())),[book,cfg.query]);
  const rows=useMemo(()=>groupWords(pool,{...cfg,tags},stored,errors),[pool,cfg,tags,stored,errors]);
  const chosen=rows.filter(w=>selected.includes(w.id));
  const update=patch=>{set({...cfg,...patch});pick([]);more(60);};
  function apply(add){
    const next={...tags},s=label.trim();
    if(!s)return;
    for(const {id} of chosen){
      const values=new Set(next[id]);
      if(add)values.add(s);else values.delete(s);
      if(values.size)next[id]=[...values];else delete next[id];
    }
    save({...shelf,tags:next});
  }
  return <section><h2>智能词本</h2><small>筛选「{book.title}」· 规则和标签保存在本机，按实际学习记录动态更新。</small>
    {!!rules.length&&<div className="studio-row">{rules.map(r=><div key={r.name} className="studio-row">
      <button onClick={()=>{update(r.filter);title(r.name);}}>{r.name}</button>
      <button aria-label={"删除规则 "+r.name} onClick={()=>save({...shelf,rules:rules.filter(x=>x!==r)})}>×</button></div>)}</div>}
    <div className="studio-row">
      <input placeholder="搜索单词或释义" value={cfg.query} onChange={e=>update({query:e.target.value})}/>
      <select aria-label="错拼范围" value={cfg.days} onChange={e=>update({days:+e.target.value})}>{[1,7,14,30,90].map(n=><option key={n} value={n}>近 {n} 天</option>)}</select>
      <select aria-label="错拼次数" value={cfg.min} onChange={e=>update({min:+e.target.value})}>{[0,1,2,3,5].map(n=><option key={n} value={n}>{n?"错拼 ≥ "+n+" 次":"全部次数"}</option>)}</select>
      <select aria-label="词性" value={cfg.pos} onChange={e=>update({pos:e.target.value})}>{Object.entries({"":"全部词性",n:"名词",v:"动词",adj:"形容词",adv:"副词",prep:"介词"}).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
      <select aria-label="筛选标签" value={cfg.tag} onChange={e=>update({tag:e.target.value})}><option value="">全部标签</option>{[...new Set([...Object.values(tags).flat(),cfg.tag])].filter(Boolean).map(s=><option key={s}>{s}</option>)}</select>
      <label><input type="checkbox" checked={cfg.fresh} onChange={()=>update({fresh:!cfg.fresh})}/> 排除间隔已达 21 天的词</label>
      <label><input type="checkbox" checked={cfg.unique} onChange={()=>update({unique:!cfg.unique})}/> 同词去重</label>
      <button onClick={()=>{update(defaults);title("");}}>重置筛选</button>
    </div>
    <div className="studio-row"><input maxLength={30} placeholder="规则名称" value={name} onChange={e=>title(e.target.value)}/>
      <button disabled={!name.trim()} onClick={()=>save({...shelf,rules:[{name:name.trim(),filter:cfg},...rules.filter(r=>r.name!==name.trim())]})}>保存或更新规则</button></div>
    <p>{rows.length} 词 · 已选 {chosen.length} 词 {error}</p>
    {history===false&&<p>暂时无法读取错拼记录</p>}
    <div className="studio-row"><button onClick={()=>pick(rows.slice(0,200).map(w=>w.id))}>选中前 {Math.min(200,rows.length)} 词</button><button onClick={()=>pick([])}>取消选择</button>
      <button className="primary" disabled={!chosen.length} onClick={()=>begin(chosen)}>复习所选</button></div>
    {!!chosen.length&&<><div className="studio-row"><input placeholder="标签名" maxLength={20} value={label} onChange={e=>tag(e.target.value)}/>
      <button disabled={!label.trim()} onClick={()=>apply(true)}>添加标签</button><button disabled={!label.trim()} onClick={()=>apply(false)}>移除标签</button>
      {(book.notebook||book.id==="favorites")&&<button onClick={()=>{
        if(confirm("从当前生词本移除所选 "+chosen.length+" 词？学习记录保留。")){
          setStored(s=>chosen.reduce((a,w)=>changeMark(a,book.id,w.id,false),s));pick([]);
          notify("已移出 "+chosen.length+" 个单词",()=>setStored(s=>chosen.reduce((a,w)=>changeMark(a,book.id,w.id,true),s)));
        }
      }}>从本册移除</button>}</div>
      <SaveWords key={JSON.stringify(chosen.map(w=>w.id))} owner={owner} book={book} books={wordBooks} words={chosen} edit={setStored} state={stored} request="加入生词本"/></>}
    <div className="garden-terms">{rows.slice(0,limit).map(w=><label key={w.id}><input type="checkbox" checked={selected.includes(w.id)} disabled={chosen.length>=200&&!selected.includes(w.id)} onChange={e=>pick(e.target.checked?[...selected,w.id]:selected.filter(id=>id!==w.id))}/>
      <strong>{w.term} <small>{tags[w.id]?.join(" · ")}</small></strong><span>{w.meaning}</span><small>错 {errors.get(w.id)||0}</small></label>)}
      {limit<rows.length&&<button onClick={()=>more(limit+60)}>加载更多单词</button>}</div>
  </section>;
}
