import {useEffect,useState} from "react";
import {coachMessage} from "../../agent/activities.js";
import "./coach.css";

export default function Usage({invoke,admin=false,onUpgrade}){
  const [value,show]=useState();
  const [error,say]=useState("");
  const [revision,update]=useState(0);
  useEffect(()=>{
    if(!invoke)return;
    let active=true;
    const refresh=()=>update(n=>n+1);
    invoke({mode:admin?"metrics":"status"}).then(data=>{if(active){show(data);say("");}})
      .catch(e=>{if(active)say(coachMessage(e));});
    window.addEventListener("coach-usage",refresh);
    return ()=>{active=false;window.removeEventListener("coach-usage",refresh);};
  },[invoke,admin,revision]);
  if(!invoke)return <small>登录后可使用云端生成，本地练习随时可用。</small>;
  if(error)return <small>{error} <button onClick={()=>update(n=>n+1)}>刷新用量</button></small>;
  if(!value)return <small>读取用量…</small>;
  if(admin)return <section className="coach"><header><h2>今日 AI 用量</h2><small>{value.day} · 北京时间</small></header>
    <p>{value.users} 位用户 · {value.calls} 次请求 · 成功 {value.ok} · 缓存命中 {value.cached} · 失败 {value.failed}</p>
    <p>{value.tokens} tokens · 成功请求平均 {(value.ms/1000).toFixed(1)} 秒</p>
    <button onClick={()=>update(n=>n+1)}>刷新用量</button></section>;
  if(!value.allowed)return <small>该账号暂未开放云端生成。</small>;
  const exhausted=value.caps.some((n,i)=>value.used[i]>=n);
  return <><small className="coach-quota">今日剩余 · {["通用","阅读","作文"].map((label,i)=><span key={label}>{label} {Math.max(0,value.caps[i]-value.used[i])}/{value.caps[i]} · </span>)}北京时间零点重置</small>{exhausted&&onUpgrade&&value.tier!=="pro"&&<Upgrade onUpgrade={onUpgrade}/>}</>;
}

function Upgrade({onUpgrade}){
  const [hidden,dismiss]=useState(false);
  return !hidden&&<div className="coach-evidence"><span>部分额度已用完，明天恢复。复习和本地练习仍可继续。</span>
    <div className="coach-row"><button onClick={()=>dismiss(true)}>继续免费学习</button><button onClick={onUpgrade}>了解 AI Pro</button></div>
  </div>;
}
