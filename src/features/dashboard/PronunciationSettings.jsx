import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Pause, Trash2, Volume2 } from "lucide-react";
import { ReadingSwitch } from "./ReadingOptions.jsx";
import { cancelSpeech, speakWord } from "../../offlineTts.js";
import { cachedPaths, clearWordAudio, downloadClips, selectClips, wordLibrary } from "../../services/wordAudio.js";
import "./pronunciation.css";

const emptyWords = [];
const size = bytes => bytes < 1024 * 1024 ? Math.ceil(bytes / 1024) + " KB" : (bytes / 1048576).toFixed(1) + " MB";
const sizes = clips => size(clips.reduce((sum, clip) => sum + clip.size, 0));
const accents = [["us", "美音", "Heart"], ["uk", "英音", "Emma"]];

function OfflineVoices({ book, word, accent }) {
  const [index, setIndex] = useState(null);
  const [paths, setPaths] = useState(null);
  const [scope, setScope] = useState("chapter");
  const [both, setBoth] = useState(false);
  const [progress, setProgress] = useState(null);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(false);
  const task = useRef(null);
  useEffect(() => {
    let active = true;
    Promise.all([wordLibrary(), cachedPaths()]).then(([catalog, saved]) => {
      if (active) { setIndex(catalog); setPaths(saved); }
    }).catch(() => {
      if (active) setMessage("无法读取离线存储，请联网后在系统浏览器中重试。");
    });
    return () => { active = false; task.current?.abort(); };
  }, []);
  const chapter = book.chapters.find(c => c.id === word?.chapterId) ??
    book.chapters.find(c => c.words.some(w => w.id === word?.id)) ?? book.chapters[0];
  const words = scope === "chapter" ? chapter?.words ?? emptyWords : book.words;
  const clips = useMemo(() => index ? selectClips(index, words, both ? ["us", "uk"] : [accent]) : [], [index, words, both, accent]);
  const remaining = useMemo(() => clips.filter(clip => !paths?.has(clip.url)), [clips, paths]);
  const cached = useMemo(() => index && paths ? selectClips(index, Object.keys(index).map(term => ({term})), ["us","uk"]).filter(c => paths.has(c.url)) : [], [index, paths]);
  const done = clips.length - remaining.length;
  const busy = !!progress;
  async function download() {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setConfirm(false);
    setMessage("");
    setProgress({ completed: done, total: clips.length });
    try {
      const failed = await downloadClips(remaining, controller.signal, (total, errors) => {
        if (total % 5 === 0 || total === remaining.length) setProgress({ completed: done + total - errors, total: clips.length });
      });
      setMessage(controller.signal.aborted ? "已暂停，重新下载时会跳过已保存的录音。" :
        failed ? failed + " 段下载失败，可继续下载。" : "已下载，可在本机离线播放。");
    } catch (e) { setMessage(e.message || "下载中断，请稍后重试。"); }
    finally {
      await cachedPaths().then(setPaths).catch(() => setPaths(null));
      setProgress(null);
      task.current = null;
    }
  }
  async function clear() {
    setConfirm(false);
    try {
      await clearWordAudio();
      setPaths(new Set());
      setMessage("本机发音缓存已清理。");
    } catch { setMessage("清理失败，请检查浏览器存储权限。"); }
  }
  const uniqueCount = useMemo(() => new Set(words.map(w => w.term.trim().toLowerCase())).size, [words]);
  const missing = Math.max(0, uniqueCount - clips.length / (both ? 2 : 1));
  return <div className="voice-download">
    <div className="voice-line"><strong>离线发音</strong><small>{paths && "本机共 " + sizes(cached)}</small></div>
    <div className="voice-filters">
      <select disabled={busy} aria-label="离线下载范围" value={scope} onChange={e => {setScope(e.target.value); setMessage("");}}>
        <option value="chapter">本章 · {chapter?.title || "当前章节"}</option>
        <option value="book">整本 · {book.title}</option>
      </select>
      <select disabled={busy} aria-label="离线下载口音" value={both ? "both" : accent} onChange={e => {setBoth(e.target.value==="both"); setMessage("");}}>
        <option value={accent}>{accent === "uk" ? "英音 Emma" : "美音 Heart"}</option>
        <option value="both">英美双音</option>
      </select>
    </div>
    {paths && <><progress aria-label="音频下载进度" max={progress?.total || clips.length || 1} value={progress?.completed ?? done}/>
      <div className="voice-line"><small>{progress?.completed ?? done} / {progress?.total ?? clips.length} 段</small>
        {!busy && <small>{remaining.length ? "还需 " + sizes(remaining) : clips.length ? "已全部缓存" : "暂无匹配音频"}</small>}</div>
      {missing > 0 && <p>{missing} 个词暂无录音，使用浏览器朗读。</p>}
      <div className="image-actions">
        {busy ? <button type="button" onClick={() => task.current?.abort()}><Pause size={16}/>暂停下载</button> :
          <button className="primary" type="button" disabled={!remaining.length} onClick={download}><Download size={16}/>{done && remaining.length ? "继续下载" : "下载发音"}</button>}
        {!busy && cached.length > 0 && !confirm && <button type="button" onClick={()=>setConfirm(true)}><Trash2 size={15}/>清理缓存</button>}
      </div>
      {confirm && <div className="image-actions"><p>删除本机全部单词录音？学习记录会保留。</p>
        <button type="button" onClick={clear}>确认清理</button><button type="button" onClick={()=>setConfirm(false)}>取消</button></div>}
    </>}
    {message && <p role="status">{message}</p>}
    <p>录音保存在当前浏览器。断网后重新打开首页可搜索和试听，清除网站数据后需重新下载。</p>
  </div>;
}

