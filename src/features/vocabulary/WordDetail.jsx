import "../../wordFamily.css";
import { Imagery } from "./Imagery.jsx";
import { useEffect, useLayoutEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BookOpen, ChevronLeft, ChevronRight, Eye, Star, Volume2, X } from "lucide-react";
import { speakWord } from "../../offlineTts.js";
import SpellingPractice from "../../SpellingPractice.jsx";
import { termKey } from "../../wordFamilies.js";
import MemoryImageCard from "../../MemoryImageCard.jsx";
import memoryImages from "../../data/memory-images.json";
import { VOICE_OPTIONS } from "../../core/readerSettings.js";
import { IconButton } from "../../shared/IconButton.jsx";
import { phoneticFor } from "../../core/vocabulary.js";
import { spellingPattern } from "../../core/terms.js";
import { SplitTerm } from "./Term.jsx";
import { DETAIL_TABS } from "./tabs.js";
import { DetailContent } from "./DetailContent.jsx";

export function DetailPane({
  word,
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
  showClose = false,
  keyboardMode = "desktop",
  layoutId,
  className = "",
}) {
  const term = word?.term;
  const scrollRef = useRef(null);
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [word?.id]);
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

  return (
    <div ref={scrollRef} className={className}>
      <div className="reader-detail-header grid gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,50%)] sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {meaningsHidden ? (
              <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-orange-50 px-3 text-sm font-bold text-orange-700" onClick={onToggleMeanings}>
                <Eye className="h-4 w-4" />查看释义
              </button>
            ) : (
              <h2 className="min-w-0 text-2xl font-bold text-orange-600 sm:text-3xl 2xl:text-4xl">
                <button type="button" className="max-w-full text-left" title="点击朗读" onClick={() => speakWord(word.term, accent)}>
                  <SplitTerm word={word} />
                </button>
              </h2>
            )}
            <span className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-400 sm:text-sm">{word.source}</span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-3 sm:gap-3">
            <button
              type="button"
              onClick={() => speakWord(word.term, accent)}
              className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-600 sm:text-sm"
            >
              <span>{VOICE_OPTIONS[accent]?.label || VOICE_OPTIONS.us.label}</span>
              <Volume2 className="h-4 w-4" />
            </button>
            {phoneticFor(word, accent) && <span className="text-sm text-slate-600 sm:text-lg">{phoneticFor(word, accent)}</span>}
          </div>
        </div>
        <div className="flex min-w-0 flex-row-reverse items-start justify-between gap-2 xl:flex-col xl:items-end">
          <div className="flex gap-1">
            <IconButton
              label={favorite ? "取消收藏" : "收藏到生词本"}
              className={favorite ? "text-orange-500" : "text-slate-500"}
              onClick={() => onToggleFavorite(word.id)}
            >
              <Star className={`h-5 w-5 sm:h-6 sm:w-6 ${favorite ? "reader-favorite fill-orange-400" : ""}`} />
            </IconButton>
            {showClose && (
              <IconButton label="关闭" onClick={onClose}>
                <X className="h-6 w-6" />
              </IconButton>
            )}
          </div>
          <SpellingPractice key={word.id} word={word} pattern={spellingPattern(word, spellingSeparated)} accent={accent} keyboardMode={keyboardMode} enabled={spellingEnabled} onAttempt={onSpellingAttempt} record={spellingRecord} />
        </div>
      </div>

      {!meaningsHidden && (
        <>
          <button type="button" title="点击隐藏释义" onClick={onToggleMeanings} className="mt-3 block w-full text-left text-lg leading-8 text-slate-950 sm:mt-4 sm:text-xl">
            <span className="font-semibold">{word.pos}</span> {word.meaning}
          </button>
          <Imagery key={word.id}
            word={word}
            imageries={imageries}
            onSave={(value) => onChangeImagery?.(word.id, value)}
          />
          <MemoryImageCard key={word.id + "-memory"}
            word={word}
            entry={memoryImages[termKey(word.term)] || memoryImages[word.id]}
          />
        </>
      )}

      <div className="reader-detail-tabs sticky top-0 z-10 mt-4 bg-white pt-2 flex gap-4 overflow-x-auto border-b border-slate-100 text-sm font-bold text-slate-400 sm:mt-6 sm:gap-6 sm:text-base">
        {DETAIL_TABS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={(event) => { onTabChange(item); event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" }); }}
            className={`relative shrink-0 pb-2.5 sm:pb-3 ${tab === item ? "text-slate-950" : ""}`}
          >
            {item}
            {tab === item && (
              <motion.span
                layoutId={layoutId}
                className="absolute bottom-0 left-1/2 h-1 w-6 -translate-x-1/2 rounded-full bg-orange-500"
              />
            )}
          </button>
        ))}
      </div>

      <div className="pt-4 sm:pt-6">
        <DetailContent tab={tab} word={word} accent={accent} note={note} onPlayExample={onPlayExample} onChangeNote={onChangeNote} favorites={favorites} onFamilyFavorite={onFamilyFavorite} />
      </div>
    </div>
  );
}

