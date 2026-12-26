import {useState,useEffect,useRef,useMemo} from "react";
import {summarizeDays} from "../../studyStats.js";
import {hours,duration} from "./studyTime.js";
import QR from "qrcode-generator";

const site="https://conscious-caribou-d3dzpr55e45210-1301361865.tcloudbaseapp.com/";
const percent=(a,b)=>b?Math.round(100*a/b)+"%":"—";
const themes=[
  ["林间晨读","#f7f3e5","#204d40","#c35c28"],
  ["蓝调夜读","#13293b","#e2efe8","#ffc583"],
  ["金色年轮","#302519","#f5dcaa","#f8bd62"]
];

function paint(canvas,theme,day,date,streak,elapsed,reviewedToday=0,dueRemaining=0,pro=false,preview=false) {
  const ctx=canvas.getContext("2d");
  const [,paper,ink,accent]=themes[theme];
  function label(value,x,y,size,color=ink,font="sans-serif"){
    ctx.fillStyle=color;ctx.font="bold "+size+"px "+font;ctx.fillText(String(value),x,y);
  }
  ctx.fillStyle=paper;ctx.fillRect(0,0,960,1280);
  ctx.fillStyle=ink;ctx.fillRect(64,60,832,4);
  label("学习手记   /   "+date.replaceAll("-","."),64,137,36);
  label(theme===2?(preview?"样式预览":pro?"♡  AI Pro":"♡  永久支持者"):"DAILY   NOTES",635,137,29,accent);
  ctx.save();ctx.translate(697,365);ctx.rotate(.46);ctx.strokeStyle=accent;ctx.lineWidth=6;
  ctx.beginPath();ctx.moveTo(0,150);ctx.lineTo(0,-110);ctx.stroke();
  for(let i=0;i<5;i++){
    ctx.save();ctx.translate(0,100-i*54);ctx.scale(i%2?-1:1,1);
    ctx.fillStyle=i%2?accent:ink;ctx.beginPath();ctx.moveTo(0,0);
    ctx.bezierCurveTo(70,0,100,-50,110,-94);ctx.bezierCurveTo(25,-90,0,-58,0,0);ctx.fill();ctx.restore();
  }
  ctx.restore();
  label(day?.wordViews||0,55,416,184,ink,"Georgia");
  label("今日浏览单词",68,502,40);
  if (reviewedToday > 0 && dueRemaining === 0) {
    label("✓ 今日艾宾浩斯已清零 · 复习 "+reviewedToday+" 词",68,566,28,accent);
  } else if (reviewedToday > 0) {
    label("今日曲线复习 "+reviewedToday+" 词",68,566,28,accent);
  }
  [["连续学习",streak+" 天"],["曲线复习",reviewedToday+" 词"],["学习时长",duration(elapsed)]].forEach(([k,v],i)=>{
    label(k,68+i*290,656,32);label(v,68+i*290,740,v.length>7?40:54,accent);
  });
  ctx.fillStyle=ink;ctx.fillRect(64,822,832,3);
  label("每一天，都多认识几个词。",64,957,38);
  label("雅思词汇真经",64,1100,42);
  label("扫码一起学习  →",64,1160,30,accent);
  const qr=QR(0,"M");qr.addData(site);qr.make();
  const n=qr.getModuleCount(),s=Math.floor(302/(n+8));
  ctx.fillStyle="white";ctx.fillRect(594,900,302,302);ctx.fillStyle="black";
  const pad=Math.floor((302-s*n)/2);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(qr.isDark(i,j))ctx.fillRect(594+pad+j*s,900+pad+i*s,s,s);
}

