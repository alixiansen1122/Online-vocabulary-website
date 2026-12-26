import {useInterface,pulse} from "../interface/preferences.js";
import {Finish} from "../interface/DayArt.jsx";
import {Correction} from "../interface/Correction.jsx";
import {useMemo,useState,useEffect,useRef} from "react";
import {comparison,shuffle} from "./learning.js";
import {effectiveCutoff, formatNextInterval, isLegacyRecentDue, rate} from "./schedule.js";
import {chinaDateKey} from "../../studyStats.js";
import Synonyms from "../vocabulary/Synonyms.jsx";

const ratings=["忘记","模糊","记得","已掌握"];
export default function Session({go,gallery,run,start,exit,stored,setStored,onRateCard,book,lexicon,open,now}) {
  const {index,words,quiz,correct}=run;
  const {prefs}=useInterface();
  const clock=useRef(0);
  const duration=useRef(0);
  useEffect(()=>{clock.current=performance.now();window.scrollTo(0,0);},[index]);
  const answers=Array.isArray(run.answers)?run.answers:[];
  const wrong=words.filter((_,i)=>answers[i]?.ok===false);
  const undo=()=>{
    if(!quiz||!index||!answers[index-1])return;
    reveal("");start({...run,index:index-1,correct:correct-Number(answers[index-1].ok),answers:answers.slice(0,-1)});
  };
  const word=words[index];
  const [answer,reveal]=useState("");
  const options=useMemo(()=>{
    if(!word||!quiz) return [];
    const others=new Set([word.meaning||word.term]);
    for(const w of shuffle(book.words)) { if(others.size>=4) break; if(w.meaning)others.add(w.meaning); }
    return shuffle([...others]);
  },[word,quiz,book.words]);
  const [near,roots]=useMemo(()=>word ? comparison(word,lexicon.values()):[[],[]],[word,lexicon]);
  const meaning=word?.meaning||word?.term;
  const today=chinaDateKey(now);
  const legacyDue=word&&!stored.cards[word.id] && isLegacyRecentDue(stored.viewed[word.id],effectiveCutoff(stored,today),today);
  function choose(value){
    duration.current=Math.round(performance.now()-clock.current);
    reveal(value);
  }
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
    pulse(prefs.haptic);
    const result=answers.slice(0,index);
    result[index]={ok:answer===meaning,ms:duration.current};
    reveal(""); start({...run,index:index+1,correct:correct+Number(answer===meaning),...(quiz?{answers:result}:{})});
  }
  useEffect(()=>{
    if(!word||!quiz)return;
    const blocked=()=>document.hidden||document.querySelector("dialog[open],[aria-label='关闭大图']");
    function key(e){
      if(blocked()||e.defaultPrevented||e.isComposing||e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.closest?.("input,textarea,select,[contenteditable=true]"))return;
      if(!answer&&options[+e.key-1]){e.preventDefault();choose(options[+e.key-1]);}
      else if(answer&&e.key==="Enter"&&!e.target.matches?.("button:focus-visible")){e.preventDefault();next();}
    }
    window.addEventListener("keydown",key);
    const timer=prefs.auto&&answer&&answer===(word.meaning||word.term)?setTimeout(()=>{if(!blocked())next();},1000):null;
    return ()=>{clearTimeout(timer);window.removeEventListener("keydown",key);};
  });
  if(!word) return <section><Finish><h2>本组完成</h2></Finish><p>{quiz?"答对 "+correct+" / "+words.length:"已评 "+words.length+" 词"}</p>
    {quiz&&<><p>正确率 {Math.round(100*correct/words.length)}% · 作答用时 {Math.round(answers.reduce((n,a)=>n+(Number(a?.ms)||0),0)/1000)} 秒</p>
      {wrong.length>0&&<><p>释义误选 · {wrong.map(w=>w.term).join("、")}</p>
        <button onClick={()=>start({words:wrong,quiz:true,index:0,correct:0})}>重练错题</button></>}
      {answers.length>0&&<button onClick={undo}>撤销上一题</button>}</>}
    <button onClick={exit}>再来一组</button><div className="studio-row"><button onClick={()=>go("poster")}>打卡分享</button><button onClick={()=>go("support")}>支持本站</button></div></section>;
  return <section className="studio-hero ux-session"><div className="leaf-track"><i style={{width:index*100/words.length+"%"}}/></div><small>{index+1} / {words.length}</small><h2>{word.term}</h2>
    {quiz&&answers[index-1]&&<button onClick={undo}>撤销上一题</button>}
    {quiz ? <div className="studio-grid">{options.map((s,i)=><button key={s} aria-pressed={!!answer&&s===meaning} disabled={!!answer} data-miss={answer===s&&s!==meaning} onClick={()=>choose(s)}><kbd>{answer&&s===meaning?"✓":answer===s?"×":i+1}</kbd>{s}</button>)}</div>
      : !answer && <button className="primary" onClick={()=>reveal(meaning)}>查看答案</button>}
    {!!answer && <><p>{quiz && (answer===meaning?"答对了 · ":"再记一次 · ")}{meaning}</p>
      {quiz&&answer!==meaning&&gallery&&<Correction {...{word,gallery}}/>}
      <div className="studio-row ux-bottom">{quiz?<><button onClick={()=>{clock.current=performance.now();reveal("");window.scrollTo(0,0);}}>重新作答</button><button className="primary" onClick={()=>next()}>下一题</button></>:ratings.map((r,i)=><button key={r} onClick={()=>next(i+1)}>{r} · {formatNextInterval(stored.cards[word.id],i+1,now,{legacyDue})}</button>)}</div>
      <details><summary>易混词对比</summary>
        {[near,roots].map((list,i)=><div key={i}><h3>{i?"相似词根或词缀":"形近词"}</h3>{!list.length && "暂无匹配"}{list.map(w=><p key={w.id}><button onClick={()=>open(w.id)}>{w.term}</button> {w.meaning}</p>)}</div>)}
        <h3>近义词</h3><Synonyms word={word} accent={stored.accent}/></details></>}
  </section>;
}
