import {plans} from "./plans.js";
import { Membership, GrantPanel } from "./Membership.jsx";
import { useRef,useCallback, useEffect, useState } from "react";
import SponsorButton from "../vocabulary/SponsorButton.jsx";

const money=n=>"¥"+(n/100).toFixed(2);
const states={pending:"待核实",approved:"已核实",rejected:"未通过",void:"已作废"};
const channels=["手动","微信","支付宝","爱发电"];

export function Progress({info}) {
  if(!info)return null;
  const pct=info.goal>0?Math.floor(100*info.total/info.goal):0;
  return <div className="support-progress">
    <div className="studio-row"><strong>服务器生存计划</strong><small>{info.month} · {info.count} 笔支持</small></div>
    <progress aria-label="本月服务器费用筹集进度" max={Math.max(1,info.goal)} value={Math.min(info.goal,info.total)}/>
    <div>{money(info.total)} / {money(info.goal)} · {pct}%</div>
    <small>按北京时间统计本月到账。爱发电在支持者中心同步，微信和支付宝人工核实。</small>
    <small>{info.afSynced ? "爱发电上次同步 "+new Date(info.afSynced).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"}) : "爱发电等待同步"}</small>
  </div>;
}

export function Support({go,invoke,community,info,refresh,admin=false,onOpenAdmin}) {
  const {call,busy,message,run,connected}=community;
  const [rows,list]=useState([]);
  const [show,pay]=useState(false);
  const [orders,setOrders]=useState([]);
  const [claim,requestClaim]=useState({sku:"",channel:"微信"});
  const formRef=useRef();
  function register(sku,channel){
    requestClaim({sku,channel});
    pay(true);
    requestAnimationFrame(()=>formRef.current?.scrollIntoView({block:"center"}));
  }
  const center=<Membership community={community} info={info} invoke={invoke} go={go} register={register} refresh={refresh}/>;
  const [members,setMembers]=useState([]);
  const [offset,page]=useState(0);
  const [visible,share]=useState(false);
  const [failed,fail]=useState(false);
  const [accountInput,setAccountInput]=useState("");
  const [addVisible,setAddVisible]=useState(true);
  const [addGrant,setAddGrant]=useState(false);
  const [editing,setEditing]=useState(null);

  const load=useCallback(()=>call({action:"support.list",offset}).then(data=>{
    list(data.rows||[]);
    setMembers(data.members||[]);setOrders(data.orders||[]);
  }),[call,offset]);

  useEffect(()=>{
    if(!admin)return;
    load().catch(()=>fail(true));
  },[admin,load]);

  const save=(action,fields,success,after)=>run(async()=>{
    const res=await call({action:"support."+action,...fields});
    if(after)after(res);
    await refresh();
    if(admin)await load();
    return typeof success==="function"?success(res):success;
  });

  if(!connected)return <>{center}<section><h2>为网站续杯</h2><SponsorButton/><p>登录后可登记赞助、查看月度进度和感谢墙。</p></section></>;
  const status=message && <p role="status">{message}</p>;

  if(admin)return <section>
    <div className="studio-row"><h2>赞助与会员管理</h2>
      <button disabled={busy} onClick={()=>run(async()=>{await load();fail(false);await refresh();return "已刷新";})}>刷新全部数据</button>
    </div>
    <Progress info={info}/>
    {status}
    <GrantPanel orders={orders} busy={busy} save={save}/>

    <div className="pledge">
      <h3>修改赞助进度</h3>
      {info && <small>当前模式：{info.manualProgress?"手动设定":"自动汇总"}（自动统计：{money(info.autoTotal??info.total)} · {info.autoCount??info.count} 笔）</small>}
      <form key={`prog-${info?.month}-${info?.goal}-${info?.total}-${info?.count}-${info?.manualProgress}`} onSubmit={e=>{
        e.preventDefault();
        const fd=new FormData(e.currentTarget);
        const goalVal=Math.round(Number(fd.get("goal"))*100);
        const rawTotal=String(fd.get("total")??"").trim();
        const rawCount=String(fd.get("count")??"").trim();
        save("progress",{
          goal:goalVal,
          total:rawTotal===""?"":Math.round(Number(rawTotal)*100),
          count:rawCount===""?"":Math.round(Number(rawCount)),
        },"赞助进度已更新");
      }}>
        <div className="studio-row">
          <label>月目标（元） <input name="goal" required type="number" min="1" max="1000000" step="0.01" defaultValue={info?(info.goal/100).toFixed(2):"100"}/></label>
          <label>本月已筹（元，留空自动） <input name="total" type="number" min="0" max="1000000" step="0.01" placeholder="自动统计" defaultValue={info?.manualProgress?(info.total/100).toFixed(2):""}/></label>
          <label>支持笔数（留空自动） <input name="count" type="number" min="0" max="1000000" step="1" placeholder="自动统计" defaultValue={info?.manualProgress?String(info.count):""}/></label>
        </div>
        <div className="studio-row">
          <button className="primary" disabled={busy}>保存赞助进度</button>
          {info?.manualProgress && <button type="button" disabled={busy} onClick={()=>save("progress",{goal:info.goal,reset:true},"已恢复按本月记录自动统计")}>恢复自动统计</button>}
        </div>
      </form>
    </div>

    <div className="pledge">
      <h3>指定账号订阅管理（永久支持者）</h3>
      <small>直接输入用户注册邮箱（如 xxx@qq.com）或账号 ID，无需等待赞助登记即可开通或撤销永久支持者权益。</small>
      <div className="studio-row">
        <input aria-label="目标账号邮箱或用户ID" value={accountInput} onChange={e=>setAccountInput(e.target.value)} placeholder="输入邮箱或用户 ID" style={{minWidth:"16rem",flex:"1"}}/>
        <button type="button" className="primary" disabled={busy||!accountInput.trim()} onClick={()=>save("grant",{account:accountInput.trim(),enabled:true},res=>"已为 "+(res.email||res.who)+" 开通永久支持者",()=>setAccountInput(""))}>开通永久支持者</button>
        <button type="button" disabled={busy||!accountInput.trim()} onClick={()=>{
          if(confirm("确认撤销账号「"+accountInput.trim()+"」的永久支持者权限？"))
            save("grant",{account:accountInput.trim(),enabled:false},res=>"已撤销 "+(res.email||res.who)+" 的永久支持者权限",()=>setAccountInput(""));
        }}>撤销身份</button>
      </div>
      <details open={members.length>0}>
        <summary>人工永久授权名单 · {members.length} 人</summary>
        {!members.length && <p><small>暂无已授权账号</small></p>}
        {members.map(m=><div key={m.who} className="studio-row">
          <span><strong>{m.email||m.who}</strong>{m.email && <small> ({m.who})</small>}</span>
          <small>{m.changed_at?new Date(m.changed_at).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"}):""}</small>
          <button type="button" disabled={busy} onClick={()=>{
            if(confirm("确认撤销 "+(m.email||m.who)+" 的永久支持者身份？"))
              save("grant",{account:m.who,enabled:false},"已撤销永久支持者身份");
          }}>撤销</button>
        </div>)}
      </details>
    </div>

    <div className="pledge">
      <h3>手动添加赞助人 / 赞助记录</h3>
      <form onSubmit={e=>{
        e.preventDefault();
        const form=e.currentTarget;
        const fd=new FormData(form);
        const amount=String(fd.get("amount")||"0").trim();
        const suffix=String(fd.get("suffix")||"").trim();
        if(suffix && !/^[0-9]{6}$/.test(suffix)){window.alert("交易单号尾号需为 6 位数字，或留空");return;}
        save("add",{
          alias:String(fd.get("alias")||""),
          message:String(fd.get("message")||""),
          cents:Math.round(Number(amount||0)*100),
          paid:String(fd.get("paid")||info?.today||""),
          channel:String(fd.get("channel")||"手动"),
          suffix:suffix||"000000",
          account:String(fd.get("account")||"").trim(),
          visible:addVisible,
          grantMember:addGrant&&fd.get("result")==="approved",
          result:String(fd.get("result")||"approved"),
        },"赞助人记录已添加",()=>{form.reset();setAddVisible(true);setAddGrant(false);});
      }}>
        <div className="studio-row">
          <label>赞助人昵称 <input name="alias" maxLength={24} placeholder="感谢墙显示昵称（留空为匿名）"/></label>
          <label>寄语 <input name="message" maxLength={100} placeholder="感谢墙寄语（可留空）"/></label>
          <label>关联账号（可选） <input name="account" placeholder="邮箱或用户 ID，留空仅展示"/></label>
        </div>
        <div className="studio-row">
          <label>金额（元） <input name="amount" type="number" min="0" max="100000" step="0.01" defaultValue="10"/></label>
          <label>渠道 <select name="channel" defaultValue="手动">{channels.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
          <label>日期 <input name="paid" type="date" required defaultValue={info?.today||""}/></label>
          <label>尾号（可选） <input name="suffix" inputMode="numeric" maxLength={6} placeholder="默认 000000"/></label>
          <label>状态 <select name="result" defaultValue="approved">{Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <div className="studio-row">
          <label><input type="checkbox" checked={addVisible} onChange={e=>setAddVisible(e.target.checked)}/> 在感谢墙公开显示</label>
          <label><input type="checkbox" checked={addGrant} onChange={e=>setAddGrant(e.target.checked)}/> 若填了关联账号，同时开通永久支持者（仅限已核实）</label>
        </div>
        <button className="primary" disabled={busy}>添加赞助人</button>
      </form>
    </div>

    <h3>全部赞助记录与赞助人编辑</h3>
    <p><small>支持对任意记录直接修改昵称、寄语、金额、日期、渠道、公开状态与核实状态，或彻底删除。</small></p>
    {failed && <p>登记列表读取失败，请刷新。</p>}
    {!failed&&!rows.length&&<p>本页暂无赞助记录</p>}
    {rows.slice(0,50).map(r=>{
      function review(result){
        if(confirm("确认将这笔 "+money(r.cents)+" 标为「"+states[result]+"」？"+(r.sku&&result==="approved"?"将为此账号开通"+plans[r.sku].name+"。请核实实际到账和订单归属。":"")))save("review",{id:r.id,result},"记录已更新");
      }
      const isEditing=editing?.id===r.id;
      const whoLabel=r.who==="manual"?"手动添加":(r.email?r.email+" ("+r.who+")":r.who);
      return <article className="pledge" key={r.id}>
        <strong>{r.sku?plans[r.sku]?.name+" · ":""}{states[r.result]} · {money(r.cents)} · {r.paid} {r.channel} · 尾号 {r.suffix}</strong>
        <p>账号：{whoLabel}{r.member?" · ♡ 永久支持者":""}</p>
        <p>{r.visible?"公开："+(r.alias||"匿名")+(r.message?" · "+r.message:""):"不公开"}{!r.visible&&r.alias?"（备存昵称："+r.alias+"）":""}</p>
        <div className="studio-row">
          {r.result==="pending" && <><button disabled={busy} className="primary" onClick={()=>review("approved")}>确认到账</button><button disabled={busy} onClick={()=>review("rejected")}>不通过</button></>}
          {!r.sku&&r.result==="approved" && <button disabled={busy} onClick={()=>review("void")}>作废记录</button>}
          {!r.sku&&r.who!=="manual" && <button disabled={busy} onClick={()=>{
            if(confirm((r.member?"撤销":"授予")+" "+whoLabel+" 永久支持者身份？"))
              save("grant",{account:r.who,enabled:!r.member},"永久支持者身份已更新");
          }}>{r.member?"撤销永久支持者":"授予永久支持者"}</button>}
          {!r.sku&&<><button disabled={busy} onClick={()=>setEditing(isEditing?null:{
            id:r.id,alias:r.alias||"",message:r.message||"",amount:(r.cents/100).toFixed(2),
            paid:r.paid,channel:r.channel,suffix:r.suffix,visible:!!r.visible,result:r.result,
          })}>{isEditing?"取消编辑":"编辑"}</button>
          <button disabled={busy} onClick={()=>{
            if(confirm("确认彻底删除这条赞助记录（"+(r.alias||whoLabel)+" · "+money(r.cents)+"）？删除后不可恢复。"))
              save("delete",{id:r.id},"记录已删除",()=>{if(isEditing)setEditing(null);});
          }}>删除</button></>}
        </div>
        {isEditing && <form className="pledge" onSubmit={e=>{
          e.preventDefault();
          if(editing.suffix && !/^[0-9]{6}$/.test(editing.suffix.trim())){window.alert("尾号需为 6 位数字，或留空");return;}
          save("edit",{
            id:editing.id,
            alias:editing.alias,
            message:editing.message,
            cents:Math.round(Number(editing.amount||0)*100),
            paid:editing.paid,
            channel:editing.channel,
            suffix:editing.suffix.trim()||"000000",
            visible:editing.visible,
            result:editing.result,
          },"赞助记录已保存",()=>setEditing(null));
        }}>
          <div className="studio-row">
            <label>昵称 <input maxLength={24} value={editing.alias} onChange={e=>setEditing({...editing,alias:e.target.value})}/></label>
            <label>寄语 <input maxLength={100} value={editing.message} onChange={e=>setEditing({...editing,message:e.target.value})}/></label>
          </div>
          <div className="studio-row">
            <label>金额（元） <input type="number" min="0" max="100000" step="0.01" required value={editing.amount} onChange={e=>setEditing({...editing,amount:e.target.value})}/></label>
            <label>渠道 <select value={editing.channel} onChange={e=>setEditing({...editing,channel:e.target.value})}>{channels.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
            <label>日期 <input type="date" required value={editing.paid} onChange={e=>setEditing({...editing,paid:e.target.value})}/></label>
            <label>尾号 <input inputMode="numeric" maxLength={6} value={editing.suffix} onChange={e=>setEditing({...editing,suffix:e.target.value})}/></label>
            <label>状态 <select value={editing.result} onChange={e=>setEditing({...editing,result:e.target.value})}>{Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          <label className="block"><input type="checkbox" checked={editing.visible} onChange={e=>setEditing({...editing,visible:e.target.checked})}/> 在感谢墙公开显示</label>
          <div className="studio-row">
            <button className="primary" disabled={busy}>保存修改</button>
            <button type="button" disabled={busy} onClick={()=>setEditing(null)}>取消</button>
          </div>
        </form>}
      </article>;
    })}
    <div className="studio-row"><button disabled={busy||!offset} onClick={()=>page(offset-50)}>上一页</button><button disabled={busy||Math.max(rows.length,orders.length)<=50} onClick={()=>page(offset+50)}>下一页</button></div>
  </section>;

  return <>
    {center}
    <section><h2>自愿赞助</h2>
      <Progress info={info}/>
      <p>网站由我独立维护，感谢你分担服务器、云同步和发音制作费用。赞助自愿，金额不限，原有学习功能继续免费。</p>
      <div className="studio-row">
        <SponsorButton/>
        <button onClick={()=>run(refresh)}>刷新进度</button>
        {info?.admin && onOpenAdmin && <button className="primary" onClick={onOpenAdmin}>赞助与订阅管理</button>}
      </div>
      {!info&&<p>进度暂不可用，请刷新。</p>}
    </section>
    {info&&<section><h3>赞助登记</h3>
      <p>微信和支付宝需要人工核实。爱发电已自动开通的订单无需再登记。普通赞助不自动开通会员。</p>
      <button aria-expanded={show} onClick={()=>pay(!show)}>{show?"收起登记":"我已赞助，登记一下"}</button>
      {show&&<form ref={formRef} key={claim.sku+claim.channel} className="pledge" onSubmit={e=>{
        e.preventDefault();const form=e.currentTarget;
        const {amount,paid,channel,suffix,alias,message,sku}=Object.fromEntries(new FormData(form));
        save("submit",{paid,channel,suffix,alias,message,visible,sku,cents:Math.round(Number(amount)*100)},"已提交，等待管理员核实",()=>{form.reset();share(false);pay(false);requestClaim({sku:"",channel:"微信"});});
      }}>
        <div className="studio-row">
          <label>申请项目 <select name="sku" value={claim.sku} onChange={e=>requestClaim({sku:e.target.value,channel:e.target.form.elements.channel.value})}>
            <option value="">自愿赞助</option>{Object.entries(plans).map(([id,p])=><option key={id} value={id}>{p.name} ¥{p.price}</option>)}
          </select></label>
          <label>付款方式 <select name="channel" defaultValue={claim.channel}><option>微信</option><option>支付宝</option><option>爱发电</option></select></label>
          <label>金额（元） <input name="amount" required readOnly={!!claim.sku} defaultValue={plans[claim.sku]?.price||""} type="number" step=".01" min=".01" max="100000"/></label>
          <label>付款日期 <input type="date" name="paid" required defaultValue={info.today} max={info.today} min={new Date(Date.parse(info.today)-90*86400000).toISOString().slice(0,10)}/></label>
          <label>交易单号后六位 <input name="suffix" required inputMode="numeric" pattern="[0-9]{6}" maxLength={6}/></label>
        </div>
        <small>通过爱发电赞助请选择「爱发电」，填写平台订单号后六位。仅管理员可核对登记信息。请勿填写密码、验证码或完整单号。</small>
        <label className="block"><input type="checkbox" checked={visible} onChange={e=>share(e.target.checked)}/> 核实后在感谢墙公开昵称和寄语，不展示金额</label>
        {visible&&<div className="studio-row"><input aria-label="公开昵称" name="alias" maxLength={24} placeholder="昵称（默认匿名）"/><input name="message" aria-label="公开寄语" maxLength={100} placeholder="想对大家说的话"/></div>}
        <button className="primary" disabled={busy}>提交登记</button>
      </form>}
      {message&&show&&<p role="status">{message}</p>}
      {info.mine.map(r=><div key={r.id} className="studio-row">{r.paid} · {money(r.cents)} · {states[r.result]}
        {r.visible&&<button disabled={busy} onClick={()=>save("hide",{id:r.id},"已取消公开")}>取消公开</button>}</div>)}
    </section>}
    {info&&<section><h2>赞助感谢墙</h2><small>仅展示自愿公开的最近 60 条寄语。</small>
      {!info.wall.length&&<p>还没有公开寄语。也谢谢每一位默默支持的朋友。</p>}
      <div className="studio-grid">{info.wall.map(r=><article className="pledge" key={r.id}><strong>♡ {r.alias||"匿名"}</strong><p>{r.message}</p></article>)}</div>
    </section>}
  </>;
}
