import {useEffect,useState} from "react";
import {ArrowUpRight,Check,Copy,Leaf,Sparkles,Clock3} from "lucide-react";
import Usage from "../agent/Usage.jsx";
import alipay from "../../assets/sponsor/alipay.png";
import wechat from "../../assets/sponsor/wechat.png";
import "./membership.css";

import {plans} from "./plans.js";
const tiers={free:"免费学习",legacy:"永久支持者 · 原有权益",lifetime:"永久支持者",pro:"AI Pro"};
const date=s=>new Date(s).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false});
const features=[
 ["通用 AI / 天",5,15,100],["阅读 / 天","1 篇","3 篇","20 篇"],["批改 / 天","1 次","2 次","10 次"],
 ["风景主题、字体和壁纸","预览","✓","✓"],["学习报告","近 7 天","含年度","含年度"],["金色年轮海报","—","✓","✓"]
];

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

function Checkout({order,info,refresh,register,close,busy}){
  const [channel,choose]=useState("爱发电");
  const [message,say]=useState("");
  const plan=plans[order.sku];
  const settled=info.orders?.find(o=>o.id===order.id);
  if(settled)return <div className="member-note" role="status"><Check size={20}/>{plan.name}{settled.cancelled?"已撤销":"已开通"}<button onClick={close}>知道了</button></div>;
  return <div className="membership-checkout">
    <div className="studio-row"><h3>{plan.name} · ¥{plan.price}</h3><button onClick={close}>收起</button></div>
    <div className="studio-row">{["爱发电","微信","支付宝"].map(c=><button key={c} aria-pressed={channel===c} onClick={()=>{choose(c);say("");}}>{c}</button>)}</div>
    {channel==="爱发电"?<>
      <p>复制下方绑定码，前往爱发电选择自选金额，实付 <b>¥{plan.price}</b>，将绑定码单独粘贴到订单留言。一次付款对应一份权益。</p>
      <div className="studio-row"><code>{order.code}</code><button onClick={async()=>{try{await navigator.clipboard.writeText(order.code);say("绑定码已复制");}catch{say("请长按或选中绑定码复制");}}}><Copy size={15}/>复制绑定码</button></div>
      <small>请在北京时间 {date(order.validUntil)} 前使用。请勿写入邮箱或其他隐私信息。如平台无法输入准确金额或留言，请选微信或支付宝。</small>
      <div className="studio-row"><a className="member-external" href="https://ifdian.net/a/ciyaQWQ" target="_blank" rel="noopener noreferrer">前往爱发电 <ArrowUpRight size={16}/></a>
        <button disabled={busy} onClick={()=>refresh()}>我已付款，核对订单</button></div>
      <small>付款后返回此页刷新。同步间隔约 1 分钟，未显示前请勿重复付款。漏填留言可提交人工核对。</small>
    </>:<>
      <p>请使用{channel}扫码支付 ¥{plan.price}，付款后提交登记，管理员核实后开通。</p>
      <img className="member-code" src={channel==="微信"?wechat:alipay} alt={channel+"收款码"}/>
    </>}
    <div className="studio-row"><button onClick={()=>register(order.sku,channel)}>登记付款并申请人工核对</button></div>
    <small role="status">{message}</small>
  </div>;
}

