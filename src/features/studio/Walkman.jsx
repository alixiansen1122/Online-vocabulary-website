import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eye, EyeOff, Headphones, Pause, Play, Repeat, Shuffle, SkipBack, SkipForward } from "lucide-react";
import { cancelSpeech, speakChinese, speakWord } from "../../offlineTts.js";
import { phoneticFor } from "../../core/vocabulary.js";
import { shuffle } from "./learning.js";

export function Walkman({ book, stored, due, todayViewed, wordById, open }) {
  const [source, setSource] = useState(() => (due.length ? "due" : todayViewed.length ? "today" : "viewed"));
  const [accent, setAccent] = useState(() => stored.accent || "us");
  const [repeatCount, setRepeatCount] = useState(2);
  const [pauseMs, setPauseMs] = useState(1500);
  const [readMeaning, setReadMeaning] = useState(true);
  const [rate, setRate] = useState(1);
  const [loop, setLoop] = useState(true);
  const [shuffled, setShuffled] = useState(false);
  const [blindText, setBlindText] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState("idle"); // idle | english | pause | chinese
  const [shuffleSeed, setShuffleSeed] = useState(0);

  const baseList = useMemo(() => {
    if (source === "due") return due;
    if (source === "today") return todayViewed;
    if (source === "favorites") return stored.favorites.map((id) => wordById.get(id)).filter(Boolean);
    if (source === "viewed") return book.words.filter((w) => stored.viewed[w.id]);
    if (source.startsWith("chapter:")) {
      const ch = book.chapters[Number(source.slice(8))];
      return ch ? ch.words : [];
    }
    return book.words;
  }, [book.chapters, book.words, due, source, stored.favorites, stored.viewed, todayViewed, wordById]);

  const playlist = useMemo(() => {
    void shuffleSeed;
    return shuffled ? shuffle(baseList) : baseList;
  }, [baseList, shuffled, shuffleSeed]);

  const safeIndex = playlist.length ? Math.min(index, playlist.length - 1) : 0;
  const current = playlist[safeIndex] || null;
  const timerRef = useRef(null);

  const stopAll = useCallback(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
    cancelSpeech();
  }, []);

  useEffect(() => () => stopAll(), [stopAll]);

  const step = useCallback((delta) => {
    if (!playlist.length) return;
    stopAll();
    setIndex((prev) => {
      const next = prev + delta;
      if (next < 0) return loop ? playlist.length - 1 : 0;
      if (next >= playlist.length) {
        if (loop) return 0;
        setPlaying(false);
        return playlist.length - 1;
      }
      return next;
    });
  }, [loop, playlist.length, stopAll]);

  useEffect(() => {
    if (!playing || !current) return undefined;
    let alive = true;
    const goNext = () => {
      if (!alive) return;
      if (safeIndex + 1 >= playlist.length && !loop) {
        setPlaying(false);
        setPhase("idle");
        return;
      }
      setIndex((prev) => (prev + 1 >= playlist.length ? 0 : prev + 1));
    };

    const startTimer = window.setTimeout(() => {
      if (!alive) return;
      setPhase("english");
      speakWord(current.term, accent, {
        repeat: repeatCount,
        rate,
        onDone: () => {
          if (!alive) return;
          setPhase("pause");
          timerRef.current = window.setTimeout(() => {
            if (!alive) return;
            if (readMeaning && current.meaning) {
              setPhase("chinese");
              speakChinese(current.meaning, Math.min(1.3, rate + 0.05), () => {
                if (!alive) return;
                timerRef.current = window.setTimeout(goNext, 700);
              });
            } else {
              goNext();
            }
          }, pauseMs);
        },
      });
    }, 60);

    return () => {
      alive = false;
      window.clearTimeout(startTimer);
      stopAll();
    };
  }, [accent, current, loop, pauseMs, playing, playlist.length, rate, readMeaning, repeatCount, safeIndex, stopAll]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !current) return undefined;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: current.term,
        artist: blindText ? "盲听磨耳朵中" : (current.meaning || book.title),
        album: "雅思词汇真经 · 随身听",
      });
      navigator.mediaSession.playbackState = playing ? "playing" : "paused";
      navigator.mediaSession.setActionHandler("play", () => setPlaying(true));
      navigator.mediaSession.setActionHandler("pause", () => { stopAll(); setPlaying(false); setPhase("idle"); });
      navigator.mediaSession.setActionHandler("previoustrack", () => step(-1));
      navigator.mediaSession.setActionHandler("nexttrack", () => step(1));
    } catch { /* MediaSession optional on older browsers */ }
    return () => {
      try {
        for (const action of ["play", "pause", "previoustrack", "nexttrack"]) {
          navigator.mediaSession.setActionHandler(action, null);
        }
      } catch { /* ignore */ }
    };
  }, [blindText, book.title, current, playing, step, stopAll]);

  function togglePlay() {
    if (!playlist.length) return;
    if (playing) {
      stopAll();
      setPlaying(false);
      setPhase("idle");
    } else {
      setPlaying(true);
    }
  }

  return (
    <section>
      <div className="studio-row">
        <h2><Headphones size={20} style={{ display: "inline", marginRight: 6 }} />随身听 · 磨耳朵</h2>
        <small>自动连播 Leda 真人发音，支持锁屏切词与蓝牙耳机控制</small>
      </div>

      <div className="studio-row">
        <label>
          播放列表{" "}
          <select value={source} onChange={(e) => { stopAll(); setPlaying(false); setPhase("idle"); setIndex(0); setSource(e.target.value); }}>
            <option value="due">今日到期复习（{due.length} 词）</option>
            <option value="today">今日已看（{todayViewed.length} 词）</option>
            <option value="viewed">本书已浏览（{book.words.filter((w) => stored.viewed[w.id]).length} 词）</option>
            <option value="favorites">生词本（{stored.favorites.length} 词）</option>
            <option value="book">整本词书（{book.words.length} 词）</option>
            {book.chapters.map((ch, i) => (
              <option key={ch.id} value={`chapter:${i}`}>{ch.title}（{ch.words.length} 词）</option>
            ))}
          </select>
        </label>
        <label>
          发音{" "}
          <select value={accent} onChange={(e) => setAccent(e.target.value)}>
            <option value="us">美音</option>
            <option value="uk">英音</option>
          </select>
        </label>
        <label>
          英文遍数{" "}
          <select value={repeatCount} onChange={(e) => setRepeatCount(Number(e.target.value))}>
            <option value={1}>1 遍</option>
            <option value={2}>2 遍</option>
            <option value={3}>3 遍</option>
          </select>
        </label>
        <label>
          回忆停顿{" "}
          <select value={pauseMs} onChange={(e) => setPauseMs(Number(e.target.value))}>
            <option value={800}>0.8 秒</option>
            <option value={1500}>1.5 秒</option>
            <option value={2500}>2.5 秒</option>
          </select>
        </label>
        <label>
          语速{" "}
          <select value={rate} onChange={(e) => setRate(Number(e.target.value))}>
            <option value={0.8}>0.8×</option>
            <option value={1}>1.0×</option>
            <option value={1.2}>1.2×</option>
          </select>
        </label>
      </div>

      <div className="studio-row">
        <label><input type="checkbox" checked={readMeaning} onChange={(e) => setReadMeaning(e.target.checked)} /> 停顿后朗读中文释义</label>
        <button type="button" aria-pressed={loop} onClick={() => setLoop((v) => !v)}><Repeat size={15} /> {loop ? "列表循环" : "播完停止"}</button>
        <button type="button" aria-pressed={shuffled} onClick={() => { setShuffled((v) => !v); setShuffleSeed((s) => s + 1); setIndex(0); }}><Shuffle size={15} /> {shuffled ? "随机播放" : "顺序播放"}</button>
        <button type="button" aria-pressed={blindText} onClick={() => setBlindText((v) => !v)}>{blindText ? <EyeOff size={15} /> : <Eye size={15} />} {blindText ? "纯盲听中" : "隐藏文字"}</button>
      </div>

      {current ? (
        <div className="studio-hero" style={{ textAlign: "center", borderRadius: 16, marginTop: "1rem" }}>
          <small>
            {safeIndex + 1} / {playlist.length}
            {playing && ` · ${phase === "english" ? "正在朗读英文…" : phase === "pause" ? "停顿回忆中…" : phase === "chinese" ? "朗读中文释义…" : "准备播放…"}`}
          </small>
          <progress style={{ margin: "0.75rem auto" }} value={safeIndex + 1} max={playlist.length} aria-label="播放进度" />
          {blindText ? (
            <div style={{ paddingBlock: "1.4rem" }}>
              <Headphones size={34} style={{ margin: "0 auto", opacity: 0.7 }} />
              <p><small>盲听模式已开启，闭眼跟读回忆释义</small></p>
            </div>
          ) : (
            <>
              <h2>{current.term}</h2>
              <p><small>{phoneticFor(current, accent)}</small></p>
              <p>{current.pos} {current.meaning}</p>
            </>
          )}
          <div className="studio-row" style={{ justifyContent: "center", marginTop: "1rem" }}>
            <button type="button" aria-label="上一词" onClick={() => step(-1)}><SkipBack size={18} /> 上一词</button>
            <button type="button" className="primary" onClick={togglePlay}>
              {playing ? <><Pause size={18} /> 暂停</> : <><Play size={18} /> 开始播放</>}
            </button>
            <button type="button" aria-label="下一词" onClick={() => step(1)}>下一词 <SkipForward size={18} /></button>
            {!blindText && open && <button type="button" onClick={() => { stopAll(); setPlaying(false); setPhase("idle"); open(current.id); }}>词条详情</button>}
          </div>
        </div>
      ) : (
        <p>当前列表暂无单词，请切换其他播放来源或先去词书里点开几个词。</p>
      )}

      {playlist.length > 0 && (
        <details style={{ marginTop: "1rem" }}>
          <summary>播放队列 · {playlist.length} 词（点击任意词跳转播放）</summary>
          <div className="studio-row" style={{ marginTop: ".6rem" }}>
            {playlist.slice(0, 80).map((w, i) => (
              <button
                key={`${w.id}-${i}`}
                type="button"
                aria-pressed={i === safeIndex}
                onClick={() => { stopAll(); setIndex(i); setPlaying(true); }}
              >
                {i + 1}. {blindText ? `第 ${i + 1} 词` : w.term}
              </button>
            ))}
          </div>
          {playlist.length > 80 && <small>队列较长，仅展示前 80 词，完整列表会自动连续播放。</small>}
        </details>
      )}
    </section>
  );
}
