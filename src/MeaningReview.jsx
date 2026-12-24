import { useMemo, useState } from "react";
import { Volume2 } from "lucide-react";
import { speakWord } from "./offlineTts";
import { reviewGroups, viewedWords } from "./meaningReview.js";

const base = "rounded-lg px-4 py-3 text-sm font-bold disabled:opacity-40 ";
const primary = base + "bg-orange-500 text-white hover:bg-orange-600";
const secondary = base + "bg-slate-100 text-slate-700 hover:bg-slate-200";

function Choices({ label, options, value, change }) {
  return <fieldset className="mt-5">
    <legend className="mb-2 text-sm font-semibold">{label}</legend>
    <div className="grid grid-cols-2 gap-2">{options.map(([key, text]) =>
      <button key={String(key)} aria-pressed={value === key} onClick={() => change(key)}
        className={value === key ? base + "bg-orange-50 text-orange-700 ring-1 ring-orange-500" : secondary}>{text}</button>
    )}</div>
  </fieldset>;
}

export default function MeaningReview({ book, viewed, accent }) {
  const pool = useMemo(() => viewedWords(book.words, viewed), [book.words, viewed]);
  const [size, setSize] = useState(20);
  const [random, setRandom] = useState(false);
  const [group, setGroup] = useState(0);
  const [run, setRun] = useState(null);
  const count = Math.ceil(pool.length / size);
  const index = random ? 0 : Math.min(group, Math.max(0, count - 1));
  const amount = Math.min(size, pool.length - index * size);

  function begin(groups, number, words = groups[number]) {
    setRun({ groups, number, words, position: 0, missed: [], revealed: false });
  }
  function rate(known) {
    setRun({ ...run, position: run.position + 1, revealed: false,
      missed: known ? run.missed : [...run.missed, run.words[run.position]] });
  }

  if (!run) return <div>
    <h2 className="text-xl font-bold">已浏览 · {pool.length} 词</h2>
    <p className="mt-2 text-sm leading-6 text-slate-500">{pool.length
      ? "只看英文，回想释义后翻卡自评。不影响拼写和间隔复习计划。"
      : "先在这本词书里点开几个单词，就能回来复习，不用拼写。"}</p>
    <Choices label="抽取方式" options={[[false, "按词书顺序"], [true, "随机抽取"]]} value={random} change={setRandom}/>
    <Choices label="每组词数" options={[[20, "20 词"], [30, "30 词"]]} value={size} change={n => {setSize(n); setGroup(0);}}/>
    {!random && count > 1 && <label className="mt-5 block text-sm font-semibold">选择分组
      <select className="mt-2 w-full rounded-lg bg-slate-100 p-3" value={index} onChange={e => setGroup(Number(e.target.value))}>
        {Array.from({ length: count }, (_, i) => <option key={i} value={i}>第 {i+1} 组 · {i*size+1}–{Math.min((i+1)*size,pool.length)} 词</option>)}
      </select>
    </label>}
    <button disabled={!amount} className={primary + " mt-6 w-full"} onClick={() => begin(reviewGroups(pool, size, random), index)}>开始释义复习 · {amount} 词</button>
  </div>;

  const { groups, number, words, position, missed, revealed } = run;
  const word = words[position];
  return <div className="text-center">
    <div className="flex items-center justify-between text-sm text-slate-500">
      <span>{random ? "随机" : "顺序"} · 第 {number+1} / {groups.length} 组</span>
      <button className="p-2" onClick={() => setRun(null)}>重新选组</button>
    </div>
    {word ? <>
      <progress className="mt-3 w-full accent-orange-500" aria-label="本组进度" value={position} max={words.length}/>
      <div aria-live="polite">
        <p className="mt-4 text-sm text-slate-500">{position+1} / {words.length}</p>
        <h2 className="my-5 break-words font-serif text-4xl sm:text-5xl">{word.term}</h2>
        <button className={secondary} onClick={() => speakWord(word.term, accent)}><Volume2 className="mr-2 inline h-4 w-4"/>播放读音</button>
        {revealed && <p className="mt-6 whitespace-pre-line break-words text-left text-lg leading-relaxed"><strong className="text-orange-600">{word.pos}</strong> {word.meaning || "暂无释义"}</p>}
      </div>
      {revealed ? <div className="mt-6 grid grid-cols-2 gap-3">
        <button className={secondary} onClick={() => rate(false)}>没记住</button>
        <button className={primary} onClick={() => rate(true)}>记住了</button>
      </div> : <button className={primary + " mt-8 w-full"} onClick={() => setRun({...run, revealed:true})}>查看释义</button>}
    </> : <>
      <h2 className="my-5 text-2xl font-bold">记住了 {words.length-missed.length} / {words.length} 词</h2>
      <div className="grid gap-3">
        {!!missed.length && <button className={primary} onClick={() => begin(groups, number, missed)}>再练没记住的 {missed.length} 词</button>}
        {number+1 < groups.length && <button className={secondary} onClick={() => begin(groups, number+1)}>下一组 · {groups[number+1].length} 词</button>}
        <button className={secondary} onClick={() => begin(groups, number)}>重练本组</button>
        {random && <button className={secondary} onClick={() => begin(reviewGroups(pool,size,true),0)}>重新随机抽取</button>}
      </div>
    </>}
  </div>;
}