export function Membership({community,info,invoke,go,register,refresh}){
  const {call,busy,run,connected}=community;
  const [annual,year]=useState(false);
  const [order,select]=useState(null);
  const [category,pick]=useState(2);
  const pro=annual?"annual":"monthly";
  const plan=plans[pro];
  function buy(sku){
    run(async()=>{
      const data=await call({action:"support.checkout",sku});
      if(data.cents!==Math.round(Number(plans[sku].price)*100))throw Error("价格已更新，请刷新页面");
      select(data);
      return "";
    });
  }
  function trial(){
    run(async()=>{
      await call({action:"support.trial",category});
      window.dispatchEvent(new Event("coach-usage"));
      await refresh(false);
      return "已增加 1 次今日额度，可在 AI 教练里使用。";
    });
  }
  return <section className="membership">
    <div className="member-heading"><div><small>学习中心 / 支持计划</small><h2>支持者中心</h2></div>
      <strong><Leaf size={16}/>{connected?tiers[info?.tier]||"读取权益中":"访客"}</strong>
    </div>
    {!info?.pro&&info?.until&&<p>上次 AI Pro 已于 {date(info.until)} 到期，当前权益为{tiers[info.tier]}。</p>}
    {info?.pro&&<p>有效期至 {date(info.until)}（北京时间） · 到期恢复{info.lifetime?"永久支持者":"免费"}权益。</p>}
    {info?.legacy&&<p className="member-note">原永久权益已保留，每天通用 50 次、阅读 10 篇、作文 5 次。开通 Pro 后取更高额度。</p>}
    <Usage invoke={invoke}/>
    <p>词书、记忆图、单词发音、拼写和释义复习继续免费。登录账号可免费同步学习数据。</p>
    <div className="member-plans">
      <div className="member-plan">
        <h3><Leaf size={19}/>永久支持者</h3>
        <div><span className="member-price">¥19.9</span> <small>一次开通</small></div>
        <p>七套风景主题、本机字体与壁纸、年度分析和专属海报。</p>
        <button onClick={()=>buy("lifetime")} disabled={!info||busy||info.lifetime}>{info?.lifetime?"已拥有永久权益":"选择永久支持者"}</button>
      </div>
      <div className="member-plan featured">
        <h3><Sparkles size={19}/>AI Pro</h3>
        <div className="member-period">{["月卡","年卡"].map((n,i)=><button key={n} aria-pressed={annual===!!i} onClick={()=>{year(!!i);select(null);}}>{n}</button>)}</div>
        <div><span className="member-price">¥{Number(plan.price)}</span> <small>/ {plan.period}</small></div>
        <p>有效期内含全部外观和报告，每日通用 100 次、阅读 20 篇、作文 10 次。</p>
        <button className="primary" disabled={!info||busy} onClick={()=>buy(pro)}>{info?.pro?"续期":"选择"}{plan.name}</button>
      </div>
    </div>
    <small>按次购买，不自动扣款。提前续期从原到期日顺延。{!connected&&"登录后可选购或领取体验。"}云端生成受模型可用性限制。</small>
    {order&&info&&<Checkout key={order.id} order={order} info={info} busy={busy} register={register} close={()=>select(null)}
      refresh={()=>run(async()=>{const latest=await refresh();return latest.orders?.some(r=>r.id===order.id)?"已核对付款":"暂未匹配到这笔订单，请稍后刷新或提交人工核对。";})}/>}
    {community.message&&<p role="status">{community.message}</p>}
    <table aria-label="会员权益对比"><thead><tr>{["权益","免费","永久","AI Pro"].map(s=><th key={s}>{s}</th>)}</tr></thead>
      <tbody>{features.map(([label,...cells])=><tr key={label}><th>{label}</th>{cells.map((s,i)=><td key={i}>{s}</td>)}</tr>)}</tbody></table>
    <div className="studio-row"><button onClick={()=>go("appearance")}>预览动态主题</button><button onClick={()=>go("report")}>查看学习报告</button><button onClick={()=>go("poster")}>预览打卡海报</button><button onClick={()=>go("coach")}>打开 AI 教练</button></div>
    {info?.trial&&!info.pro&&invoke&&<div className="member-note"><strong>AI Pro 单次体验</strong>
      <select aria-label="选择体验项目" value={category} onChange={e=>pick(Number(e.target.value))}>
        {["通用","阅读","作文"].map((s,i)=><option key={s} value={i+1}>{s} +1</option>)}</select>
      <button disabled={busy} onClick={trial}>免费领取 1 次</button><small>每个账号限一次，仅领取当天有效。</small></div>}
    {!!info?.orders?.length&&<details><summary>我的开通记录</summary>
      {info.orders.map(o=><p key={o.id}>{date(o.granted)} · {plans[o.sku]?.name} · {o.channel} · {o.cancelled?"已撤销":"已入账"}</p>)}</details>}
  </section>;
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
