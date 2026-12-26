import Checkpoint from "./features/learn/Checkpoint.jsx";
import {Finish} from "./features/interface/DayArt.jsx";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, Headphones, Volume2 } from "lucide-react";
import { speakWord } from "./offlineTts";
import { reviewGroups, viewedWords } from "./meaningReview.js";
import { WordSplits } from "./features/vocabulary/Term.jsx";
import { original } from "./features/images/catalog.js";
import { staticBilingualExamples } from "./features/vocabulary/examples.js";
import {
  EBBINGHAUS_INTERVAL_DAYS,
  dueSourceLabel,
  forecast,
  formatDueLabel,
  formatNextInterval,
  isMasteredCard,
  queue,
  stageOf,
} from "./features/studio/schedule.js";

const base = "rounded-lg px-4 py-3 text-sm font-bold disabled:opacity-40 ";
const primary = base + "bg-orange-500 text-white hover:bg-orange-600";
const secondary = base + "bg-slate-100 text-slate-700 hover:bg-slate-200";
const RATINGS = [
  { grade: 1, key: "1", label: "忘记", tone: "bg-red-50 text-red-700 hover:bg-red-100" },
  { grade: 2, key: "2", label: "模糊", tone: "bg-amber-50 text-amber-700 hover:bg-amber-100" },
  { grade: 3, key: "3", label: "记得", tone: "bg-orange-500 text-white hover:bg-orange-600" },
  { grade: 4, key: "4", label: "太简单", tone: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100" },
];

function dedupeByTerm(words) {
  const seen = new Set();
  return words.filter((word) => {
    const key = word.term.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function ReviewStudyAids({ word, stored, open, onToggle, onOpenWord }) {
  const art = useMemo(() => (word ? original(word) : null), [word]);
  const examples = useMemo(() => (word ? staticBilingualExamples(word).slice(0, 2) : []), [word]);
  const imagery = word ? stored?.imageries?.[word.id] : null;
  const noteText = word ? stored?.notes?.[word.id]?.plainText?.trim() : "";
  const hasAny = Boolean(art?.src || imagery?.core || imagery?.detail || examples.length || noteText || word?.roots?.length);

  return (
    <div className="mt-4 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {hasAny && (
          <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
          >
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            {open ? "收起助记与例句" : "展开助记 / 记忆图 / 例句"}
            <kbd className="ml-1 hidden rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-500 sm:inline">D</kbd>
          </button>
        )}
        {onOpenWord && (
          <button
            type="button"
            onClick={() => onOpenWord(word.id)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-orange-700 hover:bg-orange-50"
          >
            <BookOpen className="h-3.5 w-3.5" />查看完整词条
          </button>
        )}
      </div>
      {open && hasAny && (
        <div className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm">
          <WordSplits word={word} />
          {(imagery?.core || imagery?.detail) && (
            <div>
              <strong className="text-xs font-bold text-orange-700">联想记忆</strong>
              {imagery.core && <p className="mt-1 font-semibold text-slate-800">{imagery.core}</p>}
              {imagery.detail && <p className="mt-1 whitespace-pre-line text-slate-600">{imagery.detail}</p>}
            </div>
          )}
          {art?.src && (
            <img
              src={art.src}
              alt={`${word.term} 记忆图`}
              loading="lazy"
              className="max-h-56 w-auto rounded-lg border border-slate-200 bg-white object-contain"
            />
          )}
          {examples.length > 0 && (
            <div>
              <strong className="text-xs font-bold text-slate-500">例句</strong>
              <ul className="mt-1.5 space-y-2">
                {examples.map((ex, i) => (
                  <li key={i} className="leading-6">
                    <p className="text-slate-800">{ex.en}</p>
                    {ex.zh && <p className="text-xs text-slate-500">{ex.zh}</p>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {noteText && (
            <div>
              <strong className="text-xs font-bold text-slate-500">我的笔记</strong>
              <p className="mt-1 whitespace-pre-line text-slate-700">{noteText.slice(0, 300)}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function MeaningReview({ user, owner, support, book, allWords, stored, viewed, accent, onRateCard, onEnrollLegacy, onOpenWord }) {
  const [range, setRange] = useState("book");
  const [batchLimit, setBatchLimit] = useState(() => stored?.dailyReview || 30);
  const [legacyNotice, setLegacyNotice] = useState("");
  const [showAllPlan, setShowAllPlan] = useState(false);
  const [freeOpen, setFreeOpen] = useState(false);
  const [freeSize, setFreeSize] = useState(20);
  const [freeRandom, setFreeRandom] = useState(false);
  const [freeGroup, setFreeGroup] = useState(0);
  const [blind, setBlind] = useState(false);
  const [aidOpen, setAidOpen] = useState(false);
  const [run, setRun] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const state = useMemo(() => ({
    viewed: stored?.viewed || viewed || {},
    cards: stored?.cards || {},
    ebbinghausSince: stored?.ebbinghausSince || 0,
  }), [stored, viewed]);

  const sourceWords = useMemo(() => {
    if (range === "all" && allWords?.length) return dedupeByTerm(allWords);
    return book.words;
  }, [allWords, book.words, range]);

  const plan = useMemo(() => queue(sourceWords, state, now), [now, sourceWords, state]);
  const forecastDays = useMemo(() => forecast(sourceWords, state, 7, now), [now, sourceWords, state]);
  const forecastMax = useMemo(() => Math.max(1, ...forecastDays.map((d) => d.count)), [forecastDays]);
  const dueSources = useMemo(() => {
    const counts = new Map();
    for (const word of plan.due) {
      const label = dueSourceLabel(state, word.id, now);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    return [...counts.entries()];
  }, [now, plan.due, state]);

  const freePool = useMemo(() => viewedWords(sourceWords, state.viewed), [sourceWords, state.viewed]);
  const freeCount = Math.ceil(freePool.length / freeSize);
  const freeIndex = freeRandom ? 0 : Math.min(freeGroup, Math.max(0, freeCount - 1));
  const freeAmount = Math.min(freeSize, freePool.length - freeIndex * freeSize);

  const dueBatchSize = batchLimit === 0 ? plan.due.length : Math.min(batchLimit, plan.due.length);

  function startCurve(words) {
    if (!words.length) return;
    setAidOpen(false);
    setRun({
      mode: "curve",
      words: [...words],
      position: 0,
      revealed: false,
      reviewed: 0,
      forgot: 0,
      mastered: 0,
      legacyIds: new Set(plan.legacyRecentIds),
      snapshots: new Map(words.map((word) => [word.id, state.cards[word.id]])),
      sourceLabels: new Map(words.map((word) => [word.id, dueSourceLabel(state, word.id, now)])),
    });
    speakWord(words[0].term, accent);
  }

  function startFree(groups, number, words = groups[number], label = "") {
    if (!words?.length) return;
    setAidOpen(false);
    setRun({
      mode: "free", random:freeRandom,
      groups,
      number,
      words: [...words],
      label,
      position: 0,
      missed: [],
      revealed: false,
    });
    speakWord(words[0].term, accent);
  }

  const rateCurve = useCallback((grade) => {
    if (!run || run.mode !== "curve") return;
    const word = run.words[run.position];
    if (!word) return;
    const legacyDue = run.legacyIds.has(word.id);
    onRateCard?.(word.id, grade, { legacyDue });

    const words = [...run.words];
    if (grade === 1) {
      const repeatAt = Math.min(words.length, run.position + 4);
      words.splice(repeatAt, 0, word);
    }
    const nextPosition = run.position + 1;
    const nextLegacyIds = new Set(run.legacyIds);
    nextLegacyIds.delete(word.id);
    setAidOpen(false);
    setRun({
      ...run,
      words,
      position: nextPosition,
      revealed: false,
      reviewed: run.reviewed + 1,
      forgot: run.forgot + Number(grade === 1),
      mastered: run.mastered + Number(grade === 4),
      legacyIds: nextLegacyIds,
    });
    if (words[nextPosition]) speakWord(words[nextPosition].term, accent);
  }, [accent, onRateCard, run]);

  const rateFree = useCallback((known) => {
    if (!run || run.mode !== "free") return;
    const nextPosition = run.position + 1;
    setAidOpen(false);
    setRun({
      ...run,
      position: nextPosition,
      revealed: false,
      missed: known ? run.missed : [...run.missed, run.words[run.position]],
    });
    if (run.words[nextPosition]) speakWord(run.words[nextPosition].term, accent);
  }, [accent, run]);

  useEffect(() => {
    if (!run) return undefined;
    const word = run.words[run.position];
    if (!word) return undefined;
    function onKeyDown(event) {
      if (event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable=true]")) return;
      const key = event.key;
      if (key === "r" || key === "R") {
        event.preventDefault();
        speakWord(word.term, accent);
        return;
      }
      if (key === "b" || key === "B") {
        event.preventDefault();
        setBlind((v) => !v);
        return;
      }
      if (!run.revealed && (key === " " || key === "Enter")) {
        event.preventDefault();
        setRun((current) => (current ? { ...current, revealed: true } : current));
        return;
      }
      if (!run.revealed) return;
      if (key === "d" || key === "D") {
        event.preventDefault();
        setAidOpen((open) => !open);
        return;
      }
      if (run.mode === "curve" && ["1", "2", "3", "4"].includes(key)) {
        event.preventDefault();
        rateCurve(Number(key));
      } else if (run.mode === "free") {
        if (key === "1") { event.preventDefault(); rateFree(false); }
        else if (key === "2" || key === "3" || key === "Enter" || key === " ") { event.preventDefault(); rateFree(true); }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [accent, rateCurve, rateFree, run]);

  const scheduledEntries = useMemo(() => {
    const items = [...plan.due, ...plan.scheduled];
    return showAllPlan ? items : items.slice(0, 30);
  }, [plan.due, plan.scheduled, showAllPlan]);

  const checkpoint=<Checkpoint key={String(!!run)} kind="meaning" owner={owner} user={user} book={book} allWords={allWords} run={run} resume={next=>{setFreeRandom(!!next.random);setRun(next);}} pause={()=>setRun(null)}/>;
  if (!run) {
    return (
      <div>
        {checkpoint}
        <div className="ux-recommend">
          {dueBatchSize>0?<><small>今日到期 · 预计 {Math.ceil(dueBatchSize/5)} 分钟</small>
            <button className={primary} onClick={()=>startCurve(plan.due.slice(0,dueBatchSize))}>开始今日曲线复习 · {dueBatchSize} 词</button></>:
          plan.todayViewed.length?<><small>今天没有到期词，可以巩固刚看过的词。</small>
            <button className={primary} onClick={()=>startFree([plan.todayViewed],0,plan.todayViewed,"今日已看快速巩固")}>巩固今日已看 · {plan.todayViewed.length} 词</button></>:
          freePool.length?<button className={primary} onClick={()=>startFree(reviewGroups(freePool,20,true),0)}>随机巩固已浏览的 {Math.min(20,freePool.length)} 词</button>:<p>今天没有到期词。先浏览几个单词，或者选择上方的混合复习。</p>}
        </div>
        <details className="leaf-advanced">
        <summary>曲线排期与抽题设置 · {plan.due.length} 词到期</summary>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">艾宾浩斯复习 · {plan.due.length} 词到期</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">
              固定 {EBBINGHAUS_INTERVAL_DAYS.join(" / ")} 天节奏，按北京时间零点刷新。浏览停留 ≥ 1.5 秒、查看释义/详情或播放读音后，次日自动加入首轮复习。
            </p>
          </div>
          {allWords?.length > book.words.length && (
            <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-bold">
              {[["book", "当前词书"], ["all", "全部词书"]].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={range === key}
                  onClick={() => { setRange(key); setFreeGroup(0); }}
                  className={`rounded-md px-3 py-1.5 ${range === key ? "bg-white text-orange-600 shadow-sm" : "text-slate-500"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-orange-50/70 p-3">
            <strong className="block text-xl text-orange-600">{plan.due.length}</strong>
            <span className="mt-0.5 block text-xs font-semibold text-slate-600">今日到期</span>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <strong className="block text-xl text-slate-800">{plan.todayEnrolled.length}</strong>
            <span className="mt-0.5 block text-xs font-semibold text-slate-600">今日新入池</span>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <strong className="block text-xl text-slate-800">{plan.scheduled.length}</strong>
            <span className="mt-0.5 block text-xs font-semibold text-slate-600">后续排期</span>
          </div>
        </div>

        {dueSources.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {dueSources.map(([label, count]) => (
              <span key={label} className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
                {label} · {count}
              </span>
            ))}
          </div>
        )}

        {(plan.due.length > 0 || plan.scheduled.length > 0) && (
          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>未来 7 天复习预告</span>
              <span className="font-normal text-slate-400">总计 {forecastDays.reduce((a, b) => a + b.count, 0)} 词</span>
            </div>
            <div className="mt-3 grid grid-cols-7 items-end gap-1.5" aria-label="未来 7 天到期复习数量">
              {forecastDays.map((day, idx) => (
                <div key={day.date} className="flex flex-col items-center gap-1" title={`${day.date}：${day.count} 词`}>
                  <span className="text-[11px] font-bold tabular-nums text-slate-600">{day.count}</span>
                  <div className="flex h-14 w-full items-end justify-center">
                    <div
                      className={`w-full max-w-7 rounded-t-md transition-all ${idx === 0 ? "bg-orange-500" : "bg-slate-300"}`}
                      style={{ height: `${day.count ? Math.max(12, Math.round((day.count / forecastMax) * 100)) : 4}%` }}
                    />
                  </div>
                  <span className={`text-[10px] font-semibold ${idx === 0 ? "text-orange-600" : "text-slate-400"}`}>{day.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm">
          <span className="flex items-center gap-2 font-bold text-slate-700">
            <Headphones className="h-4 w-4 text-orange-600" />
            盲听模式（隐藏拼写，听读音回忆词义）
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={blind}
            onChange={(e) => setBlind(e.target.checked)}
            className="h-4 w-4 accent-orange-500"
          />
        </label>

        {plan.due.length > 20 && (
          <fieldset className="mt-4">
            <legend className="mb-2 text-xs font-semibold text-slate-500">本轮词数</legend>
            <div className="grid grid-cols-3 gap-2">
              {[[20, "20 词"], [30, "30 词"], [0, `全部 ${plan.due.length} 词`]].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={batchLimit === value}
                  onClick={() => setBatchLimit(value)}
                  className={batchLimit === value ? base + "bg-orange-50 text-orange-700 ring-1 ring-orange-500" : secondary}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        </details>
        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {dueBatchSize > 0 && plan.todayViewed.length > 0 && (
            <button
              type="button"
              className={secondary + " w-full"}
              onClick={() => startFree([plan.todayViewed], 0, plan.todayViewed, "今日已看快速巩固")}
            >
              巩固今日已看 · {plan.todayViewed.length} 词
            </button>
          )}
          {freePool.length > 0 && (
            <button
              type="button"
              className={secondary + " w-full"}
              onClick={() => setFreeOpen((open) => !open)}
            >
              {freeOpen ? "收起自由抽查" : `自由抽查已浏览 · ${freePool.length} 词`}
            </button>
          )}
        </div>

        {plan.legacyOlder.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-sm">
            <div className="text-slate-700">
              <strong className="font-bold text-amber-800">发现 {plan.legacyOlder.length} 个 7 天前看过的历史词</strong>
              <p className="mt-0.5 text-xs text-slate-600">为避免一次复习过多，未自动纳入；需要的话可一键加入艾宾浩斯计划。</p>
            </div>
            <button
              type="button"
              className="rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700"
              onClick={() => {
                const count = onEnrollLegacy?.(plan.legacyOlder.map((word) => word.id)) || plan.legacyOlder.length;
                setLegacyNotice(`已将 ${count} 个历史词加入艾宾浩斯计划，可分批复习。`);
              }}
            >
              一键加入计划
            </button>
          </div>
        )}
        {legacyNotice && <p role="status" className="mt-2 text-xs font-semibold text-emerald-700">{legacyNotice}</p>}

        {freeOpen && freePool.length > 0 && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-xs leading-5 text-slate-500">自由抽查只看英文回想释义，不改变艾宾浩斯复习计划。</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[[false, "按词书顺序"], [true, "随机抽取"]].map(([value, label]) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={freeRandom === value}
                  onClick={() => setFreeRandom(value)}
                  className={freeRandom === value ? base + "bg-orange-50 text-orange-700 ring-1 ring-orange-500" : secondary}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {[[20, "20 词"], [30, "30 词"]].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={freeSize === value}
                  onClick={() => { setFreeSize(value); setFreeGroup(0); }}
                  className={freeSize === value ? base + "bg-orange-50 text-orange-700 ring-1 ring-orange-500" : secondary}
                >
                  {label}
                </button>
              ))}
            </div>
            {!freeRandom && freeCount > 1 && (
              <label className="mt-3 block text-xs font-semibold text-slate-600">
                选择分组
                <select className="mt-1.5 w-full rounded-lg bg-white p-2.5 text-sm" value={freeIndex} onChange={(e) => setFreeGroup(Number(e.target.value))}>
                  {Array.from({ length: freeCount }, (_, i) => (
                    <option key={i} value={i}>
                      第 {i + 1} 组 · {i * freeSize + 1}–{Math.min((i + 1) * freeSize, freePool.length)} 词
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              disabled={!freeAmount}
              className={primary + " mt-3 w-full"}
              onClick={() => startFree(reviewGroups(freePool, freeSize, freeRandom), freeIndex)}
            >
              开始自由抽查 · {freeAmount} 词
            </button>
          </div>
        )}

        {scheduledEntries.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-700">艾宾浩斯排期 · {plan.due.length + plan.scheduled.length} 词</h3>
              {plan.due.length + plan.scheduled.length > 30 && (
                <button type="button" className="text-xs font-bold text-orange-600" onClick={() => setShowAllPlan((v) => !v)}>
                  {showAllPlan ? "收起" : "查看全部"}
                </button>
              )}
            </div>
            <ul className="mt-3 divide-y divide-slate-100">
              {scheduledEntries.map((word) => {
                const card = state.cards[word.id];
                const isDue = !card || card.due <= now;
                const mastered = isMasteredCard(card);
                const statusLabel = isDue ? dueSourceLabel(state, word.id, now) : formatDueLabel(card, now);
                const stage = stageOf(card);
                return (
                  <li key={word.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <strong className="font-bold text-slate-900">{word.term}</strong>
                      <span className="ml-2 text-xs text-slate-400">
                        {mastered ? "已掌握" : `阶段 ${stage}/${EBBINGHAUS_INTERVAL_DAYS.length}`}
                      </span>
                    </div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      isDue ? "bg-orange-50 text-orange-700" : mastered ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                    }`}>
                      {statusLabel}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    );
  }

  if (run.mode === "curve") {
    const word = run.words[run.position];
    const currentCard = word ? (state.cards[word.id] ?? run.snapshots.get(word.id)) : null;
    const legacyDue = word ? run.legacyIds.has(word.id) : false;
    const sourceBadge = word ? (run.sourceLabels.get(word.id) || dueSourceLabel(state, word.id, now)) : "";

    return (
      <div className="text-center">
        {checkpoint}
        <div data-quiz-active="" className="flex items-center justify-between gap-2 text-sm text-slate-500">
          <span>艾宾浩斯复习 · {sourceBadge}</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-pressed={blind}
              onClick={() => setBlind((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-bold ${blind ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-600"}`}
            >
              <Headphones className="h-3.5 w-3.5" />{blind ? "盲听中" : "盲听"}
            </button>
            <button type="button" className="p-2" onClick={() => setRun(null)}>结束本轮</button>
          </div>
        </div>
        {word ? (
          <>
            <progress className="mt-3 w-full accent-orange-500" aria-label="本轮进度" value={run.position} max={run.words.length} />
            <div aria-live="polite">
              <p className="mt-4 text-sm text-slate-500">
                {run.position + 1} / {run.words.length} · 阶段 {stageOf(currentCard)}/{EBBINGHAUS_INTERVAL_DAYS.length}
              </p>
              {blind && !run.revealed ? (
                <div className="my-6 rounded-2xl border border-orange-100 bg-orange-50/50 px-4 py-7">
                  <Headphones className="mx-auto h-9 w-9 text-orange-500" />
                  <p className="mt-2 text-base font-bold text-slate-700">听读音回忆英文与释义</p>
                  <p className="mt-1 text-xs text-slate-400">翻卡后同时显示拼写与释义</p>
                </div>
              ) : (
                <h2 className="my-5 break-words font-serif text-4xl sm:text-5xl">{word.term}</h2>
              )}
              <button type="button" className={secondary} onClick={() => speakWord(word.term, accent)}>
                <Volume2 className="mr-2 inline h-4 w-4" />{blind && !run.revealed ? "重播读音" : "播放读音"}
              </button>
              {run.revealed && (
                <>
                  <p className="mt-6 whitespace-pre-line break-words text-left text-lg leading-relaxed">
                    <strong className="text-orange-600">{word.pos}</strong> {word.meaning || "暂无释义"}
                  </p>
                  <ReviewStudyAids word={word} stored={stored} open={aidOpen} onToggle={() => setAidOpen((v) => !v)} onOpenWord={onOpenWord} />
                </>
              )}
            </div>
            {run.revealed ? (
              <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {RATINGS.map(({ grade, key, label, tone }) => (
                  <button
                    key={grade}
                    type="button"
                    className={`${base} ${tone} flex flex-col items-center justify-center`}
                    onClick={() => rateCurve(grade)}
                  >
                    <span><kbd className="mr-1 hidden rounded bg-black/10 px-1 text-[11px] sm:inline">{key}</kbd>{label}</span>
                    <span className="mt-0.5 text-xs font-medium opacity-80">
                      {grade === 1 ? "明天 · 本轮重练" : formatNextInterval(currentCard, grade, now, { legacyDue })}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <button type="button" className={primary + " mt-8 w-full"} onClick={() => setRun({ ...run, revealed: true })}>
                {blind ? "显示单词与释义" : "查看释义"}
              </button>
            )}
            <p className="mt-4 hidden text-xs text-slate-400 sm:block">快捷键：空格 翻卡 · 1–4 评分 · R 播音 · B 盲听 · D 展开助记</p>
          </>
        ) : (
          <>
            <Finish><h2 className="my-5 text-2xl font-bold">本轮曲线复习完成</h2></Finish>
            <p className="text-sm text-slate-500">
              共评卡 {run.reviewed} 次 · 忘记重练 {run.forgot} 次 · 标记已掌握 {run.mastered} 词
            </p>
            <div className="mt-6 grid gap-3">
              {plan.due.length > 0 && (
                <button type="button" className={primary} onClick={() => startCurve(plan.due.slice(0, batchLimit === 0 ? plan.due.length : Math.min(batchLimit, plan.due.length)))}>
                  继续复习剩余到期词 · 还有 {plan.due.length} 词
                </button>
              )}
              <button type="button" className={secondary} onClick={() => setRun(null)}>返回复习概览</button>
              {support}
            </div>
          </>
        )}
      </div>
    );
  }

  const { groups, number, words, position, missed, revealed, label } = run;
  const word = words[position];
  return (
    <div className="text-center">
        {checkpoint}
      <div className="flex items-center justify-between gap-2 text-sm text-slate-500">
        <span>{label || `${freeRandom ? "随机" : "顺序"} · 第 ${number + 1} / ${groups.length} 组`}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={blind}
            onClick={() => setBlind((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-bold ${blind ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-600"}`}
          >
            <Headphones className="h-3.5 w-3.5" />{blind ? "盲听中" : "盲听"}
          </button>
          <button type="button" className="p-2" onClick={() => setRun(null)}>返回概览</button>
            {support}
        </div>
      </div>
      {word ? (
        <>
          <progress className="mt-3 w-full accent-orange-500" aria-label="本组进度" value={position} max={words.length} />
          <div aria-live="polite">
            <p className="mt-4 text-sm text-slate-500">{position + 1} / {words.length}</p>
            {blind && !revealed ? (
              <div className="my-6 rounded-2xl border border-orange-100 bg-orange-50/50 px-4 py-7">
                <Headphones className="mx-auto h-9 w-9 text-orange-500" />
                <p className="mt-2 text-base font-bold text-slate-700">听读音回忆英文与释义</p>
                <p className="mt-1 text-xs text-slate-400">翻卡后同时显示拼写与释义</p>
              </div>
            ) : (
              <h2 className="my-5 break-words font-serif text-4xl sm:text-5xl">{word.term}</h2>
            )}
            <button type="button" className={secondary} onClick={() => speakWord(word.term, accent)}>
              <Volume2 className="mr-2 inline h-4 w-4" />{blind && !revealed ? "重播读音" : "播放读音"}
            </button>
            {revealed && (
              <>
                <p className="mt-6 whitespace-pre-line break-words text-left text-lg leading-relaxed">
                  <strong className="text-orange-600">{word.pos}</strong> {word.meaning || "暂无释义"}
                </p>
                <ReviewStudyAids word={word} stored={stored} open={aidOpen} onToggle={() => setAidOpen((v) => !v)} onOpenWord={onOpenWord} />
              </>
            )}
          </div>
          {revealed ? (
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button type="button" className={secondary} onClick={() => rateFree(false)}><kbd className="mr-1 hidden rounded bg-black/10 px-1 text-[11px] sm:inline">1</kbd>没记住</button>
              <button type="button" className={primary} onClick={() => rateFree(true)}><kbd className="mr-1 hidden rounded bg-black/10 px-1 text-[11px] sm:inline">2</kbd>记住了</button>
            </div>
          ) : (
            <button type="button" className={primary + " mt-8 w-full"} onClick={() => setRun({ ...run, revealed: true })}>
              {blind ? "显示单词与释义" : "查看释义"}
            </button>
          )}
          <p className="mt-4 hidden text-xs text-slate-400 sm:block">快捷键：空格 翻卡 · 1 没记住 / 2 记住了 · R 播音 · B 盲听 · D 展开助记</p>
        </>
      ) : (
        <>
          <Finish><h2 className="my-5 text-2xl font-bold">记住了 {words.length - missed.length} / {words.length} 词</h2></Finish>
          <div className="grid gap-3">
            {!!missed.length && <button type="button" className={primary} onClick={() => startFree(groups, number, missed, label)}>再练没记住的 {missed.length} 词</button>}
            {number + 1 < groups.length && <button type="button" className={secondary} onClick={() => startFree(groups, number + 1)}>下一组 · {groups[number + 1].length} 词</button>}
            <button type="button" className={secondary} onClick={() => startFree(groups, number, groups[number], label)}>重练本组</button>
            {freeRandom && !label && <button type="button" className={secondary} onClick={() => startFree(reviewGroups(freePool, freeSize, true), 0)}>重新随机抽取</button>}
            <button type="button" className={secondary} onClick={() => setRun(null)}>返回概览</button>
          </div>
        </>
      )}
    </div>
  );
}
