import { useEffect, useState, useMemo } from "react";
import CoachHub from "../agent/CoachHub.jsx";
import Usage from "../agent/Usage.jsx";
import { Compass, Camera, ChartColumn, Headphones, Heart, Palette, ArrowLeft, Settings, Sprout, CalendarDays, Layers, ListChecks, BookOpen, SpellCheck, Library, MessageCircle, HardDrive, SlidersHorizontal } from "lucide-react";
import { hours,duration } from "./studyTime.js";
import { chinaDateKey } from "../../studyStats.js";
import { analyzeErrors, comparison, levelOf, levels, shuffle } from "./learning.js";
import { EBBINGHAUS_INTERVAL_DAYS, effectiveCutoff, formatDueLabel, formatNextInterval, isLegacyRecentDue, queue, rate, stageOf } from "./schedule.js";
import Synonyms from "../vocabulary/Synonyms.jsx";
import { Vault } from "./Vault.jsx";
import { useCommunity } from "./useCommunity.js";
import { MemberNotice } from "./Membership.jsx";
import { Support } from "./Support.jsx";
import { Poster, Report } from "./Journal.jsx";
import { Appearance } from "./Appearance.jsx";
import { Community } from "./Community.jsx";
import { Walkman } from "./Walkman.jsx";
import { SynonymQuiz } from "./SynonymQuiz.jsx";
import { ReadingLab } from "./ReadingLab.jsx";

const coachEnabled=import.meta.env.VITE_READER_COACH==="true";
const primaryPages={home:"今日",...(coachEnabled?{coach:"AI 教练"}:{}),review:"记忆卡",walkman:"随身听",quiz:"测验",reading:"阅读",report:"报告",appearance:"主题",support:"支持者中心"};
const secondaryPages={poster:"打卡",errors:"易错词",community:"公告与词书",feedback:"反馈",backup:"备份"};
const icons={coach:Compass,home:CalendarDays,walkman:Headphones,poster:Camera,report:ChartColumn,appearance:Palette,support:Heart,review:Layers,quiz:ListChecks,reading:BookOpen,errors:SpellCheck,community:Library,feedback:MessageCircle,backup:HardDrive,admin:SlidersHorizontal};
const ratings=["忘记","模糊","记得","已掌握"];

