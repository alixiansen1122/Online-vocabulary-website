import { useEffect, useState } from "react";
import SponsorButton from "../vocabulary/SponsorButton.jsx";

const money=n=>"¥"+(n/100).toFixed(2);
const states={pending:"待核实",approved:"已核实",rejected:"未通过",void:"已作废"};
export function Progress({info}) {
  if(!info)return null;
  return <div className="support-progress">
    <div className="studio-row"><strong>服务器生存计划</strong><small>{info.month} · {info.count} 笔支持</small></div>
    <progress aria-label="本月服务器费用筹集进度" max={info.goal} value={Math.min(info.goal,info.total)}/>
    <div>{money(info.total)} / {money(info.goal)} · {Math.floor(100*info.total/info.goal)}%</div>
    <small>按北京时间统计本月赞助。爱发电进入赞助页或刷新时同步，微信和支付宝人工核实。</small>
    <small>{info.afSynced ? "爱发电上次同步 "+new Date(info.afSynced).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"}) : "爱发电等待同步"}</small>
  </div>;
}

export function Support({community,info,refresh,admin=false}) {
  const {call,busy,message,run,connected}=community;
  const [rows,list]=useState([]);
  const [offset,page]=useState(0);
  const [visible,share]=useState(false);
  const [failed,fail]=useState(false);
  const [show,pay]=useState(false);
  const load=()=>call({action:"support.list",offset}).then(data=>list(data.rows));
  useEffect(()=>{if(admin)load().catch(()=>fail(true));},[admin,offset,call]);
  const save=(action,fields,success,form)=>run(async()=>{
    await call({action:"support."+action,...fields});
    if(form){form.reset();share(false);}
    await refresh();
    if(admin)await load();
    return success;
  });
  if(!connected)return <section><h2>为网站续杯</h2><SponsorButton/><p>登录后可登记赞助、查看月度进度和感谢墙。</p></section>;
  const status=message && <p role="status">{message}</p>;
  if(admin)return <section><h2>赞助与永久支持者</h2>
    <Progress info={info}/>
    <form className="studio-row" onSubmit={e=>{
      e.preventDefault();save("goal",{cents:Math.round(Number(e.currentTarget.elements.goal.value)*100)},"月目标已更新");
    }}><label>月目标（元） <input name="goal" required type="number" min="1" max="1000000" step="0.01" placeholder="100"/></label><button disabled={busy}>保存目标</button></form>
    <p>请在收款平台逐笔核对日期、金额和单号尾数，同时审核公开内容。核实后可单独授权。作废记录不会自动撤销身份。</p>
    <button disabled={busy} onClick={()=>run(async()=>{await load();fail(false);await refresh();})}>刷新登记</button>
    {status}{failed && <p>登记列表读取失败，请刷新。</p>}
    {!failed&&!rows.length&&<p>本页暂无登记</p>}
    {rows.slice(0,50).map(r=>{
      function review(result){
        if(confirm("确认将这笔 "+money(r.cents)+" 标为「"+states[result]+"」？"))save("review",{id:r.id,result},"记录已更新");
      }
      return <article className="pledge" key={r.id}>
        <strong>{states[r.result]} · {money(r.cents)} · {r.paid} {r.channel} · 尾号 {r.suffix}</strong>
        <p>账号 {r.who} {r.member?" · 永久支持者":""}</p>
        <p>{r.visible?(r.alias||"匿名")+" · "+r.message:"不公开"}</p>
        <div className="studio-row">
          {r.result==="pending" && <><button disabled={busy} className="primary" onClick={()=>review("approved")}>确认到账</button><button disabled={busy} onClick={()=>review("rejected")}>不通过</button></>}
          {r.result==="approved" && <button disabled={busy} onClick={()=>review("void")}>作废记录</button>}
          {(r.member||r.result==="approved") && <button disabled={busy} onClick={()=>{
            if(confirm((r.member?"撤销":"授予")+"此账号永久支持者身份？"))save("member",{id:r.id,enabled:!r.member},"身份已更新");
          }}>{r.member?"撤销身份":"授予永久支持者"}</button>}
        </div>
      </article>;
    })}
    <div className="studio-row"><button disabled={busy||!offset} onClick={()=>page(offset-50)}>上一页</button><button disabled={busy||rows.length<=50} onClick={()=>page(offset+50)}>下一页</button></div>
  </section>;
  return <>
    <section><h2>{info?.member?"♡ 永久支持者":"为网站续杯"}</h2>
      <Progress info={info}/>
      <p>永久支持者可使用七套主题、本机字体与背景、金色年轮海报、近 30 天和年度分析，以及抢先体验功能。人工授权，无需续订。</p>
      <p>网站由我独立维护，感谢你分担服务器、云同步和发音制作费用。赞助自愿，金额不限，原有学习功能继续免费。</p>
      <div className="studio-row"><SponsorButton/><button onClick={()=>run(refresh)}>刷新进度</button></div>
      {!info&&<p>进度暂不可用，请刷新。</p>}
    </section>
    {info&&<section><h3>赞助登记</h3>
      <p>付款后请登记，管理员人工核实后可授予永久支持者徽章和专属海报。提交登记不会扣款。</p>
      <button aria-expanded={show} onClick={()=>pay(!show)}>{show?"收起登记":"我已赞助，登记一下"}</button>
      {show&&<form className="pledge" onSubmit={e=>{
        e.preventDefault();const form=e.currentTarget;
        const {amount,paid,channel,suffix,alias,message}=Object.fromEntries(new FormData(form));
        save("submit",{paid,channel,suffix,alias,message,visible,cents:Math.round(Number(amount)*100)},"已提交，等待管理员核实",form);
      }}>
        <div className="studio-row">
          <label>付款方式 <select name="channel"><option>微信</option><option>支付宝</option><option>爱发电</option></select></label>
          <label>金额（元） <input name="amount" required type="number" step=".01" min=".01" max="100000"/></label>
          <label>付款日期 <input type="date" name="paid" required defaultValue={info.today} max={info.today} min={new Date(Date.parse(info.today)-90*86400000).toISOString().slice(0,10)}/></label>
          <label>交易单号后六位 <input name="suffix" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6}/></label>
        </div>
        <small>通过爱发电赞助请选择「爱发电」，填写平台订单号后六位。仅管理员可核对登记信息。请勿填写密码、验证码或完整单号。</small>
        <label className="block"><input type="checkbox" checked={visible} onChange={e=>share(e.target.checked)}/> 核实后在感谢墙公开昵称和寄语，不展示金额</label>
        {visible&&<div className="studio-row"><input aria-label="公开昵称" name="alias" maxLength={24} placeholder="昵称（默认匿名）"/><input name="message" aria-label="公开寄语" maxLength={100} placeholder="想对大家说的话"/></div>}
        <button className="primary" disabled={busy}>提交登记</button>
      </form>}
      {info.mine.map(r=><div key={r.id} className="studio-row">{r.paid} · {money(r.cents)} · {states[r.result]}
        {r.visible&&<button disabled={busy} onClick={()=>save("hide",{id:r.id},"已取消公开")}>取消公开</button>}</div>)}
    </section>}
    {status}
    {info&&<section><h2>赞助感谢墙</h2><small>仅展示自愿公开的最近 60 条寄语。</small>
      {!info.wall.length&&<p>还没有公开寄语。也谢谢每一位默默支持的朋友。</p>}
      <div className="studio-grid">{info.wall.map(r=><article className="pledge" key={r.id}><strong>♡ {r.alias||"匿名"}</strong><p>{r.message}</p></article>)}</div>
    </section>}
  </>;
}