export function Poster({stats,today,member,pro,elapsed,reviewedToday=0,dueRemaining=0}){
  const ref=useRef(null);
  const [theme,set] =useState(0),[status,say]=useState("");
  const day=stats?.days.find(d=>d.date===today);
  const active=theme,preview=theme===2&&!member;
  useEffect(()=>{if(ref.current)paint(ref.current,active,day,today,stats.activity.current,elapsed,reviewedToday,dueRemaining,pro,preview);},[preview,pro,elapsed,active,day,today,stats,reviewedToday,dueRemaining]);
  async function share(download){
    try{
      const blob=await new Promise(resolve=>ref.current.toBlob(resolve,"image/png"));
      if(!blob)throw Error();
      const file=new File([blob],"学习手记-"+today+".png",{type:"image/png"});
      if(!download&&navigator.canShare?.({files:[file]})){
        await navigator.share({files:[file],title:"我的学习手记",text:site});return;
      }
      const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=file.name;a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      say(download?"海报已生成":"当前浏览器不支持直接分享图片，已下载海报");
    }catch(e){if(e.name!=="AbortError")say("无法分享，请尝试其他浏览器");}
  }
  return <section><h2>今日打卡</h2>
    {!stats?<p>{stats===null?"统计读取失败，请重试":"正在读取学习记录…"}</p>:<div className="studio-grid">
      <canvas ref={ref} aria-label="学习打卡海报预览" width="960" height="1280" style={{width:"100%",maxWidth:360,borderRadius:16}}/>
      <div><h3>选择模板</h3><div className="studio-row">{themes.map(([name],i)=>
        <button key={name} aria-pressed={i===active} onClick={()=>set(i)}>{name}{i===2?member?" · 支持者":" · 预览":""}</button>)}</div>
        <p>本机今日学习 {duration(elapsed)}，曲线复习 {reviewedToday} 词，拼写 {day?.spellingAttempts||0} 次。只展示今天的学习数字与网站二维码，不包含账号、笔记或具体单词。</p>
        <div className="studio-row">{preview&&<small>预览中，选择免费模板即可下载分享。</small>}<button disabled={preview} className="primary" onClick={()=>share(true)}>下载海报</button>
        <button disabled={preview} onClick={()=>share(false)}>分享海报</button></div>
        <button onClick={async()=>{try{await navigator.clipboard.writeText(site);say("网站链接已复制");}catch{say(site);}}}>复制网站链接</button>
        <p role="status">{status}</p>
      </div>
    </div>}
  </section>;
}

function EarlyHours({owner,distribution}){
  const key="reader:lab:hours:"+owner;
  const [enabled,toggle]=useState(()=>{try{return localStorage.getItem(key)==="1";}catch{return false;}});
  const max=Math.max(...distribution);
  return <section className="hours-lab"><h3>抢先体验 · 学习时段分布</h3>
    <label><input type="checkbox" role="switch" checked={enabled} onChange={e=>{
      toggle(e.target.checked);
      try{localStorage.setItem(key,e.target.checked?"1":"0");}catch{/* ignore */}
    }}/> 显示本机的学习时段</label>
    {enabled&&<>{max?<p>最常学习的时段是 {distribution.indexOf(max)}:00–{distribution.indexOf(max)+1}:00，共 {duration(max)}。</p>:<p>开始学习后，这里会显示各时段的学习时长。</p>}
      <div className="hours-chart">{distribution.map((n,i)=><div key={i} title={i+" 点 · "+duration(n)} aria-label={i+" 点 "+duration(n)}>
        <i style={{height:(max?Math.round(n/max*72):0)+2+"px"}}/><small>{i%3===0?i:""}</small></div>)}</div></>}
  </section>;
}