export default function Studio(props) {
  const {book,stored,area,setArea,back,settings,selectedWord,local,user,wordById,open,setStored,lexicon}=props;
  const [stats,report]=useState();
  const [now,clock]=useState(Date.now);
  const [run,start]=useState(null);
  const community=useCommunity(user);
  const today=chinaDateKey(now);
  const {access,owner}=props;
  const {member}=access;
  const [info,saveInfo]=useState();
  const { receive } = access;
  const setInfo = (value) => { saveInfo(value); receive(value); };
  const elapsed=hours(owner,today).reduce((a,b)=>a+b,0);
  const { call: communityCall, connected: communityConnected } = community;
  async function refresh(syncOrders=true){
    const latest=await communityCall({action:"support.info",syncOrders});
    setInfo(latest);window.dispatchEvent(new Event("coach-usage"));return latest;
  }
  useEffect(()=>{
    let current=true;
    if(communityConnected && ["home","support","poster","admin","appearance","report"].includes(area))
      communityCall({action:"support.info",syncOrders:area==="support"||area==="admin"}).then(data=>{if(current){saveInfo(data);receive(data);}}).catch(()=>{if(current){saveInfo(null);receive(null);}});
    return ()=>{current=false;};
  },[communityCall,communityConnected,area,today,receive,access.pro]);
  useEffect(()=>{
    if(!communityConnected||area!=="support")return;
    let active=true,last=Date.now();
    const sync=async()=>{
      if(document.hidden||Date.now()-last<5000)return;
      last=Date.now();
      try{
        const data=await communityCall({action:"support.info",syncOrders:true});
        if(active){saveInfo(data);receive(data);window.dispatchEvent(new Event("coach-usage"));}
      }catch{/* Keep the latest checked order history visible while offline. */}
    };
    window.addEventListener("focus",sync);
    const interval=setInterval(sync,65000);
    const stop=setTimeout(()=>clearInterval(interval),600000);
    return ()=>{active=false;window.removeEventListener("focus",sync);clearInterval(interval);clearTimeout(stop);};
  },[area,communityConnected,communityCall,receive]);
  useEffect(()=>{
    const id=setInterval(()=>clock(Date.now()),30000);
    return ()=>clearInterval(id);
  },[]);
  useEffect(()=>{
    let current=true;
    local.stats(Number(today.slice(0,4))).then(v=>{if(current)report(v);}).catch(()=>{if(current)report(null);});
    return ()=>{current=false;};
  },[local,today,area]);
  const {due,seen,fresh,legacyOlder,todayEnrolled,todayViewed}=useMemo(()=>queue(book.words,stored,now),[book,stored,now]);
  const errors=useMemo(()=>analyzeErrors(stored.spellingRecords,wordById),[stored.spellingRecords,wordById]);
  const done=Object.values(stored.cards).filter(c=>c.reps>0 && chinaDateKey(c.last_review)===today).length;
  const learned=Object.values(stored.viewed).filter(t=>chinaDateKey(t)===today).length;
  const viewedCount=book.words.length-fresh.length;
  const milestone=book.words.length && viewedCount===book.words.length ? "这本词书已全部浏览，恭喜完成！" :
    stats?.activity.current>=7 ? "连续学习 "+stats.activity.current+" 天，今天也坚持下来了。" :
    viewedCount>=100 ? "已经陪你在这本书里读过 "+viewedCount+" 个词了！" : "";
  const day=stats?.days.find(d=>d.date===today);
  const newBatch=fresh.slice(0,Math.max(1,stored.dailyNew-learned));
  const reviews=[...due,...seen].slice(0,Math.max(1,stored.dailyReview-done));
  function go(key) { start(null); setArea(key); clock(Date.now); window.scrollTo(0,0); }
  function begin(words,quiz=false) { go(quiz?"quiz":"review");start({words,quiz,index:0,correct:0}); }
  const notice=community.index?.items.find(item=>item.live && item.kind==="notice");
  const mainTabs=community.index?.admin ? {...primaryPages,admin:"运营管理"} : primaryPages;
  return <main className="study-studio">
    <header className="studio-row"><button aria-label="返回词汇" onClick={back}><ArrowLeft size={18}/> 词汇</button>
      <h1><Sprout size={21}/> 学习中心{member && <small>♡ {access.pro?"AI Pro":"永久支持者"}</small>}</h1><button onClick={settings}><Settings size={17}/> 设置</button></header>
    <nav className="studio-row" aria-label="主要功能">{Object.entries(mainTabs).map(([k,v])=>{const Icon=icons[k];return <button key={k} aria-pressed={area===k} onClick={()=>go(k)}><Icon size={16}/>{v}</button>;})}</nav>
    <nav className="studio-row studio-subnav" aria-label="更多工具">{Object.entries(secondaryPages).map(([k,v])=>{const Icon=icons[k];return <button key={k} aria-pressed={area===k} onClick={()=>go(k)}><Icon size={14}/>{v}</button>;})}</nav>
    {["home","report","support"].includes(area)&&<MemberNotice key={owner} access={access} area={area} now={now} info={info}
      eligible={!!milestone||area==="report"||!!book.chapters?.some(c=>c.words.length&&c.words.every(w=>stored.viewed[w.id]))}
      call={communityConnected?communityCall:null} support={()=>go("support")}/>}
    {coachEnabled&&area==="admin"&&community.index?.admin&&<Usage admin invoke={user?.agent}/>}
    {coachEnabled&&area==="coach"&&<CoachHub key={JSON.stringify([owner,book.id])} learning={props} due={due} seen={seen} fresh={fresh}
      today={today} views={stats?day?.wordViews||0:null} mistakes={errors.mistakes} begin={begin}/>}
    {area==="home" && <>
      {notice && <button className="bulletin" onClick={()=>go("community")}>{notice.title} · ›</button>}
      <section className="studio-hero studio-resume">
        <small>{today} / {book.title}</small>
        <h2>{selectedWord?.term || "选择单词"}</h2>
        <progress aria-label="本书浏览进度" value={book.words.length-fresh.length} max={Math.max(1,book.words.length)}/>
        <p>本书已浏览 {book.words.length-fresh.length} / {book.words.length} 词 · 到期 {due.length} 张</p>
        <div className="studio-row"><button className="primary" disabled={!selectedWord} onClick={()=>open(selectedWord.id)}>继续学习</button>
          <button disabled={!reviews.length} onClick={()=>begin(reviews)}>复习 {reviews.length} 词</button>
          <button disabled={!newBatch.length} onClick={()=>begin(newBatch)}>新学 {newBatch.length} 词</button></div>
      </section>
      {coachEnabled&&<button className="bulletin" onClick={()=>go("coach")}>今日简报 · 到期 {due.length} 词 · 查看个性化复习和读写练习 ›</button>}
      <div className="studio-grid">
        <section><h3>今日计划</h3>
          {[[learned,"dailyNew","新学"],[done,"dailyReview","评卡"]].map(([n,key,label])=><div key={key}>
            <div className="studio-row"><label>{label} {n} / <input aria-label={label+"目标"} type="number" min="1" max="500" key={stored[key]} defaultValue={stored[key]} onBlur={e=>{
              const v=Number(e.target.value);
              if(Number.isInteger(v)&&v>=1&&v<=500) setStored(s=>({...s,[key]:v})); else e.target.value=stored[key];
            }}/></label> 词</div><progress value={n} max={stored[key]}/></div>)}
          <small>目标按全站去重词数计算，范围 1–500。</small>
        </section>
        <section><h3>学习足迹</h3>
          {stats ? <><p>今日学习 {duration(elapsed)} · 本机</p><p>连续学习 <b>{stats.activity.current}</b> 天</p><p>今天浏览 {day?.wordViews||0} 词</p>
          <p>拼写正确率 {day?.spellingAttempts?Math.round(100*day.correct/day.spellingAttempts)+"%":"—"}</p></> : stats===null?"暂时无法读取统计":"读取中…"}
          <button onClick={()=>go("errors")}>易错词 {errors.mistakes.length} 个</button>
        </section>
      </div>
      <section><h3>今日手记</h3>{milestone && <p>{milestone}</p>}<div className="studio-row"><button className="primary" onClick={()=>go("poster")}>生成打卡海报</button><button onClick={()=>go("report")}>学习报告</button></div>
        <button onClick={()=>go("support")}>支持者中心 · 感谢墙</button>
      </section>
      <section><h3>本书掌握度</h3><div className="studio-row">{levels.map((l,i)=><span key={l}><i className="study-dot" data-level={l}/>{l} {book.words.filter(w=>levelOf(stored,w.id)===i).length}</span>)}</div>
        <label><input type="checkbox" checked={stored.startHome} onChange={()=>setStored(s=>({...s,startHome:!s.startHome}))}/> 下次打开先看学习中心</label></section>
    </>}
    {area==="appearance" && <Appearance {...props} member={member} support={()=>go("support")}/>}
    {area==="walkman" && <Walkman book={book} stored={stored} due={due} todayViewed={todayViewed} wordById={wordById} open={open}/>}
    {area==="poster" && <Poster pro={access.pro} stats={stats} today={today} member={member} elapsed={elapsed} reviewedToday={done} dueRemaining={due.length}/>}
    {area==="report" && <Report key={String(member)} member={member} support={()=>go("support")} {...props} today={today} stats={stats} errors={errors}/>}
    {(area==="support" || (area==="admin"&&community.index?.admin)) && <Support go={go} invoke={user?.agent} key={area} admin={area==="admin"} community={community} info={info} refresh={refresh} onOpenAdmin={()=>go("admin")}/>}
    {run && <Session {...props} now={now} go={go} run={run} start={start} exit={()=>go(area)}/>}
    {!run && area==="review" && <section><h2>艾宾浩斯记忆卡</h2><p>先回想，再按实际记忆评分。全站统一按 {EBBINGHAUS_INTERVAL_DAYS.join("、")} 天安排下次复习，与底栏「复习」共用同一套进度；今日有效浏览新入池 {todayEnrolled.length} 词。</p>
      <div className="studio-row"><button className="primary" disabled={!due.length} onClick={()=>begin(due)}>今日到期 {due.length}</button>
        <button disabled={!seen.length} onClick={()=>begin(seen.slice(0,stored.dailyReview))}>已看待评 {seen.length}</button>
        <button disabled={!fresh.length} onClick={()=>begin(newBatch)}>学习新词</button>
        <button disabled={!selectedWord} onClick={()=>begin([selectedWord])}>评当前词</button>
        {legacyOlder.length>0 && props.onEnrollLegacy && <button onClick={()=>props.onEnrollLegacy(legacyOlder.map(w=>w.id))}>纳入 7 天前历史词 ({legacyOlder.length})</button>}</div>
      {book.words.filter(w=>stored.cards[w.id]).sort((a,b)=>stored.cards[a.id].due-stored.cards[b.id].due).slice(0,12).map(w=><p key={w.id}>{w.term} · 阶段 {stageOf(stored.cards[w.id])}/{EBBINGHAUS_INTERVAL_DAYS.length} · {levels[levelOf(stored,w.id)]} · {formatDueLabel(stored.cards[w.id],now)}</p>)}
    </section>}
    {!run && area==="quiz" && <Quiz {...props} begin={begin}/>}
    {area==="reading" && <ReadingLab owner={owner} lexicon={lexicon} learning={props} stored={stored} begin={begin} onEnrollWords={props.onEnrollTomorrow} onFavoriteWords={props.onFavoriteWords}/>}
    {area==="errors" && <section><h2>易错拼写</h2><p>每个词取最近一次错拼的首个差异，∅ 表示缺字或多字。按错误次数列出前 100 词。</p>
      <p>字母 · {errors.letters || "暂无记录"}</p><p>音节 · {errors.syllables||"暂无记录"}</p>
      {errors.mistakes.slice(0,100).map(({word,r})=><div className="studio-row" key={word.id}><button onClick={()=>open(word.id)}>{word.term}</button><del>{r.lastWrongInput}</del> 累计 {r.errors} 次</div>)}
    </section>}
    {area==="backup" && <Vault {...props} community={community}/>}
    {["feedback","admin","community"].includes(area) && <Community {...props} community={community}/>}
  </main>;
}