export function PronunciationSettings({ preferences: prefs, set, book, word }) {
  const [opened, show] = useState(false);
  const kokoro = prefs.wordAudioSource !== "browser";
  const [preview, setPreview] = useState("atmosphere");
  useEffect(() => {
    if (!opened) return;
    wordLibrary().then(index => setPreview(word && Object.hasOwn(index, word.term.trim().toLowerCase()) ? word.term : "atmosphere")).catch(() => {});
  }, [opened, word]);
  return <details className="voice-settings" onToggle={event => {
    show(event.currentTarget.open);
    if (!event.currentTarget.open) cancelSpeech();
  }}>
    <summary>单词发音设置 <small>{prefs.accent === "uk" ? "英音" : "美音"} · {kokoro ? prefs.accent === "uk" ? "Emma" : "Heart" : "浏览器"}</small></summary>
    {opened && <>
      <div className="voice-line"><label htmlFor="voice-engine">发音方式</label>
        <select id="voice-engine" value={prefs.wordAudioSource} onChange={e => set("wordAudioSource", e.target.value)}>
          <option value="kokoro">Kokoro 高清录音</option><option value="browser">浏览器语音</option>
        </select>
      </div>
      <div className="reading-tones voice-accents">{accents.map(([id,label,name]) =>
        <button key={id} type="button" aria-pressed={prefs.accent === id} onClick={() => set("accent", id)}>{label}{kokoro && " · " + name}</button>)}</div>
      <p>{kokoro && "缺少录音时自动使用浏览器语音。"}例句始终由浏览器朗读。</p>
      <label className="reading-option">单词语速<input type="range" aria-label="单词语速" min="0.6" max="1.6" step="0.1"
        value={prefs.wordRate} onChange={e=>set("wordRate", e.target.valueAsNumber)}/><output>{prefs.wordRate.toFixed(1)}×</output></label>
      <div className="voice-line"><span>连续朗读</span><div className="reading-tones">
        {[1,2,3].map(n => <button type="button" key={n} aria-pressed={prefs.wordRepeat === n} onClick={()=>set("wordRepeat",n)}>{n} 次</button>)}</div></div>
      <div className="image-actions"><button type="button" className="primary voice-preview" onClick={()=>speakWord(preview,prefs.accent)}>
        <Volume2 size={17}/>试听 · {preview}</button></div>
      <ReadingSwitch label="切词时自动发音" checked={prefs.wordAutoPlay} onChange={v=>set("wordAutoPlay",v)} />
      {prefs.wordAutoPlay && <ReadingSwitch label="专注模式切词时自动发音" checked={prefs.focusSpeech} onChange={v=>set("focusSpeech",v)} />}
      {kokoro && <>
        <ReadingSwitch label="预加载当前词和下一词" checked={prefs.wordPreload} onChange={v=>set("wordPreload",v)} />
        <ReadingSwitch label="自动缓存单词录音" checked={prefs.wordCache} onChange={v=>set("wordCache",v)} />
        <OfflineVoices book={book} word={word} accent={prefs.accent}/>
      </>}
    </>}
  </details>;
}
