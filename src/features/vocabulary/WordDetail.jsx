import "../../wordFamily.css";
import { Imagery } from "./Imagery.jsx";
import { lazy, Suspense, useState, useEffect, useLayoutEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import ReaderMore from "../interface/ReaderMore.jsx";
import {useWordTransition} from "../interface/useTransitions.js";
import WordActions from "../interface/WordActions.jsx";
import {useInterface,pulse} from "../interface/preferences.js";
import { Scan, Minimize, ArrowLeft, ArrowRight, BookOpen, Eye, EyeOff, Keyboard, List, Star, Volume2 } from "lucide-react";
import { speakWord } from "../../offlineTts.js";
import SpellingPractice from "../../SpellingPractice.jsx";
import MemoryImageCard from "../../MemoryImageCard.jsx";
import SponsorButton from "./SponsorButton.jsx";
import { WordVoice } from "./WordVoice.jsx";
import { IconButton } from "../../shared/IconButton.jsx";
import { staticBilingualExamples } from "./examples.js";
import { morphologySplit, splitTerm, spellingPattern } from "../../core/terms.js";
import { SplitTerm } from "./Term.jsx";
import { DEFAULT_DETAIL_TAB, DETAIL_TABS, EXAMPLE_TAB, SPELLING_TAB } from "./tabs.js";
import { DetailContent } from "./DetailContent.jsx";

const WordTutor = lazy(()=>import("../agent/WordTutor.jsx"));
export function DetailPane({
  readerTools,
  word,
  memoryImage,
  favorite,
  accent,
  meaningsHidden,
  spellingSeparated,
  tab,
  note,
  imageries,
  onToggleMeanings,
  onTabChange,
  onChangeNote,
  onChangeImagery,
  onClose = undefined,
  onToggleFavorite,
  onPlayExample,
  onSpellingAttempt,
  spellingRecord,
  favorites,
  onFamilyFavorite,
  spellingEnabled = true,
  keyboardMode = "desktop",
  layoutId,
  className = "",
}) {
  const {level,prefs}=useInterface();
  const [tutor,setTutor]=useState(null);
  const term = word?.term;
  const scrollRef = useRef(null);
  const practiceRef = useRef(null);
  useWordTransition(scrollRef,word?.id,readerTools.bookId,readerTools.index,meaningsHidden,favorite);
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [word?.id]);
  useLayoutEffect(() => {
    if (tab === SPELLING_TAB) practiceRef.current?.scrollIntoView({ block: "nearest" });
  }, [tab, word?.id, meaningsHidden]);
  useEffect(() => {
    if (term) Imagery.preload(term);
  }, [term]);

  if (!word) {
    return (
      <div className="flex h-full min-h-80 items-center justify-center px-8 text-center text-slate-400">
        <div>
          <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-semibold">从左侧选择一个单词查看详情</p>
        </div>
      </div>
    );
  }

  const { position } = readerTools;
  const title = position?.title?.replace(/^Chapter\s+\d+\s*/i, "");
  const spelling = tab === SPELLING_TAB;
  const pattern = spellingPattern(word, spellingSeparated);
  const listen = () => {
    readerTools.onStudyWord?.(word.id);
    speakWord(word.term, accent);
  };
  const toggleLabel = meaningsHidden ? "显示释义" : "隐藏释义";
  const recall = meaningsHidden && tab === DEFAULT_DETAIL_TAB;
  const activeTab = tab === DEFAULT_DETAIL_TAB ? EXAMPLE_TAB : tab;
  const size = word.term.length > 15 ? "long" : word.term.length > 9 ? "medium" : "short";

  return (
    <div ref={scrollRef} className={className}>
      {tutor?.id===word.id && <Suspense fallback={<span>加载助手…</span>}>
        <WordTutor onUpgrade={()=>{setTutor(null);readerTools.learning.onStudio("support");}} sentence={tutor.sentence} word={word} record={spellingRecord} note={note} onChangeNote={onChangeNote}
          chat={()=>{setTutor(null);readerTools.learning.onChat(false,word.id);}} invoke={readerTools.user?.agent} close={()=>setTutor(null)}/>
      </Suspense>}
      <header className="field-heading" data-focus={readerTools.focusMode || undefined}>
        {onClose && <IconButton label="关闭详情面板" onClick={onClose}><List size={19} /></IconButton>}
        <div className="field-location" title={position?.title}>
          {position && <span>第 {position.chapterNumber} 章</span>}
          <strong>{title || word.source || "单词详情"}</strong>
        </div>
        {!readerTools.focusMode && <SponsorButton user={readerTools.user} access={readerTools.learning.access} go={readerTools.learning.onStudio} />}
        {readerTools.toggleFocus && <button type="button" className="field-visibility" data-reader-action="focus"
          aria-label={readerTools.focusMode ? "退出专注" : "专注模式"} title={"切换专注 · "+readerTools.hint("focus")} aria-pressed={readerTools.focusMode} onClick={readerTools.toggleFocus}>
          {readerTools.focusMode ? <Minimize size={17} /> : <Scan size={17} />}<span>{readerTools.focusMode ? "退出" : "专注"}</span>
        </button>}
        <button type="button" className="field-visibility" aria-label={toggleLabel} title={toggleLabel+" · "+readerTools.hint("meaning")} onClick={onToggleMeanings}>
          {meaningsHidden ? <Eye size={17} /> : <EyeOff size={17} />}<span>{toggleLabel}</span>
        </button>
        {!readerTools.focusMode && <ReaderMore key={word.id} tools={readerTools}/>}
        <IconButton label={favorite ? "取消收藏" : "收藏到"+(readerTools.learning?.favoriteBook?.title || "生词本")} onClick={() => onToggleFavorite(word.id)}>
          <Star size={19} className={favorite ? "reader-favorite field-star" : ""} />
        </IconButton>
      </header>
      {position && <progress className="chapter-meter" value={position.wordNumber} max={position.chapterTotal} aria-label="本章位置" />}

      <div className="reader-detail-header">
        <div className="field-entry">
          <div className="field-ordinal">
            {position && <span>{String(position.wordNumber).padStart(2, "0")} / {position.chapterTotal}</span>}
            {word.source && title && <small>{word.source}</small>}
            {!(spelling&&meaningsHidden)&&!readerTools.focusMode&&<WordActions key={word.id} word={word} tools={readerTools} tutor={()=>setTutor({id:word.id})}/>}

          </div>
          {!(spelling && meaningsHidden) && (
            <h2 key={word.id} data-length={size}>
              <button type="button" aria-label={word.term} title="点击朗读" onClick={listen}>
                <SplitTerm groups={pattern.groups} />
              </button>
            </h2>
          )}
          <WordVoice key={word.id+accent} word={word} accent={accent} readerTools={readerTools} hidden={spelling && meaningsHidden} />
          {meaningsHidden ? (
            <button type="button" title={"显示释义 · "+readerTools.hint("meaning")} className="field-reveal" onClick={onToggleMeanings}>查看释义</button>
          ) : (
            <button type="button" className="field-meaning" data-long={word.meaning?.length > 3 || word.term.length > 10 || undefined} title={"隐藏释义 · "+readerTools.hint("meaning")} onClick={onToggleMeanings}>
              {String(word.meaning || "").split(/\n+/).map((line,i) => {
                const match=line.match(/^((?:adj|adv|aux|conj|det|int|n|num|phr|pl|prep|pron|v|vi|vt)\.)\s*(.*)$/i);
                return <span key={i} className="block"><em>{match?.[1] || (!i && word.pos)}</em> {match?.[2] ?? line}</span>;
              })}
            </button>
          )}
        </div>
        {!meaningsHidden && prefs.mode!=="simple" && <MemoryImageCard tools={readerTools} key={word.id} word={word} image={memoryImage} />}
        {!meaningsHidden && prefs.mode!=="simple" && <div className="ux-imagery">
        <Imagery key={word.id} word={word} imageries={imageries} onSave={(value) => onChangeImagery?.(word.id, value)} />
        </div>}
      </div>

      <div className="reader-detail-tabs">
        {DETAIL_TABS.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={activeTab === item}
            onClick={(event) => {
              onTabChange(item);
              event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
          >
            {item === SPELLING_TAB && <Keyboard size={17} />}
            {item}
            {activeTab === item && <motion.span layoutId={level==="off"?undefined:layoutId} transition={{duration:level==="off"?0:.18,ease:"easeOut"}} />}
          </button>
        ))}
      </div>

      <div className="field-content">
        <div ref={practiceRef} hidden={!spelling} className="field-practice">
          <SpellingPractice
            key={word.id}
            word={word}
            pattern={pattern}
            accent={accent}
            keyboardMode={keyboardMode}
            enabled={spellingEnabled}
            autoNext={spellingEnabled && spelling ? readerTools.autoNext : undefined}
            onProgress={spelling ? undefined : () => onTabChange(SPELLING_TAB)}
            onAttempt={onSpellingAttempt}
            record={spellingRecord}
          />
        </div>
        {recall ? (
          <div className="field-recall">
            <h3>还记得这个词的意思吗？</h3>
            <RecallHints key={word.id} word={word} image={memoryImage} reveal={onToggleMeanings} />
            <button type="button" onClick={() => { listen(); onTabChange(SPELLING_TAB); }}><Keyboard size={17} />听音拼写</button>
            <button type="button" onClick={() => onTabChange(EXAMPLE_TAB)}>查看例句</button>
          </div>
        ) : (
          <DetailContent onExplain={import.meta.env.VITE_READER_COACH==="true" && readerTools.user?.agent ? sentence=>setTutor({id:word.id,sentence}):undefined} learning={readerTools.learning} tab={activeTab} word={word} accent={accent} note={note} onPlayExample={onPlayExample} onChangeNote={onChangeNote} favorites={favorites} onFamilyFavorite={onFamilyFavorite} />
        )}
      </div>
    </div>
  );
}