function Quiz({book,stored,begin,wordById,open}) {
  const [scope,choose]=useState("book");
  const [level,set]=useState("");
  const source=scope==="favorites" ? stored.favorites.map(id=>wordById.get(id)).filter(Boolean)
    : scope==="book"?book.words:book.chapters[Number(scope)].words;
  const pool=source.filter(w=>level===""||levelOf(stored,w.id)===Number(level));
  return <>
    <section><h2>随机释义测验</h2>
      <div className="studio-row"><select aria-label="测验范围" value={scope} onChange={e=>choose(e.target.value)}><option value="book">当前词书</option><option value="favorites">生词本</option>
        {book.chapters.map((ch,i)=><option key={ch.id} value={i}>{ch.title}</option>)}</select>
        <select aria-label="掌握程度" value={level} onChange={e=>set(e.target.value)}><option value="">所有程度</option>{levels.map((l,i)=><option key={l} value={i}>{l}</option>)}</select>
        <button className="primary" disabled={!pool.length} onClick={()=>begin(shuffle(pool).slice(0,10),true)}>开始 {Math.min(pool.length,10)} 题</button>
      </div><small>每组随机抽取最多 10 词，答完显示成绩。测验不改变复习间隔。</small>
    </section>
    <SynonymQuiz sourceWords={pool} accent={stored.accent} open={open}/>
  </>;
}

