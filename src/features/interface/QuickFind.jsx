import {useEffect,useEffectEvent,useRef,useState} from "react";
import {Search,ArrowUpRight,X} from "lucide-react";
import {useInterface,locations} from "./preferences.js";
import {keyFor,read,write} from "../learn/progress.js";
import {DETAIL_TABS} from "../vocabulary/tabs.js";

const places={home:"学习中心 今日计划",mixed:"混合复习 听写 填空",review:"记忆卡 复习",calendar:"学习日历",shelf:"智能词本 标签",library:"个人图书馆",listen:"听说训练 录音",partners:"学习搭子",garden:"成长花园",quiz:"随机测验",walkman:"随身听",reading:"阅读",coach:"AI 教练",report:"学习报告",poster:"打卡海报",errors:"易错词",support:"支持者中心",backup:"备份",orders:"我的订单与登记",appearance:"主题与字体",community:"公告与词书",feedback:"反馈"};
const settings=["外观与字号","学习设置","直接显示释义","拼写分隔","发音设置","词书管理","账号与数据","操作设置","快捷键","我的权益","紧凑列表","震动","恢复上次页面","自动下一题","单手","记忆图","离线下载","布局","背景颜色","动态壁纸","生词本","收藏","语速","动效","休息提醒"];
function Palette({allWords,open,go,review,configure,close}){
  const ref=useRef(null);
  const [q,input]=useState("");
  const [index,select]=useState(0);
  const query=q.toLowerCase().trim();
  const matches=s=>s.toLowerCase().includes(query);
  const actions=[["复习中心 · 释义与拼写",review],...Object.entries(places).filter(([k])=>k!=="coach"||import.meta.env.VITE_READER_COACH==="true").map(([k,v])=>[v,()=>go(k)])];
  const words=query?allWords.filter(w=>matches(w.term)||matches(w.meaning||"")).sort((a,b)=>Number(!a.term.toLowerCase().startsWith(query))-Number(!b.term.toLowerCase().startsWith(query))).slice(0,18):[];
  const results=[...actions.filter(([v])=>matches(v)).slice(0,query?16:5),
    ...settings.filter(matches).slice(0,query?14:4).map(s=>["设置 · "+s,()=>configure(({"离线下载":"离线","背景颜色":"背景"})[s]||s)]),
    ...words.map(w=>[w.term,()=>open(w.id),w.meaning])];
  useEffect(()=>{const el=ref.current;el.showModal();return ()=>el.close();},[]);
  function choose(i){if(results[i]){close();results[i][1]();}}
  return <dialog ref={ref} aria-label="全站搜索" onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close();}} className="ux-palette"
    onKeyDown={e=>{
      e.stopPropagation();
      if(e.nativeEvent.isComposing)return;
      if(["ArrowUp","ArrowDown"].includes(e.key)&&results.length){
        e.preventDefault();const i=(index+(e.key==="ArrowUp"?-1:1)+results.length)%results.length;
        select(i);ref.current.querySelectorAll("[data-result]")[i]?.scrollIntoView({block:"nearest"});
      }
      if(e.key==="Enter"&&e.target.tagName==="INPUT"){e.preventDefault();choose(index);}
    }}>
    <section><header><Search size={20}/><input autoFocus placeholder="查单词、找功能或设置" value={q} aria-label="全站搜索内容" onChange={e=>{input(e.target.value);select(0);}}/>
      <button aria-label="关闭全站搜索" onClick={close}><X size={18}/></button></header>
      <div>{results.map(([s,,sub],i)=><button data-result="" key={i} data-current={i===index} onClick={()=>choose(i)}><span>{s}{sub&&<small>{sub}</small>}</span><ArrowUpRight size={16}/></button>)}
      {!results.length&&<p>没有匹配的单词或功能</p>}</div>
      <small>↑ ↓ 选择 Enter 打开 Esc 关闭</small></section>
  </dialog>;
}
export default function QuickFind({learning,page,area,tab,detail,selected,book,scope,go,review,configure,allWords,sync,ready,back,restore}){
  const {owner,prefs,notify}=useInterface();
  const [active,show]=useState(false);
  const last=useRef(sync);
  const restorePage=useEffectEvent(restore);
  const previousToast=useRef(0);
  const key=keyFor(owner,"location");
  const [initial]=useState(()=>({key,enabled:prefs.resume}));
  useEffect(()=>{
    const previous=last.current;last.current=sync;
    if(previous==="syncing"&&sync==="saved"&&Date.now()-previousToast.current>90000){
      previousToast.current=Date.now();queueMicrotask(()=>notify("学习数据已同步"));
    }
  },[sync,notify]);
  useEffect(()=>{
    function start(e){
      if(e.key?.toLowerCase()==="k"&&(e.metaKey||e.ctrlKey)&&!e.altKey&&!e.isComposing&&!document.querySelector("dialog[open],.rich-note-editor.fixed,[data-imagery-editor],[aria-label='关闭大图']")){
        e.preventDefault();e.stopPropagation();show(true);
      }
    }
    function launch(){show(true);}
    window.addEventListener("keydown",start,true);
    window.addEventListener("reader-find",launch);
    return ()=>{window.removeEventListener("keydown",start,true);window.removeEventListener("reader-find",launch);};
  },[]);
  const loadPage=useEffectEvent(()=>{
    const s=initial.enabled&&!learning.stored.startHome&&read(initial.key,null);
    if(!s||s.book!==book.id||s.selected!==selected||!["studio","dashboard","words","spelling","stats"].includes(s.page))return;
    if(s.page==="studio"&&!locations.includes(s.area))return;
    return s;
  });
  useEffect(()=>{
    if(!ready)return;
    const s=loadPage();
    if(!s)return;
    const timers=[];
    const timer=setTimeout(()=>{
      restorePage({...s,tab:DETAIL_TABS.includes(s.tab)?s.tab:"auto"});
      const scroll=()=>{
        for(const [selector,n] of Object.entries({".reader-word-scroll":s.list,".reader-detail-scroll":s.detailScroll,".field-dashboard":s.settings})){
          if(n>0)document.querySelectorAll(selector).forEach(el=>{el.scrollTop=n;});
        }
        if(s.y>0)window.scrollTo(0,s.y);
      };
      timers.push(setTimeout(scroll,120),setTimeout(scroll,450));
    },0);
    return ()=>{clearTimeout(timer);timers.forEach(clearTimeout);};
  },[ready]);
  useEffect(()=>{
    if(!ready||!prefs.resume)return;
    function save(){
      const top=selector=>Math.max(0,...Array.from(document.querySelectorAll(selector),el=>el.scrollTop));
      write(key,{book:book.id,selected,activeMix:!!document.querySelector(".ux-active-review"),detail:!!detail,page,tab,scope,area,list:top(".reader-word-scroll"),detailScroll:top(".reader-detail-scroll"),settings:top(".field-dashboard"),y:window.scrollY});
    }
    const visibility=()=>{if(document.hidden)save();};
    window.addEventListener("pagehide",save);document.addEventListener("visibilitychange",visibility);
    return ()=>{window.removeEventListener("pagehide",save);document.removeEventListener("visibilitychange",visibility);};
  },[ready,prefs.resume,key,book.id,selected,detail,page,tab,scope,area]);
  useEffect(()=>{
    if(page==="words"||active)return;
    let start=null;
    function edge(e){
      const t=e.touches[0];
      start=e.touches.length===1&&t.clientX<23&&!e.target.closest("button,input,textarea,select,dialog,[contenteditable]")?t:null;
    }
    function end(e){
      if(!start||e.touches.length||document.querySelector("dialog[open],.rich-note-editor.fixed,[data-imagery-editor],.garden-focus"))return;
      const t=e.changedTouches[0];
      if(t.clientX-start.clientX>86&&Math.abs(t.clientY-start.clientY)<46)back();
      start=null;
    }
    window.addEventListener("touchstart",edge,{passive:true});window.addEventListener("touchend",end);
    return ()=>{window.removeEventListener("touchstart",edge);window.removeEventListener("touchend",end);};
  },[page,active,back]);
  return active?<Palette {...{allWords,go,review,configure}} open={learning.open} close={()=>show(false)}/>:null;
}
