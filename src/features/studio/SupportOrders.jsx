import {plans} from "./plans.js";
import {channels,date,money,receiptStates} from "./supportState.js";

export function Registration({draft,change,info,busy,submit,discard}){
  const plan=plans[draft.sku];
  function field(key){
    return {value:draft[key],onChange:event=>change({...draft,[key]:event.target.value})};
  }
  return <form className="support-form" onSubmit={event=>{
    event.preventDefault();
    submit({...draft,paid:draft.paid||info.today,cents:Math.round(Number(plan?.price||draft.amount)*100)});
  }}>
    <small>微信和支付宝由管理员核实。爱发电已自动开通的订单无需登记。</small>
    <label>申请项目<select name="sku" {...field("sku")}><option value="">自愿赞助 · 不含会员权益</option>
      {Object.entries(plans).map(([id,p])=><option key={id} value={id}>{p.name} ¥{p.price}</option>)}</select></label>
    <label>付款方式<select name="channel" {...field("channel")}>{channels.map(c=><option key={c}>{c}</option>)}</select></label>
    <label>金额（元）<input type="number" name="amount" required step="0.01" min="0.01" max="100000" {...field("amount")} readOnly={!!plan} value={plan?.price||draft.amount}/></label>
    <label>付款日期<input type="date" name="paid" required max={info.today} min={new Date(Date.parse(info.today)-90*86400000).toISOString().slice(0,10)} {...field("paid")} value={draft.paid||info.today}/></label>
    <label>{draft.channel==="爱发电"?"爱发电订单号":"交易单号"}后六位<input required inputMode="numeric" name="suffix" maxLength={6} pattern="[0-9]{6}" placeholder="仅 6 位数字" {...field("suffix")}/></label>
    <small>草稿仅保存在本机此浏览器。请勿填写密码、验证码或完整单号。</small>
    <label className="support-consent"><input type="checkbox" checked={draft.visible} onChange={e=>change({...draft,visible:e.target.checked})}/> 核实后在感谢墙展示昵称和寄语，不展示金额</label>
    {draft.visible&&<>
      <label>公开昵称<input maxLength={24} placeholder="默认匿名" {...field("alias")}/></label>
      <label>公开寄语<input maxLength={100} placeholder="想对大家说的话" {...field("message")}/></label>
    </>}
    <button className="primary support-wide" disabled={busy}>提交登记</button>
    <button type="button" disabled={busy} onClick={()=>{if(confirm("清除此浏览器中的登记草稿？"))discard();}}>清除草稿</button>
  </form>;
}

export function Orders({info,pending,resume,register,refresh,hide,draft,busy}){
  return <>
    <div className="studio-row">
      <button disabled={busy} onClick={refresh}>刷新订单</button>
      <button className="primary" onClick={register}>{draft?"继续填写登记":"已付款，补登记"}</button>
    </div>
    {pending.length>0&&<><h3>待核对</h3>
      <small>仅显示此浏览器最近选择的档位，已付款请勿重复支付。</small>
      {pending.map(p=><div className="support-record" key={p.id}>
        <strong>{plans[p.sku].name} · {p.channel}</strong>
        <small>绑定码有效至 {date(p.validUntil)}</small>
        <button disabled={busy} onClick={()=>resume(p)}>继续查看订单</button>
      </div>)}</>}
    <h3>开通记录</h3>
    {!info.orders?.length&&<small>暂无已开通订单</small>}
    {info.orders?.map(o=><div key={o.id} className="support-record">
      <strong>{plans[o.sku]?.name} · {o.cancelled?"已撤销":"已开通"}</strong>
      <small>{date(o.granted)} · {o.channel}</small>
    </div>)}
    <h3>登记记录</h3>
    {!info.mine?.length&&<small>还没有登记记录</small>}
    {info.mine?.map(r=><div className="support-record" key={r.id}>
      <strong>{money(r.cents)} · {receiptStates[r.result]}</strong><small>{r.paid}</small>
      {r.visible&&<button disabled={busy} onClick={()=>hide(r.id)}>取消公开</button>}
    </div>)}
  </>;
}
