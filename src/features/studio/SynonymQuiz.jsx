import { useMemo, useState } from "react";
import { Volume2 } from "lucide-react";
import { ALL_WORDS } from "../../core/vocabulary.js";
import { createSynonymLookup } from "../../synonyms.js";
import reviewedSynonyms from "../../data/reviewed-synonyms.json";
import { speakWord } from "../../offlineTts.js";
import { shuffle } from "./learning.js";

const lookupSynonyms = createSynonymLookup(ALL_WORDS, reviewedSynonyms);

function buildQuestions(pool, count) {
  const candidates = [];
  const distractorTerms = [];
  const seenDistractor = new Set();

  for (const word of pool) {
    const items = lookupSynonyms(word);
    if (!items.length) continue;
    candidates.push({ word, items });
    for (const item of items) {
      const key = item.term.trim().toLowerCase();
      if (!seenDistractor.has(key)) {
        seenDistractor.add(key);
        distractorTerms.push(item.term);
      }
    }
  }
  if (distractorTerms.length < 16) {
    for (const w of ALL_WORDS) {
      const key = w.term.trim().toLowerCase();
      if (!seenDistractor.has(key)) {
        seenDistractor.add(key);
        distractorTerms.push(w.term);
        if (distractorTerms.length >= 60) break;
      }
    }
  }

  return shuffle(candidates).slice(0, count).map(({ word, items }) => {
    const answerItem = items[Math.floor(Math.random() * items.length)];
    const forbidden = new Set([word.term.toLowerCase(), ...items.map((x) => x.term.toLowerCase())]);
    const wrong = [];
    for (const term of shuffle(distractorTerms)) {
      if (wrong.length >= 3) break;
      if (!forbidden.has(term.toLowerCase())) wrong.push(term);
    }
    return {
      word,
      answer: answerItem,
      options: shuffle([answerItem.term, ...wrong]),
    };
  });
}

export function SynonymQuiz({ sourceWords, accent, open }) {
  const [size, setSize] = useState(10);
  const [run, setRun] = useState(null);
  const [chosen, setChosen] = useState("");

  const available = useMemo(() => sourceWords.filter((w) => lookupSynonyms(w).length > 0), [sourceWords]);

  function start() {
    const questions = buildQuestions(available, size);
    if (!questions.length) return;
    setChosen("");
    setRun({ questions, index: 0, correct: 0, missed: [] });
  }

  if (!run) {
    return (
      <section>
        <h2>雅思同义替换专项</h2>
        <p>直击雅思阅读与听力 Paraphrasing 考点：看原词，从 4 个英文选项中选出精准同义替换词。</p>
        <div className="studio-row">
          <small>当前范围可出题：{available.length} 词</small>
          <select aria-label="题量" value={size} onChange={(e) => setSize(Number(e.target.value))}>
            <option value={10}>10 题</option>
            <option value={20}>20 题</option>
          </select>
          <button type="button" className="primary" disabled={!available.length} onClick={start}>
            开始同义替换测验 · {Math.min(size, available.length)} 题
          </button>
        </div>
      </section>
    );
  }

  const current = run.questions[run.index];
  if (!current) {
    return (
      <section className="studio-hero">
        <h2>同义替换测验完成</h2>
        <p>答对 <b>{run.correct}</b> / {run.questions.length} 题（正确率 {Math.round((100 * run.correct) / run.questions.length)}%）</p>
        {run.missed.length > 0 && (
          <div className="pledge">
            <h3>本轮错题速览</h3>
            {run.missed.map((q) => (
              <p key={q.word.id}>
                <button type="button" onClick={() => open(q.word.id)}>{q.word.term}</button>
                {" ≈ "}
                <strong>{q.answer.term}</strong>（{q.answer.pos} {q.answer.meaning}）
              </p>
            ))}
          </div>
        )}
        <div className="studio-row">
          <button type="button" className="primary" onClick={start}>再来一组</button>
          <button type="button" onClick={() => setRun(null)}>返回测验设置</button>
        </div>
      </section>
    );
  }

  const isRight = chosen === current.answer.term;
  function choose(option) {
    if (chosen) return;
    setChosen(option);
  }
  function next() {
    const ok = chosen === current.answer.term;
    setChosen("");
    setRun({
      ...run,
      index: run.index + 1,
      correct: run.correct + Number(ok),
      missed: ok ? run.missed : [...run.missed, current],
    });
  }

  return (
    <section className="studio-hero">
      <div className="studio-row" style={{ justifyContent: "space-between" }}>
        <small>同义替换 · 第 {run.index + 1} / {run.questions.length} 题</small>
        <button type="button" onClick={() => setRun(null)}>退出测验</button>
      </div>
      <progress value={run.index} max={run.questions.length} aria-label="同义替换测验进度" />
      <h2>{current.word.term}</h2>
      <div className="studio-row">
        <button type="button" onClick={() => speakWord(current.word.term, accent)}><Volume2 size={15} /> 朗读原词</button>
        <small>对应义项：{current.answer.sense}</small>
      </div>
      <div className="studio-grid" style={{ marginTop: "1rem" }}>
        {current.options.map((opt) => (
          <button
            key={opt}
            type="button"
            disabled={!!chosen}
            className={chosen ? (opt === current.answer.term ? "primary" : "") : ""}
            onClick={() => choose(opt)}
          >
            {opt}
          </button>
        ))}
      </div>
      {chosen && (
        <div className="pledge" style={{ marginTop: "1rem" }}>
          <p>
            <b>{isRight ? "答对了！" : `正确答案：${current.answer.term}`}</b>
            {" · "}
            {current.answer.pos} {current.answer.meaning}
          </p>
          {current.answer.usage && <p><small>{current.answer.usage}</small></p>}
          <div className="studio-row">
            <button type="button" onClick={() => speakWord(current.answer.term, accent)}><Volume2 size={15} /> 朗读同义词</button>
            <button type="button" className="primary" onClick={next}>
              {run.index + 1 < run.questions.length ? "下一题" : "查看成绩"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
