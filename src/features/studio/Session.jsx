import {useMemo,useState} from "react";
import {comparison,shuffle} from "./learning.js";
import {effectiveCutoff, formatNextInterval, isLegacyRecentDue, rate} from "./schedule.js";
import {chinaDateKey} from "../../studyStats.js";
import Synonyms from "../vocabulary/Synonyms.jsx";

const ratings=["忘记","模糊","记得","已掌握"];
export default function Session({go,run,start,exit,stored,setStored,onRateCard,book,lexicon,open,now}) {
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
  if(!word) return <section><h2>本组完成</h2><p>{quiz?"答对 "+correct+" / "+words.length:"已评 "+words.length+" 词"}</p><button onClick={exit}>再来一组</button><div className="studio-row"><button onClick={()=>go("poster")}>打卡分享</button><button onClick={()=>go("support")}>支持本站</button></div></section>;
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
