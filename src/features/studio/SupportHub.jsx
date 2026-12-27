import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ChevronRight,CheckCircle2,Heart,Leaf,Sparkles} from "lucide-react";
import {plans} from "./plans.js";
import {date,emptyDraft,outstanding,persistSupport,readSupport,rememberOrder} from "./supportState.js";
import {Progress} from "./SupportProgress.jsx";
import Benefits from "./Benefits.jsx";
import Payment from "./Payment.jsx";
import {Orders,Registration} from "./SupportOrders.jsx";
import "./membership.css";

const tiers={free:"免费学习",legacy:"永久支持者 · 原有权益",lifetime:"永久支持者",pro:"AI Pro"};
const titles={home:"支持本站",gift:"自愿赞助",benefits:"权益预览",orders:"我的订单",wall:"赞助感谢墙",register:"付款登记",sent:"已提交登记",plan:"选择档位",checkout:"核对付款"};

export default function SupportHub({go,initial="home",user,community,info,refresh,close,onOpenAdmin}){
  const {connected,call,busy,run,message}=community;
  const owner=connected&&user?.userId;
  const [cache,setCache]=useState(()=>owner?readSupport(owner):{pending:[],draft:null});
  const [storageError,setStorageError]=useState(false);
  const [page,setPage]=useState(initial);
  const [sku,select]=useState("lifetime");
  const [channel,choose]=useState("爱发电");
  const [order,setOrder]=useState(null);
  const [showMessage,setShowMessage]=useState(false);
  const [clock,tick]=useState(Date.now);
  const [stale,setStale]=useState(false);
  const head=useRef(null);
  const result=useRef(null);
  const needScroll=useRef(false);
  const plan=plans[sku];
  const orders=info?.orders||[];
  const pending=outstanding(cache.pending,orders,clock);
  const matched=order&&orders.find(o=>o.id===order.id);
  const expired=order&&Date.parse(order.validUntil)<=clock;
  const waiting=info?.mine?.filter(r=>r.result==="pending").length||0;
  const draft=cache.draft;
  function store(patch){
    const next={...cache,...patch};
    setCache(next);
    if(owner)setStorageError(!persistSupport(owner,next));
  }
  function visit(next){
    setShowMessage(false);
    needScroll.current=true;
    setPage(next);
  }
  function act(fn){
    setShowMessage(true);
    return run(fn);
  }
  useEffect(()=>{
    if(!cache.pending.length&&!order)return;
    const timer=setInterval(()=>tick(Date.now()),15000);
    return ()=>clearInterval(timer);
  },[cache.pending.length,order]);
  useEffect(()=>{
    if(!needScroll.current)return;
    needScroll.current=false;
    const el=head.current;
    el?.focus({preventScroll:true});
    const modal=el?.closest("dialog");
    if(modal)modal.scrollTop=0;
    else el?.scrollIntoView({block:"start"});
  },[page]);
  useEffect(()=>{
    if(showMessage&&message&&!busy)result.current?.scrollIntoView({block:"nearest"});
  },[showMessage,message,busy]);
  function check(){
    act(async()=>{
      const latest=await refresh();
      setStale(false);
      if(page!=="checkout")return "已刷新订单和赞助进度";
      return latest.orders?.some(o=>o.id===order?.id)?"已更新订单":"暂未匹配，请稍后刷新或申请人工核对。请勿重复付款。";
    });
  }
  function buy(id,method="爱发电",previous){
    act(async()=>{
      const data=await call({action:"support.checkout",sku:id});
      if(!data.id||!data.code||data.sku!==id||data.cents!==Math.round(Number(plans[id].price)*100)||!(Date.parse(data.validUntil)>Date.now()))
        throw Error("订单信息已变化，请刷新后重试。");
      if(previous&&previous.id!==data.id)throw Error("该订单已变化，请刷新订单或申请人工核对。");
      store({pending:rememberOrder(pending,data,method)});
      select(id);choose(method);setOrder(data);visit("checkout");
      return "";
    });
  }
  function chooseMethod(next){
    choose(next);
    if(page==="checkout")store({pending:rememberOrder(pending,order,next)});
  }
  function register(fromPayment=false){
    const fields=draft||emptyDraft;
    store({draft:fromPayment?{...fields,channel,sku:page==="checkout"?sku:""}:fields});
    visit("register");
  }
  function submit(data){
    act(async()=>{
      const {sku,channel,paid,suffix,visible,cents,alias,message}=data;
      const response=await call({action:"support.submit",sku,channel,paid,suffix,visible,cents,alias:visible?alias:"",message:visible?message:""});
      if(!response.saved)throw Error("未收到登记确认，请先刷新订单。");
      store({draft:null,pending:pending.filter(p=>p.sku!==sku)});
      visit("sent");
      try{await refresh();setStale(false);}catch{setStale(true);}
      return "";
    });
  }
  function trial(category){
    act(async()=>{
      await call({action:"support.trial",category});
      await refresh(false);
      return "已增加 1 次今日额度，可在 AI 教练里使用。";
    });
  }
  function hide(id){
    act(async()=>{
      await call({action:"support.hide",id});
      await refresh(false);
      return "已取消公开";
    });
  }
  const login=<div className="member-note">
    <span>登录后可开通权益、查询订单或登记赞助。</span>
    {user?.showLogin&&<button className="primary" onClick={()=>{close?.();user.showLogin();}}>{user.loginLabel || "邮箱登录"}</button>}
  </div>;
  const account=!connected?login:!info?<div role="status">{info===null?<><p>暂时无法读取账号权益。</p><button onClick={check}>重新加载</button></>:"正在读取账号权益…"}</div>:null;
  const nav=<div className="support-links">
    <button onClick={()=>visit("orders")}>我的订单{pending.length+waiting>0?" ("+(pending.length+waiting)+")":""}</button>
    <button onClick={()=>visit("wall")}>感谢墙</button>
    <button onClick={()=>visit("benefits")}>权益预览</button>
  </div>;
  const badge=<strong className="support-badge"><Leaf size={15}/>{connected?tiers[info?.tier]||"学习账号":"访客"}</strong>;
  return <section className="membership support-hub">
    <div ref={head} className="support-head" tabIndex={-1}>
      {page!=="home"&&<button aria-label="返回支持首页" onClick={()=>visit("home")}><ArrowLeft size={19}/></button>}
      <h2>{page==="home"&&!close?"支持者中心":titles[page]}</h2>
      {page==="home"&&badge}
    </div>
    {page==="home"&&<>
      <p>网站由我独立维护，感谢你分担服务器、云同步和发音制作费用。</p>
      <Progress info={info} compact/>
      {(pending.length>0||waiting>0||draft)&&<button className="support-wide" onClick={()=>visit("orders")}>{draft?"有未提交的登记草稿":"查看待核对记录"} ›</button>}
      <button className="primary support-wide" onClick={()=>{choose("爱发电");visit("gift");}}><Heart size={17}/>自愿赞助 · 金额随心</button>
      <small className="support-caption">不含会员权益，基础学习功能继续免费</small>
      <button className="support-option" onClick={()=>{select("lifetime");visit("plan");}}>
        <span><strong><Leaf size={18}/>永久支持者</strong><small>动态壁纸、风景主题、年度报告、更多 AI 次数</small></span>
        <b>{info?.lifetime?"已拥有":"¥19.9 一次"}<ChevronRight size={16}/></b>
      </button>
      <button className="support-option" onClick={()=>{select("monthly");visit("plan");}}>
        <span><strong><Sparkles size={18}/>AI Pro</strong><small>通用 AI 每天 100 次，含外观和报告</small></span>
        <b>{info?.pro?"续期":"¥6.9 / 月"}<ChevronRight size={16}/></b>
      </button>
      {nav}
      {info?.until&&<small>AI Pro {info.pro?"有效至":"已于"} {date(info.until)} {info.pro?"":"到期"} · 到期恢复{info.lifetime?"永久支持者":"免费"}权益</small>}
      {info?.legacy&&<small>已保留原永久权益，每天通用 50 次、阅读 10 篇、作文 5 次。</small>}
      {connected&&account}
      {info?.admin&&onOpenAdmin&&<button onClick={onOpenAdmin}>赞助与订阅管理</button>}
      {close&&<button className="support-quiet" onClick={close}>继续学习</button>}
    </>}

    {page==="plan"&&<>
      {sku!=="lifetime"&&<div className="support-switch">
        {["monthly","annual"].map(k=><button key={k} aria-pressed={sku===k} onClick={()=>select(k)}>{k==="monthly"?"月卡":"年卡"} ¥{Number(plans[k].price)}</button>)}
      </div>}
      <h3>{plan.name} · ¥{plan.price}</h3>
      <p>{sku==="lifetime"?"一次开通，长期有效。包含 4 款全屏动态壁纸、7 套主题、自定义字体与背景、年度报告及金色年轮海报。":"有效期 "+plan.period+"，含全部外观和报告。提前续期从原到期日顺延，不自动扣款。到期恢复原有权益。"}</p>
      <div className="support-quota">{(sku==="lifetime"&&info?.legacy?"50 / 10 / 5":plan.quota).split(" / ").map((n,i)=><div key={i}><strong>{n}</strong><small>{["通用 / 天","阅读 / 天","批改 / 天"][i]}</small></div>)}</div>
      {info?.pro&&sku==="lifetime"&&<p>AI Pro 有效期内仍使用更高额度，之后恢复永久权益。</p>}
      {account||(sku==="lifetime"&&info.lifetime?<p>已拥有永久权益，无需重复购买。</p>:
        <button className="primary support-wide" disabled={busy} onClick={()=>buy(sku)}>{info.pro&&sku!=="lifetime"?"续期":"选择"}{plan.name}</button>)}
      <button className="support-wide" onClick={()=>visit("benefits")}>查看全部权益与预览</button>
    </>}
    {page==="benefits"&&<>
      <Benefits {...{go,info,invoke:user?.agent,trial,busy}}/>
      <button className="primary support-wide" onClick={()=>visit("home")}>返回选择支持方式</button>
    </>}
    {(page==="checkout"||page==="gift")&&<>
      {page==="checkout"&&<h3>{plan.name} · ¥{plan.price}</h3>}
      {page==="checkout"&&matched?<div className="support-thanks" role="status">
        {!matched.cancelled&&<CheckCircle2 size={36}/>}<strong>{matched.cancelled?"订单已撤销":"感谢支持，权益已开通"}</strong>
        {badge}
      </div>:<Payment order={page==="checkout"?order:null} plan={page==="checkout"?plan:null} expired={page==="checkout"&&expired}
        {...{channel,choose:chooseMethod,busy,check}} register={()=>connected&&info?register(true):visit("orders")}/>}
      <button className="support-quiet" onClick={()=>visit("orders")}>查看我的订单</button>
    </>}
    {page==="orders"&&(account||<Orders {...{info,pending,draft,busy,hide,refresh:check,register:()=>register(),resume:p=>buy(p.sku,p.channel,p)}}/>)}
    {page==="register"&&(account||<Registration {...{draft,busy,info,submit,change:next=>store({draft:next}),discard:()=>{store({draft:null});visit("orders");}}}/>)}
    {page==="sent"&&<div role="status" className="support-thanks">
      <CheckCircle2 size={40}/><strong>感谢支持，登记已收到</strong>
      <p>等待管理员核实。请勿重复付款或提交。</p>
      {stale&&<small>订单列表暂未刷新，请稍后重试。</small>}
      <button className="primary" onClick={()=>visit("orders")}>查看登记记录</button>
    </div>}
    {page==="wall"&&(account||<>
      <Progress info={info}/>
      <div className="studio-row"><button onClick={check} disabled={busy}>刷新进度</button><button onClick={()=>register()}>登记并留言</button></div>
      <small>仅展示自愿公开的最近 60 条寄语，不显示金额。可在我的订单里取消公开。</small>
      {!info.wall?.length&&<p>还没有公开寄语。也谢谢每一位默默支持的朋友。</p>}
      <div className="support-wall">{info.wall?.map(r=><article key={r.id}><strong>♡ {r.alias||"匿名"}</strong>{r.message&&<p>{r.message}</p>}</article>)}</div>
    </>)}
    {storageError&&<small role="alert">无法保存到此浏览器，关闭后本次填写的内容可能丢失。</small>}
    {showMessage&&<div ref={result} role="status">{busy?"处理中…":message}</div>}
  </section>;
}