function Session({go,run,start,exit,stored,setStored,onRateCard,book,lexicon,open,now}) {
  const {index,words,quiz,correct}=run;
  const word=words[index];
  const [answer,reveal]=useState("");
  const options=useMemo(()=>{
    if(!word||!quiz) return [];
    const others=new Set([word.meaning||word.term]);
    for(const w of shuffle(book.words)) { if(others.size>=4) break; if(w.meaning)others.add(w.meaning); }
    return shuffle([...others]);
  },[word,quiz,book.words]);
  const [near,roots]=useMemo(()=>word ? comparison(word,lexicon.values()):[[],[]],[word,lexicon]);
  if(!word) return <section><h2>本组完成</h2><p>{quiz?"答对 "+correct+" / "+words.length:"已评 "+words.length+" 词"}</p><button onClick={exit}>再来一组</button><div className="studio-row"><button onClick={()=>go("poster")}>打卡分享</button><button onClick={()=>go("support")}>为网站续杯</button></div></section>;
  const meaning=word.meaning||word.term;
  const today=chinaDateKey(now);
  const legacyDue=!stored.cards[word.id] && isLegacyRecentDue(stored.viewed[word.id],effectiveCutoff(stored,today),today);
  function next(grade) {
    if(!quiz) {
      if (onRateCard) onRateCard(word.id, grade, { legacyDue });
      else {
        const at=now;
        setStored(s=>({...s,cards:{...s.cards,[word.id]:rate(s.cards[word.id],grade,at,{legacyDue})},
          viewed:s.viewed[word.id]&&chinaDateKey(s.viewed[word.id])===chinaDateKey(at)?s.viewed:{...s.viewed,[word.id]:at}}),
          {events:[{type:"word_viewed",occurredAt:at,wordId:word.id,wordTerm:word.term,bookId:book.id,bookTitle:book.title,correct:false,firstTry:false,review:false}]});
      }
    }
    reveal(""); start({...run,index:index+1,correct:correct+Number(answer===meaning)});
  }
  return <section className="studio-hero"><small>{index+1} / {words.length}</small><h2>{word.term}</h2>
    {quiz ? <div className="studio-grid">{options.map(s=><button key={s} disabled={!!answer} onClick={()=>reveal(s)}>{s}</button>)}</div>
      : !answer && <button className="primary" onClick={()=>reveal(meaning)}>查看答案</button>}
    {!!answer && <><p>{quiz && (answer===meaning?"答对了 · ":"再记一次 · ")}{meaning}</p>
      <div className="studio-row">{quiz?<button onClick={()=>next()}>下一题</button>:ratings.map((r,i)=><button key={r} onClick={()=>next(i+1)}>{r} · {formatNextInterval(stored.cards[word.id],i+1,now,{legacyDue})}</button>)}</div>
      <details><summary>易混词对比</summary>
        {[near,roots].map((list,i)=><div key={i}><h3>{i?"相似词根或词缀":"形近词"}</h3>{!list.length && "暂无匹配"}{list.map(w=><p key={w.id}><button onClick={()=>open(w.id)}>{w.term}</button> {w.meaning}</p>)}</div>)}
        <h3>近义词</h3><Synonyms word={word} accent={stored.accent}/></details></>}
  </section>;
}