export function DetailSheet({ onToggleMeanings, onMove, canPrev, canNext, word, favorite, accent, meaningsHidden, spellingSeparated, tab, note, imageries, onTabChange, onChangeNote, onChangeImagery, onClose, onToggleFavorite, onPlayExample, onSpellingAttempt, spellingRecord, favorites, onFamilyFavorite }) {
  const reduceMotion = useReducedMotion();
  const sheetRef = useRef(null);
  const gesture = useRef(null);
  function confirmLeave() {
    return !sheetRef.current?.querySelector("[data-imagery-editor]") || window.confirm("联想内容尚未保存，确定放弃本次修改？");
  }
  function close() { if (confirmLeave()) onClose(); }
  function move(delta) {
    if ((delta > 0 ? canNext : canPrev) && confirmLeave()) onMove(delta);
  }
  function startSwipe(event) {
    gesture.current = null;
    if (event.touches.length !== 1 || event.target.closest("button, a, input, select, textarea, [contenteditable], [role=dialog] [role=dialog], .reader-detail-tabs")) return;
    if (window.visualViewport?.scale > 1 || sheetRef.current?.querySelector("[data-imagery-editor], [data-spelling-active], .rich-note-editor.fixed")) return;
    const touch = event.touches[0];
    const scroller = sheetRef.current.querySelector(".reader-detail-scroll");
    gesture.current = { x: touch.clientX, y: touch.clientY, at: event.timeStamp, top: scroller.scrollTop <= 0 };
  }
  function endSwipe(event) {
    const start = gesture.current;
    gesture.current = null;
    if (!start || event.touches.length || event.timeStamp - start.at > 700 || window.getSelection()?.isCollapsed === false) return;
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 65 && Math.abs(dx) > 2 * Math.abs(dy)) move(dx < 0 ? 1 : -1);
    else if (start.top && dy > 95 && dy > 2 * Math.abs(dx)) close();
  }
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = close; });
  const isOpen = Boolean(word);
  useEffect(() => {
    if (!isOpen || window.matchMedia("(min-width: 1024px)").matches) return;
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
  }, [isOpen]);
  return (
    <AnimatePresence>
      {word && (
        <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="关闭详情" className="absolute inset-0 bg-black/45" onClick={close} />
          <motion.section
            ref={sheetRef}
            onTouchStart={startSwipe}
            onTouchEnd={endSwipe}
            onTouchCancel={() => { gesture.current = null; }}
            role="dialog"
            aria-modal="true"
            aria-label="单词详情"
            tabIndex={-1}
            initial={{ y: reduceMotion ? 0 : "100%" }}
            animate={{ y: 0 }}
            exit={{ y: reduceMotion ? 0 : "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            className="reader-detail-sheet absolute inset-x-0 bottom-0 mx-auto max-h-[88vh] max-w-3xl overflow-hidden rounded-t-lg bg-white"
          >
            <div className="relative flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-1">
              <span aria-hidden="true" className="absolute left-1/2 top-1.5 h-1 w-9 -translate-x-1/2 rounded-full bg-slate-300" />
              <span className="text-sm font-bold">单词详情</span>
              <IconButton label="关闭详情面板" onClick={close}><X className="h-5 w-5" /></IconButton>
            </div>
            <DetailPane
              word={word}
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
              onClose={onClose}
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
            <div className="reader-sheet-actions grid shrink-0 grid-cols-3 gap-2 border-t border-slate-100 bg-white px-3 pt-2 text-sm font-bold">
              <button type="button" disabled={!canPrev} onClick={() => move(-1)} className="flex min-h-11 items-center justify-center gap-1 rounded-lg bg-slate-50 disabled:opacity-40">
                <ChevronLeft className="h-4 w-4" />上一个
              </button>
              <button type="button" onClick={onToggleMeanings} className="min-h-11 rounded-lg bg-orange-50 text-orange-700">{meaningsHidden ? "显示释义" : "隐藏释义"}</button>
              <button type="button" disabled={!canNext} onClick={() => move(1)} className="flex min-h-11 items-center justify-center gap-1 rounded-lg bg-slate-50 disabled:opacity-40">
                下一个<ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
