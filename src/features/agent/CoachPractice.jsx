import { useState } from "react";
import { Volume2 } from "lucide-react";
import SpellingPractice from "../../SpellingPractice.jsx";
import { speakWord } from "../../offlineTts.js";
import { spellingPattern } from "../../core/terms.js";
import { diagnose } from "../../agent/study.js";
import { evaluate, rememberFirst } from "../../agent/evaluate.ts";

export default function CoachPractice({ words, preferences, onAttempt, close }) {
  const [index, move] = useState(0);
  const [first, save] = useState(new Map());
  const [feedback, report] = useState(null);
  const [round, setRound] = useState(words);
  const word = round[index];
  function next(position) {
    report(null);
    move(position);
  }
  if (!word) {
    const result = evaluate(round.map(w => w.id), first);
    const missed = round.filter(w => result.missed.includes(w.id));
    const pending = round.filter(w => result.unanswered.includes(w.id));
    return <div className="coach-stack" role="status">
      <h3>首答正确 {result.correct} / {result.answered} · 未答 {pending.length}</h3>
      {missed.length > 0 && <p>{result.reinforce ? "建议先巩固这些词，再学新词" : "首答失误"} · {missed.map(w => w.term).join(" · ")}</p>}
      {pending.length > 0 && <p>尚未作答 · {pending.map(w => w.term).join(" · ")}</p>}
      {!missed.length && !pending.length && <p>本轮全部首答正确，可以按原计划继续学习。</p>}
      <div className="coach-row">
        {missed.length + pending.length > 0 && <button className="coach-primary" onClick={()=>{
          setRound([...missed,...pending]); save(new Map()); next(0);
        }}>练习错词和未答词</button>}
        <button onClick={close}>返回计划</button>
      </div>
    </div>;
  }
  return <div className="coach-stack">
    <div className="coach-row"><strong>拼写练习 · {index + 1} / {round.length}</strong>
      <button onClick={()=>next(round.length)}>结束本轮</button></div>
    <progress aria-label="拼写进度" max={round.length} value={index}/>
    <h3>{word.pos} {word.meaning || "根据读音拼写"}</h3>
    <button onClick={()=>speakWord(word.term,preferences.accent)}><Volume2 size={16}/> 播放读音</button>
    <SpellingPractice key={word.id} word={word} showInput stopAfterCorrect
      pattern={spellingPattern(word,preferences.spellingSeparated)} accent={preferences.accent}
      record={preferences.spellingRecords[word.id]} onProgress={report}
      onAttempt={(id,result)=>{
        save(previous=>rememberFirst(previous,id,result.correct));
        onAttempt(id,result,true);
      }}/>
    <div className="coach-row">
      {feedback?.complete&&!feedback.correct&&<span>{diagnose(word.term,feedback.input)} · </span>}
      {feedback?.complete && <span>正确拼写 · <b>{word.term}</b></span>}
      <button className="coach-primary" onClick={()=>next(index+1)}>
        {!feedback?.complete ? "跳过" : index === round.length-1 ? "查看复盘" : "下一词"}
      </button>
    </div>
  </div>;
}
