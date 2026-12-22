import { useEffect, useMemo, useState } from "react";
import { Download, Trash2, Volume2 } from "lucide-react";
import { ReadingSwitch } from "./ReadingOptions.jsx";
import { cancelSpeech, speakWord } from "../../offlineTts.js";
import { clearTerms, publicTerms, savedTerms, saveTerms } from "../../services/offlineWords.js";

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
  async function update(clear) {
    setConfirm(false);
    setBusy(true);
    try {
      if (clear) {
        await clearTerms();
        setSaved([]);
        setMessage("已清理本机离线词表，学习记录已保留。");
      } else {
        setSaved(await saveTerms(words));
        setMessage("词表已保存。断网后重新打开首页即可搜索。");
      }
    } catch (error) {
      setMessage(error.name === "Error" ? error.message : "操作失败，请检查浏览器存储权限和可用空间。");
    } finally { setBusy(false); }
  }
  return <div className="voice-download">
    <div className="voice-line"><strong>离线发音</strong><small>本机已保存 {savedSet.size} 词</small></div>
    <p>{voices.length ? "已检测到本机" + (labels.join("、") || "英语语音") + "。离线时使用本机语音。" :
      "未检测到本机英语语音。请在系统语音设置中安装英语语音包后重开浏览器，否则断网时只能查词。"}</p>
    <p>下载的词表只包含匹配到的内置单词，不含录音。同一浏览器的使用者均可查看。</p>
    <div className="voice-filters">
      <select disabled={busy} aria-label="离线下载范围" value={scope} onChange={e => {setScope(e.target.value); setMessage(""); setConfirm(false);}}>
        <option value="chapter">本章 · {chapter?.title || "当前章节"}</option>
        <option value="book">整本 · {book.title}</option>
      </select>
    </div>
    <progress aria-label="离线词表进度" max={terms.length || 1} value={done}/>
    <div className="voice-line"><small>{terms.length ? done + " / " + terms.length + " 词" : "暂无匹配的内置单词"}</small></div>
    <div className="image-actions">
      <button className="primary" type="button" disabled={busy || !saved || done === terms.length} onClick={()=>update(false)}>
        <Download size={16}/>{terms.length && done === terms.length ? "已保存" : "一键下载词表"}</button>
      {savedSet.size > 0 && !confirm && <button type="button" disabled={busy} onClick={()=>setConfirm(true)}><Trash2 size={15}/>清理词表</button>}
    </div>
    {confirm && <div className="image-actions"><p>清除本机全部离线词表？学习记录会保留。</p>
      <button type="button" onClick={()=>update(true)}>确认清理</button><button type="button" onClick={()=>setConfirm(false)}>取消</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </div>;
}

export function PronunciationSettings({ preferences: prefs, set, book, word }) {
  const [opened, show] = useState(false);
  const preview = word?.term || "atmosphere";
  return <details className="voice-settings" onToggle={event => {
    show(event.currentTarget.open);
    if (!event.currentTarget.open) cancelSpeech();
  }}>
    <summary>单词发音设置 <small>{prefs.accent === "uk" ? "英音" : "美音"} · 浏览器</small></summary>
    {opened && <>
      <div className="reading-tones voice-accents">{[["us","美音"],["uk","英音"]].map(([id,label]) =>
        <button key={id} type="button" aria-pressed={prefs.accent === id} onClick={() => set("accent", id)}>{label}</button>)}</div>
      <p>单词和例句由浏览器朗读。可用口音取决于设备。</p>
      <label className="reading-option">单词语速<input type="range" aria-label="单词语速" min="0.6" max="1.6" step="0.1"
        value={prefs.wordRate} onChange={e=>set("wordRate", e.target.valueAsNumber)}/><output>{prefs.wordRate.toFixed(1)}×</output></label>
      <div className="voice-line"><span>连续朗读</span><div className="reading-tones">
        {[1,2,3].map(n => <button type="button" key={n} aria-pressed={prefs.wordRepeat === n} onClick={()=>set("wordRepeat",n)}>{n} 次</button>)}</div></div>
      <div className="image-actions"><button type="button" className="primary voice-preview" onClick={()=>speakWord(preview,prefs.accent)}>
        <Volume2 size={17}/>试听 · {preview}</button></div>
      <ReadingSwitch label="切词时自动发音" checked={prefs.wordAutoPlay} onChange={v=>set("wordAutoPlay",v)} />
      {prefs.wordAutoPlay && <ReadingSwitch label="专注模式切词时自动发音" checked={prefs.focusSpeech} onChange={v=>set("focusSpeech",v)} />}
      <OfflineWords book={book} word={word}/>
    </>}
  </details>;
}
