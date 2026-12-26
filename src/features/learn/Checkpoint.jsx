import {useEffect,useState} from "react";
import {keyFor,read,write} from "./progress.js";
import CloudCopy from "./CloudCopy.jsx";

export default function Checkpoint({owner,book,allWords,user,kind,run,feedback,resume,pause}){
  const key=keyFor(owner,kind,book.id);
  const [saved,refresh]=useState(()=>read(key,null));
  const [message,say]=useState("");
  useEffect(()=>{
    if(!run)return;
    const ids=words=>words.map(w=>w.id);
    const position=run.index??run.position;
    const pack=run.finished||position>=run.words.length?null:{
      ...run,words:ids(run.words),terms:run.words.map(w=>w.term),groups:run.groups?.map(ids),
      missed:run.missed&&ids(run.missed),snapshots:undefined,sourceLabels:undefined,
      legacyIds:run.legacyIds&&[...run.legacyIds],answered:feedback?.correct?feedback.firstTry?"first":"retry":null
    };
    if(!write(key,pack))queueMicrotask(()=>say("无法保存复习断点，请检查本机存储空间"));
  },[key,run,feedback?.correct,feedback?.firstTry]);
  function restore(data){
    try{
      const map=new Map((allWords||book.words).map(w=>[w.id,w]));
      const list=ids=>ids.map(id=>map.get(id)).filter(Boolean);
      const words=list(data.words);
      if(!Array.isArray(data.terms)||!words.length||words.length!==data.words.length||words.some((w,i)=>w.term!==data.terms[i]))throw Error();
      if(kind==="session"){
        if(!Number.isInteger(data.index)||!words[data.index]||!Number.isInteger(data.correct)||typeof data.quiz!=="boolean")throw Error();
        if(data.answers!=null&&(!Array.isArray(data.answers)||data.answers.length!==data.index||
          data.answers.some(a=>a!=null&&(typeof a.ok!=="boolean"||!Number.isFinite(a.ms)||a.ms<0))))throw Error();
        resume({...data,words});
      }else if(kind==="spell"){
        const {index,answered,results}=data;
        if(!Number.isInteger(index)||!words[index]||!Array.isArray(results)||results.some(r=>!r||typeof r.id!=="string")||results.length!==index)throw Error();
        if(answered){
          if(answered==="retry")words.splice(index+4,0,words[index]);
          resume({...data,words,answered:null,index:index+1,finished:index+1>=words.length,results:[...results,{id:words[index].id,outcome:answered}]});
        }else resume({...data,words});
      }else{
        if(data.mode==="free"&&(!Array.isArray(data.missed)||!Array.isArray(data.groups)||typeof data.label!=="string"))throw Error();
        if(!Number.isInteger(data.position)||!words[data.position]||!["curve","free"].includes(data.mode))throw Error();
        resume({...data,words,groups:data.groups?.map(list),missed:data.missed&&list(data.missed),legacyIds:new Set(data.legacyIds),
          snapshots:new Map(),sourceLabels:new Map()});
      }
        return true;
    }catch{say("词库或断点有变化，无法接续。");return false;}
  }
  const label=kind==="session"?"记忆卡或测验":kind==="spell"?"拼写":"释义";
  return <div className="studio-row garden-resume">
    {run?(!run.finished&&(run.index??run.position)<run.words.length&&<button disabled={!!message} onClick={()=>{refresh(read(key,null));pause();}}>暂停并保存</button>):
    <>{saved&&<><button onClick={()=>restore(saved)}>继续上次{label} · 第 {(saved.position??saved.index)+1} 词</button>
      <button onClick={()=>{if(confirm("清除本机断点？已记录的成绩保留。")){write(key,null);refresh(null);}}}>放弃断点</button></>}
      <CloudCopy rpc={user?.learningRpc} doc={"legacy:"+kind+":"+book.id} title={label+"断点"} value={saved}
        restore={data=>{if(saved&&!confirm("用云端断点替换当前断点？"))throw Error("已取消");if(!restore(data))throw Error("词库或断点有变化，无法接续");}} describe={d=>"第 "+((d.index??d.position)+1)+" 词"} allowClear/></>}
    {message&&<small>{message}</small>}
  </div>;
}
