import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Trash2, Volume2 } from "lucide-react";
import { ReadingSwitch } from "./ReadingOptions.jsx";
import { cancelSpeech, speakWord } from "../../offlineTts.js";
import { clearTerms, publicTerms, savedTerms, saveTerms } from "../../services/offlineWords.js";

import { clearRecordings, recordingStatus, planRecordings, saveRecordings, sourceKey } from "../../services/leda.js";
import "./pronunciation.css";

function OfflineWords({ book, word }) {
  const [scope, setScope] = useState("chapter");
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState("");
  const [voices, setVoices] = useState([]);
  useEffect(() => {
    const synth = window.speechSynthesis;
    const update = () => setVoices(synth?.getVoices().filter(v => v.localService && /^en([-_]|$)/i.test(v.lang)) ?? []);
    update();
    synth?.addEventListener("voiceschanged", update);
    window.addEventListener("focus", update);
    savedTerms().then(setSaved).catch(() => setMessage("无法读取离线词表，请检查浏览器存储权限。"));
    return () => {
      window.removeEventListener("focus", update);
      synth?.removeEventListener("voiceschanged", update);
    };
  }, []);
  const chapter = book.chapters.find(c => c.id === word?.chapterId) ??
    book.chapters.find(c => c.words.some(w => w.id === word?.id)) ?? book.chapters[0];
  const words = scope === "chapter" ? chapter?.words : book.words;
  const terms = useMemo(() => publicTerms(words || []), [words]);
  const savedSet = useMemo(() => new Set(saved), [saved]);
  const done = terms.filter(t => savedSet.has(t)).length;
  const has = region => voices.some(v => v.lang.toLowerCase().replace("_","-") === region);
  const labels = [has("en-us") && "美音", has("en-gb") && "英音"].filter(Boolean);
  const [download, setDownload] = useState("terms");
  const [packs, setPacks] = useState([]);
  const [status, setStatus] = useState(null);
  const task = useRef(null);
  const audio = download !== "terms";
  useEffect(() => {
    let live = true;
    const refresh = async () => {
      if (task.current) return;
      try {
        const list = audio ? await planRecordings(terms, download === "both" ? ["us","uk"] : [download]) : [];
        const current = await recordingStatus(list);
        if (!live || task.current) return;
        setPacks(list);
        setStatus(current);
      } catch { if (live) setMessage("无法读取录音缓存，请检查网络和浏览器存储权限。"); }
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => { live = false; window.removeEventListener("focus",refresh); };
  }, [audio,download,terms]);
  useEffect(() => () => task.current?.abort(), []);
  const total = packs.reduce((sum,p)=>sum+p.size,0);
  const progress = status?.count || 0;
  const complete = done === terms.length && (!audio || (status?.indexed && status.count === packs.length));
  const mb = bytes => (bytes/1e6).toFixed(2);
  function reset() {
    setPacks([]);
    setStatus(null);
    setMessage("");
    setConfirm(false);
  }
  async function update(clear) {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setConfirm(false);
    setMessage("");
    setBusy(clear || "save");
    try {
      if (clear === "selection") {
        await clearRecordings(packs);
        setMessage("已移除所选录音包，保留词表和学习记录。");
      } else if (clear) {
        await clearTerms();
        await clearRecordings();
        setSaved([]);
        setMessage("已清理本机离线词表和录音，学习记录已保留。");
      } else {
        setSaved(await saveTerms(words));
        if (audio) {
          await saveRecordings(packs,controller.signal,pack => {
            setStatus(old => {
              if (!old || old.saved.has(pack.url)) return old;
              return {...old, saved:new Set(old.saved).add(pack.url), count:old.count+1, bytes:old.bytes+pack.size};
            });
          });
          setMessage(controller.signal.aborted ? "已暂停。再次下载时会复用已保存的录音。" : "词表和录音已保存，断网后可在首页搜索、播放。");
        } else setMessage("词表已保存。断网后重新打开首页即可搜索。");
      }
    } catch (error) {
      setMessage((error.name === "Error" ? error.message : "操作失败，请检查网络和存储权限。") + (audio ? " 已缓存的录音会保留。" : ""));
    } finally {
      try {
        const current = await recordingStatus(packs);
        setStatus(current);
      } catch { setStatus(null); setMessage("无法核对录音缓存，请重新打开设置检查。"); }
      task.current = null;
      setBusy(false);
    }
  }
  const downloading = busy === "save" && audio;
  return <div className="voice-download">
    <div className="voice-line"><strong>离线发音</strong><small>本机已保存 {savedSet.size} 词</small></div>
    <p>{voices.length ? "已检测到本机" + (labels.join("、") || "英语语音") + "。" :
      "未检测到本机英语语音。可下载 Leda 录音，或在系统设置中安装英语语音包。"}</p>
    <div className="voice-filters">
      <select disabled={!!busy} aria-label="离线下载范围" value={scope} onChange={e=>{setScope(e.target.value); reset();}}>
        <option value="chapter">本章 · {chapter?.title || "当前章节"}</option>
        <option value="book">整本 · {book.title}</option>
      </select>
      <select disabled={!!busy} aria-label="离线内容" value={download} onChange={e=>{setDownload(e.target.value); reset();}}>
        <option value="terms">仅词表</option>
        <option value="uk">词表 + Leda 英音</option>
        <option value="us">词表 + Leda 美音</option>
        <option value="both">词表 + Leda 双音</option>
      </select>
    </div>
    <progress aria-label="离线词表进度" max={audio ? packs.length || 1 : terms.length || 1} value={audio ? progress : done}/>
    <div className="voice-line"><small>{terms.length ? done + " / " + terms.length + " 词" : "暂无匹配的内置单词"}</small>
      {audio && packs.length > 0 && <small>{progress} / {packs.length} 包 · 已缓存 {mb(status?.bytes || 0)} / {mb(total)} MB</small>}</div>
    <div className="image-actions">
      {downloading ? <button type="button" onClick={()=>task.current?.abort()}>暂停下载</button> :
        <button className="primary" type="button" disabled={!!busy || !saved || !terms.length || (audio && !packs.length) || complete}
          onClick={()=>update(false)}><Download size={16}/>{complete ? "已保存" : audio ? "下载词表和录音" : "一键下载词表"}</button>}
      {audio && progress > 0 && !confirm && <button type="button" disabled={!!busy} onClick={()=>setConfirm("selection")}>移除所选录音</button>}
      {(savedSet.size>0 || status?.any) && !confirm && <button type="button" disabled={!!busy} onClick={()=>setConfirm("all")}><Trash2 size={15}/>清理缓存</button>}
    </div>
    {confirm && <div className="image-actions"><p>{confirm === "selection" ? "移除当前范围和口音的录音包？共用同一包的其他章节可能需重新下载。词表和学习记录会保留。" : "清除本机全部离线词表和 Leda 录音？学习记录会保留。"}</p>
      <button type="button" onClick={()=>update(confirm)}>确认清理</button><button type="button" onClick={()=>setConfirm(false)}>取消</button>
    </div>}
    {message && <p role="status">{message}</p>}
    {audio && <p>新版采用 Gemini 3.8 Flash TTS。下载后更新所选录音，其他章节和口音可继续离线使用。</p>}
    <p>仅保存匹配的内置单词，同一浏览器的使用者均可查看。下载不会更改朗读来源。</p>
  </div>;
}

export function PronunciationSettings({ preferences: prefs, set, book, word }) {
  const [opened, show] = useState(false);
  const preview = word?.term || "atmosphere";
  return <details className="voice-settings" onToggle={event => {
    show(event.currentTarget.open);
    if (!event.currentTarget.open) cancelSpeech();
  }}>
    <summary>单词发音设置 <small>{prefs.accent === "uk" ? "英音" : "美音"} · {prefs[sourceKey(prefs.accent)] === "leda" ? "Leda" : "浏览器"}</small></summary>
    {opened && <>
      <div className="reading-tones voice-accents">{[["us","美音"],["uk","英音"]].map(([id,label]) =>
        <button key={id} type="button" aria-pressed={prefs.accent === id} onClick={() => set("accent", id)}>{label}</button>)}</div>
      <div className="voice-sources">
        {[["us","美音"],["uk","英音"]].map(([id,label]) =>
          <label key={id}>{label}来源
            <select value={prefs[sourceKey(id)]} onChange={e=>set(sourceKey(id), e.target.value)}>
              <option value="browser">浏览器朗读</option>
              <option value="leda">Gemini 3.8 · Leda 女声</option>
            </select>
          </label>)}
      </div>
      <p>上方切换当前口音，两种口音可分别设置。例句始终由浏览器朗读。</p>
      {prefs[sourceKey(prefs.accent)] === "leda" && <p>Leda 录音会自动缓存。没有录音或加载失败时，使用浏览器朗读。</p>}
      <label className="reading-option">单词语速<input type="range" aria-label="单词语速" min="0.6" max="1.6" step="0.1"
        value={prefs.wordRate} onChange={e=>set("wordRate", e.target.valueAsNumber)}/><output>{prefs.wordRate.toFixed(1)}×</output></label>
      <div className="voice-line"><span>连续朗读</span><div className="reading-tones">
        {[1,2,3,4,5].map(n => <button type="button" key={n} aria-pressed={prefs.wordRepeat === n} onClick={()=>set("wordRepeat",n)}>{n} 次</button>)}</div></div>
      <div className="image-actions"><button type="button" className="primary voice-preview" onClick={()=>speakWord(preview,prefs.accent,{source:prefs[sourceKey(prefs.accent)]})}>
        <Volume2 size={17}/>试听 · {preview}</button></div>
      <ReadingSwitch label="切词时自动发音" checked={prefs.wordAutoPlay} onChange={v=>set("wordAutoPlay",v)} />
      {prefs.wordAutoPlay && <ReadingSwitch label="专注模式切词时自动发音" checked={prefs.focusSpeech} onChange={v=>set("focusSpeech",v)} />}
      <OfflineWords book={book} word={word}/>
    </>}
  </details>;
}
