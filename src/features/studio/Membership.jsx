import {useEffect,useState} from "react";
import {Clock3} from "lucide-react";
import "./membership.css";

import {plans} from "./plans.js";
const date=s=>new Date(s).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false});


export function MemberNotice({access,area,now,eligible,info,call,support}){
  const [show,display]=useState(false);
  const invite=call&&eligible&&area!=="support"&&info&&!info.member&&!info.hasSupported;
  useEffect(()=>{
    if(!invite)return;
    let active=true;
    call({action:"support.invite"}).then(v=>{if(active&&v.show)display(true);}).catch(()=>{});
    return ()=>{active=false;};
  },[call,invite]);
  if(access.pro&&Date.parse(access.until)-now<7*86400000)return <div className="member-note">AI Pro 将于 {date(access.until)} 到期，届时恢复{access.lifetime?"永久支持者":"免费"}权益。{area!=="support"&&<button onClick={support}>查看续期</button>}</div>;
  if(!invite||!show)return null;
  return <div className="member-note">谢谢你坚持学习。喜欢这个网站的话，可以为服务器续杯。
    <button onClick={support}>看看支持者权益</button><button onClick={()=>display(false)}>继续学习</button></div>;
}

export function GrantPanel({orders,busy,save}){
  const [account,set]=useState("");
  const [sku,pick]=useState("monthly");
  function issue(){
    if(!confirm("确认给 "+account.trim()+" 补发 "+plans[sku].name+"？不计入实付金额。"))return;
    save("extend",{request:crypto.randomUUID(),account:account.trim(),sku},"已补发权益",()=>set(""));
  }
  return <div className="pledge">
    <h3>会员补发与到期管理</h3>
    <div className="studio-row"><input aria-label="补发账号" placeholder="邮箱或用户 ID" value={account} onChange={e=>set(e.target.value)}/>
      <select aria-label="补发档位" value={sku} onChange={e=>pick(e.target.value)}>
        {Object.entries(plans).map(([key,p])=><option value={key} key={key}>{p.name}</option>)}</select>
      <button disabled={busy||!account.trim()} onClick={issue}>补发权益</button>
    </div>
    <small>续期自动顺延。请先在收款平台核实退款，再撤销对应授权。此操作不会原路退款，爱发电统计仍为平台报送的付款总额。</small>
    <details><summary>订单授权记录 · 本页 {Math.min(orders.length,50)} 条</summary>
      {orders.slice(0,50).map(o=><div className="studio-row" key={o.id}>
        <span>{o.email||o.who} · {plans[o.sku]?.name} · {o.channel} · {date(o.granted)}</span>
        {!o.cancelled&&o.expires&&o.sku!=="lifetime"&&<small><Clock3 size={14}/>账号 Pro 到期 {date(o.expires)}</small>}
        {o.cancelled?<small>已撤销</small>:<button disabled={busy} onClick={()=>{
          if(confirm("已核实退款或误发？仅撤销这笔授权，其余权益保留。"))save("voidOrder",{id:o.id},"已撤销该笔授权");
        }}>撤销本笔</button>}
      </div>)}</details>
  </div>;
}