export function Report({owner,member,support,today,stats,local,book,stored,open,errors}){
  const [range,set]=useState(7);
  const [prev,save]=useState();
  const year=Number(today.slice(0,4));
  useEffect(()=>{let live=true;
    if(range!==365 && Date.parse(today)-range*2*86400000<Date.UTC(year,0,1)){
      local.stats(year-1).then(v=>{if(live)save(v);}).catch(()=>{if(live)save(null);});
    }
    return ()=>{live=false;};
  },[local,year,range,today]);
  const byDate=useMemo(()=>{
    const totals=Array(24).fill(0);
    const first=range===365?Date.UTC(year,0,1):Date.parse(today)-(range-1)*86400000;
    for(let t=first;t<=Date.parse(today);t+=86400000){
      hours(owner,new Date(t).toISOString().slice(0,10)).forEach((n,i)=>totals[i]+=n);
    }
    return totals;
  },[range,owner,today,year]);
  if(!stats)return <section>{stats===null?"无法读取统计":"读取中…"}</section>;
  const since=range===365?year+"-01-01":new Date(Date.parse(today)-(range-1)*86400000).toISOString().slice(0,10);
  const length=Math.round((Date.parse(today)-Date.parse(since))/86400000)+1;
  const days=new Map([...(prev?.days||[]),...stats.days].map(d=>[d.date,d]));
  const series=Array.from({length:length*2},(_,i)=>{
    const date=new Date(Date.parse(today)-(length*2-1-i)*86400000).toISOString().slice(0,10);
    return days.get(date)||{date,wordViews:0,spellingAttempts:0,correct:0};
  });
  const current=series.slice(length),sum=rows=>summarizeDays(rows.filter(x=>x.wordViews||x.spellingAttempts));
  const distribution=byDate;
  const elapsed=distribution.reduce((a,b)=>a+b,0);
  const s=sum(current),prior=sum(series.slice(0,length));
  const bars=range===365?Array.from({length:Number(today.slice(5,7))},(_,i)=>({...sum(current.filter(d=>Number(d.date.slice(5,7))===i+1)),date:i+1+"月"})):current;
  const max=Math.max(1,...bars.map(d=>d.wordViews));
  const best=current.reduce((a,b)=>a.wordViews>=b.wordViews?a:b);
  const weak=errors.mistakes.filter(x=>book.words.some(w=>w.id===x.word.id)).slice(0,6);
  const change=s.wordViews-prior.wordViews;
  const complete=series[0].date.startsWith(String(year))||prev?.days;
  return <>
    <section><h2>学习报告</h2><div className="studio-row">{[7,30,365].map(n=><button key={n} disabled={!member&&n!==7} aria-pressed={n===range} onClick={()=>set(n)}>{n===365?"本年度":"近 "+n+" 天"}</button>)}</div>
    {!member&&<><p>永久支持者和 AI Pro 可以查看月度和年度报告。 <button onClick={support}>了解权益</button></p>
    <details className="report-demo"><summary>预览高级报告 · 示例数据</summary>
      <div className="journal-metrics">{[["活跃天数","23 / 30"],["浏览词次","1,086"],["首答正确率","81%"],["进步","＋7%"]].map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
      <p>示例 · 本月 19 点至 21 点学习最集中，周三浏览了 97 个词。</p>
    </details></>}
    <small>{since} 至 {today} · 全部词书 · 北京时间</small>
    {range!==365&&!complete?<p>{prev===null?"跨年记录暂不可用":"读取上年记录中…"}</p>:<>
      <p>本机学习时长 · <b>{duration(elapsed)}</b></p><small>仅记录本浏览器前台学习时间，连续 60 秒无操作暂停。上线前的时长无法补算。</small>
      <div className="journal-metrics">{[["学习天数",s.activeDays],["浏览词次",s.wordViews],["拼写正确率",percent(s.correct,s.spellingAttempts)],["首次答对率",percent(s.firstTryCorrect,s.spellingAttempts)]].map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
      <h3>浏览趋势</h3><div className="journal-bars">{bars.map(d=><i key={d.date} title={d.date+" · "+d.wordViews+" 词次"} style={{height:Math.max(2,100*d.wordViews/max)+"%"}}/>)}</div>
      <small>{range===365?"按月":"按天"}统计，同一单词每天只算一次。{range!==365&&"比前 "+range+" 天"+(change>0?"多 "+change:change<0?"少 "+Math.abs(change):"持平")+(change?" 词次":"")+"。"}</small>
      <p>{s.wordViews?"浏览最多的是 "+best.date+"，共 "+best.wordViews+" 词。":"本期暂无浏览记录。"}本期拼写 {s.spellingAttempts} 次，答对 {s.correct} 次。</p>
      {member&&<><details><summary>展开统计明细</summary>{bars.map(d=><p key={d.date}>{d.date} · 浏览 {d.wordViews} · 拼写 {d.spellingAttempts} · 正确率 {percent(d.correct,d.spellingAttempts)}</p>)}</details>
      <h3>下一步</h3><p>{!s.activeDays?"从今天的第一组词开始，先回想释义。":!s.spellingAttempts?"你主要在浏览单词，可以抽 20 个已读词做释义复习。":s.firstTryCorrect/s.spellingAttempts<0.75?"先练下面的易错词，再尝试听音拼写。":"首次答对率不错，试试用例句回忆词义。"}</p>
      </>}
    </>}</section>
    {member&&<EarlyHours owner={owner} distribution={distribution}/>}
    <section><h3>{book.title} · 累计易错词</h3><div className="studio-row">{weak.map(({word,r})=><button key={word.id} onClick={()=>open(word.id)}>{word.term} · {r.errors} 次</button>)}</div>
    {!weak.length&&<p>本书暂无错拼记录。</p>}
    {book.chapters.map((c,i)=>{const n=c.words.filter(w=>stored.viewed[w.id]).length;return <div key={i}><small>{c.title} · {n}/{c.words.length}</small><progress max={c.words.length||1} value={n}/></div>;})}</section>
  </>;
}