function RecallHints({ word, image, reveal }) {
  const [step, setStep] = useState(0);
  const parts = morphologySplit(word.term) || splitTerm(word);
  const example = staticBilingualExamples(word)[0]?.en;
  const clues = [
    parts?.length > 1 && ["构词提示", <p key="parts">{parts.join(" · ")}</p>],
    image.entry && ["记忆图", <img key="image" alt="联想提示" src={image.entry.src} onError={image.onError} />],
    example && ["英文例句", <p key="example" lang="en">{example}</p>],
  ].filter(Boolean);
  return <>
    <div className="recall-clues" aria-live="polite">{clues.slice(0, step).map(([, node]) => node)}</div>
    <button type="button" data-reader-action="hint" onClick={() => step < clues.length ? setStep(step + 1) : reveal()}>
      {step < clues.length ? "看" + clues[step][0] : "揭晓释义"}
    </button>
  </>;
}

export function DetailSheet({ readerTools, memoryImage, onToggleMeanings, onMove, canPrev, canNext, word, favorite, accent, meaningsHidden, spellingSeparated, tab, note, imageries, onTabChange, onChangeNote, onChangeImagery, onClose, onToggleFavorite, onPlayExample, onSpellingAttempt, spellingRecord, favorites, onFamilyFavorite }) {
  const reduceMotion = useReducedMotion();
  const { thumbAction, oneHanded } = readerTools.learning.stored;
  const {prefs}=useInterface();
  const sheetRef = useRef(null);
  const gesture = useRef(null);
  function confirmLeave() {
    return !sheetRef.current?.querySelector("[data-imagery-editor]") || window.confirm("联想内容尚未保存，确定放弃本次修改？");
  }
  function close() { if (confirmLeave()) onClose(); }
  function move(delta) {
    if ((delta > 0 ? canNext : canPrev) && confirmLeave()){pulse(prefs.haptic);onMove(delta);}
  }
  function startSwipe(event) {
    gesture.current = null;
    if (event.touches.length !== 1 || event.target.closest("button, a, input, select, textarea, [contenteditable], [role=dialog] [role=dialog], .reader-detail-tabs")) return;
    if (window.visualViewport?.scale > 1 || sheetRef.current?.querySelector("[data-imagery-editor], .field-practice:not([hidden]) [data-spelling-active], .rich-note-editor.fixed")) return;
    const touch = event.touches[0];
    const scroller = sheetRef.current.querySelector(".reader-detail-scroll");
    gesture.current = { x: touch.clientX, y: touch.clientY, at: event.timeStamp, top: scroller.scrollTop <= 0 };
  }
  function dragSwipe(event){
    const s=gesture.current;
    if(!s||event.touches.length!==1||!prefs.motion||reduceMotion)return;
    const x=event.touches[0].clientX-s.x,y=event.touches[0].clientY-s.y;
    if(Math.abs(x)>2*Math.abs(y)&&(readerTools.learning.stored.swipeWords||s.x<24)){
      sheetRef.current.style.setProperty("--ux-shift",Math.max(-55,Math.min(55,x*.35))+"px");
    }
  }
  function endSwipe(event) {
    sheetRef.current.style.removeProperty("--ux-shift");
    const start = gesture.current;
    gesture.current = null;
    if (!start || event.touches.length || event.timeStamp - start.at > 700 || window.getSelection()?.isCollapsed === false) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if(start.x<24&&dx>75&&dx>2*Math.abs(dy)){close();return;}
    if (readerTools.learning.stored.swipeWords && Math.abs(dx) > 65 && Math.abs(dx) > 2 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
    else if (start.top && dy > 95 && dy > 2 * Math.abs(dx)) close();
  }
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = close; });
  const isOpen = Boolean(word);
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && !window.matchMedia("(min-width: 820px)").matches);
  useEffect(() => {
    const screen = window.matchMedia("(min-width: 820px)");
    const change = () => setCompact(!screen.matches);
    screen.addEventListener("change", change);
    return () => screen.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (!isOpen || !compact) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheetRef.current?.focus();
    const handleKey = (event) => {
      if (event.defaultPrevented || sheetRef.current?.querySelector('[role="dialog"], .rich-note-editor.fixed')) return;
      if (event.key === "Escape") { event.preventDefault(); closeRef.current(); }
      if (event.key !== "Tab") return;
      const items = Array.from(sheetRef.current?.querySelectorAll('button, input, textarea, a[href], [tabindex="0"]') || []).filter((element) => !element.disabled && element.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (!first) { event.preventDefault(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === sheetRef.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === sheetRef.current)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKey);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [isOpen,compact]);
  return (
    <AnimatePresence>
      {word && (
        <motion.div className="mobile-word-overlay fixed inset-0 z-50 lg:hidden" transition={{duration:reduceMotion||!prefs.motion?0:.18}} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="关闭详情" className="absolute inset-0 bg-black/45" onClick={close} />
          <motion.section
            ref={sheetRef}
            onTouchStart={startSwipe}
            onTouchMove={dragSwipe}
            onTouchEnd={endSwipe}
            onTouchCancel={() => { gesture.current = null;sheetRef.current.style.removeProperty("--ux-shift"); }}
            role="dialog"
            aria-modal="true"
            aria-label="单词详情"
            tabIndex={-1}
            initial={{ y: reduceMotion || !prefs.motion ? 0 : "100%" }}
            animate={{ y: 0 }}
            exit={{ y: reduceMotion || !prefs.motion ? 0 : "100%" }}
            transition={reduceMotion||!prefs.motion?{duration:0}:{type:"spring",damping:28,stiffness:280}}
            className="reader-detail-sheet absolute inset-x-0 bottom-0 mx-auto max-h-[88vh] max-w-3xl overflow-hidden rounded-t-lg bg-white"
          >
            <DetailPane
              readerTools={readerTools}
              word={word}
              memoryImage={memoryImage}
              onToggleMeanings={onToggleMeanings}
              favorite={favorite}
              accent={accent}
              meaningsHidden={meaningsHidden}
              spellingSeparated={spellingSeparated}
              tab={tab}
              note={note}
              imageries={imageries}
              onTabChange={onTabChange}
              onChangeNote={onChangeNote}
              onChangeImagery={onChangeImagery}
              onClose={close}
              onToggleFavorite={onToggleFavorite}
              onPlayExample={onPlayExample}
              favorites={favorites}
              onFamilyFavorite={onFamilyFavorite}
              onSpellingAttempt={onSpellingAttempt}
              spellingRecord={spellingRecord}
              keyboardMode="mobile"
              layoutId="active-detail-tab-mobile"
              className="reader-detail-scroll min-h-0 flex-1 overflow-auto px-4 pb-5 pt-4 sm:px-5 sm:pb-6 sm:pt-5"
            />
            <nav className="reader-sheet-actions field-navigation" data-one-hand={oneHanded || undefined} aria-label="切换单词">
              <button type="button" aria-label="上一个" disabled={!canPrev} onClick={() => move(-1)}>
                <ArrowLeft size={17} />上一词
              </button>
              <button className="thumb-action" type="button" onClick={()=>{
                if (thumbAction==="meaning") onToggleMeanings();
                else if (thumbAction==="favorite") onToggleFavorite(word.id);
                else if (thumbAction==="compare") speakWord(word.term,"us",{compare:true});
                else speakWord(word.term,accent);
              }}>
                {thumbAction==="favorite" ? (favorite ? "取消收藏" : "收藏") : thumbAction==="meaning" ?
                  (meaningsHidden ? "释义" : "隐藏") : thumbAction==="compare" ? "英美对比" : <><Volume2 size={17}/>朗读</>}
              </button>
              <button type="button" disabled={!canNext} aria-label="下一个" onClick={() => move(1)}>
                下一词<ArrowRight size={17} />
              </button>
            </nav>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
