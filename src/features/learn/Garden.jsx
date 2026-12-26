import {lazy,Suspense,useState} from "react";
import {CalendarDays,BookOpenText,Leaf,UsersRound,Headphones,Library,Layers,SlidersHorizontal} from "lucide-react";
import {keyFor,read} from "./progress.js";
import {useSaved} from "./useSaved.js";
import "./garden.css";

const Practice=lazy(()=>import("./Practice.jsx"));
const Calendar=lazy(()=>import("./Calendar.jsx"));
const Shelf=lazy(()=>import("./Shelf.jsx"));
const LibraryPage=lazy(()=>import("./Library.jsx"));
const Partners=lazy(()=>import("./Partners.jsx"));
const Storage=lazy(()=>import("./Storage.jsx"));
const pages={mixed:Practice,listen:Practice,calendar:Calendar,shelf:Shelf,library:LibraryPage,partners:Partners,backup:Storage,admin:Storage};
const titles={mixed:"混合复习",calendar:"学习日历",shelf:"智能词本",library:"图书馆",listen:"听说训练",partners:"学习搭子",garden:"成长花园"};
const icons={mixed:Layers,calendar:CalendarDays,shelf:BookOpenText,library:Library,listen:Headphones,partners:UsersRound,garden:Leaf};
export function GardenNav({owner,area,go,tabs,sub,oldIcons}){
  const [prefs,save,error]=useSaved(keyFor(owner,"nav"),{simple:false,pinned:["mixed","calendar","shelf"]});
  const [editing,edit]=useState(false);
  const [expanded,show]=useState(false);
  const list={...tabs,...sub,...titles};
  const pinned=prefs.pinned.filter(k=>Object.hasOwn(list,k));
  const compact=[...new Set(["home",...pinned,...(list[area]?[area]:[])])];
  function buttons(keys){
    return keys.map(k=>{
      const Icon=icons[k]||oldIcons[k];
      return <button key={k} aria-pressed={area===k} onClick={()=>go(k)}><Icon size={16}/>{list[k]}</button>;
    });
  }
  return <>
    <nav className="studio-row" aria-label="主要功能">{buttons(prefs.simple?compact:Object.keys(tabs))}
      <button aria-expanded={editing} onClick={()=>edit(!editing)}><SlidersHorizontal size={15}/>{prefs.simple?"全部工具":"定制导航"}</button>
    </nav>
    {!prefs.simple&&<nav className={"studio-row studio-subnav"+(expanded?" garden-expanded":"")} aria-label="更多工具">{buttons([...new Set([...pinned,...Object.keys(titles),...Object.keys(sub)])].filter(k=>!tabs[k]))}</nav>}
    {!prefs.simple&&<button className="garden-more" aria-expanded={expanded} onClick={()=>show(!expanded)}>{expanded?"收起工具 ↑":"展开全部工具 ↓"}</button>}
    {editing&&<section><h3>我的导航</h3>
      <label><input type="checkbox" checked={prefs.simple} onChange={()=>save({...prefs,simple:!prefs.simple})}/> 极简模式 · 只展示今日和常用工具</label>
      <p>按选择顺序固定最多五项，在本机生效。</p>
      <div className="studio-row">{Object.entries(list).filter(([k])=>k!=="home").map(([k,v])=><label key={k}>
        <input type="checkbox" checked={pinned.includes(k)} disabled={pinned.length>=5&&!pinned.includes(k)}
          onChange={()=>save({...prefs,pinned:pinned.includes(k)?pinned.filter(x=>x!==k):[...pinned,k]})}/> {v}</label>)}</div>
      {prefs.simple&&<div className="studio-row">{buttons(Object.keys(list).filter(k=>!compact.includes(k)))}</div>}
      <button onClick={()=>edit(false)}>完成</button>{error}</section>}
  </>;
}
export function GardenHome({learning,stats,go,fresh,today,due,viewedCount,full=false}){
  const {owner,book,stored,setStored}=learning;
  const [prefs,save,error]=useSaved(keyFor(owner,"plan",book.id),{date:"",guide:true});
  const [pending]=useState(()=>read(keyFor(owner,"mix",book.id),{}).run);
  const days=prefs.date>=today?1+Math.round((Date.parse(prefs.date)-Date.parse(today))/86400000):0;
  const goal=days?Math.ceil(fresh.length/days):0;
  const streak=stats?.activity.current||0;
  const stages=[0,5,20,50,100,300,1000];
  const level=stages.filter(n=>n<=viewedCount).length;
  const badges=[["初次相遇",viewedCount>=1],["百词手记",viewedCount>=100],["坚持一周",streak>=7],["整本读完",viewedCount>0&&!fresh.length],["记忆扎根",book.words.some(w=>stored.cards[w.id]?.scheduled_days>=21)]];
  return <section className="garden-growth">
    <svg width="88" height="108" viewBox="0 0 88 108" aria-hidden="true">
      <circle cx="44" cy="51" r="43" fill="currentColor" opacity=".07"/>
      <path d={"M44 88 Q40 65 45 "+(85-level*10)} fill="none" stroke="currentColor" strokeWidth="2"/>
      {stages.slice(0,level).map((n,i)=><path key={n} transform={"translate(43 "+(85-i*10)+") scale("+(i%2?1:-1)+" 1)"} fill="currentColor" opacity={.54+i*.06} d="M0 0 Q2 -17 30 -19 Q27 -1 0 0Z"/>)}
      <path d="M24 82h40l-5 17H29z" fill="var(--amber,currentColor)"/>
    </svg>
    <small>{book.title} · 第 {level} 阶段</small>
    <h3>成长花园 · 已读 {viewedCount} 词</h3>
    <p>{stages[level]?"再读 "+(stages[level]-viewedCount)+" 个新词长出下一片叶子":"枝繁叶茂"} · 连续学习 {streak} 天</p>
    <div className="studio-row">
      {pending?.index<pending?.items?.length&&<button className="primary" onClick={()=>go("mixed")}>接着练第 {pending.index+1} 题</button>}
      {due.length>0&&<button onClick={()=>go("review")}>先复习到期词</button>}
      <button onClick={()=>go("calendar")}>回顾学习日历</button>
      {!full&&<button onClick={()=>go("garden")}>计划与成就</button>}
    </div>
    {prefs.guide&&<div className="studio-row"><small>从哪里开始？先点「继续学习」浏览单词，再到「混合复习」选今日浏览，最后在日历回看。</small>
      <button onClick={()=>save({...prefs,guide:false})}>知道了</button></div>}
    {(full||prefs.date)&&<><div className="studio-row"><label>本书完成日期 <input type="date" min={today} value={prefs.date} onChange={e=>save({...prefs,date:e.target.value})}/></label>
      {days>0&&goal>0&&<><span>还剩 {days} 天，每天建议 {goal} 个新词</span>
      {goal<=500?<button onClick={()=>setStored(s=>({...s,dailyNew:goal}))}>设为全站新学目标</button>:<small>建议延后日期</small>}</>}
      {prefs.date&&<button onClick={()=>save({...prefs,date:""})}>取消日期</button>}</div></>}
    {full&&<><h3>成就 · {badges.filter(([,v])=>v).length} / {badges.length}</h3>
      <div className="studio-row">{badges.map(([title,v])=><strong key={title} className={v?"garden-earned":""}>{v?"✓ ":"○ "}{title}</strong>)}</div>
      <small>按本书浏览进度、21 天及以上间隔的记忆卡与当前连续天数计算。日期计划仅保存在本机。</small></>}
    {error}
  </section>;
}
export function GardenPage(props){
  const Page=pages[props.area];
  return Page?<Suspense fallback={<p>正在打开…</p>}><Page key={props.area} {...props} listen={props.area==="listen"}/></Suspense>:null;
}
