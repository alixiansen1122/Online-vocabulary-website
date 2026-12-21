import { resolveWordImagery } from "../../imagery.js";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Star, Volume2, X } from "lucide-react";
import { speakWord } from "../../offlineTts.js";
import SpellingPractice from "../../SpellingPractice.jsx";
import { termKey } from "../../wordFamilies.js";
import wordImageryPresets from "../../data/word-imagery.json";
import WordImageryCard from "../../WordImageryCard.jsx";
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
    <div className={className}>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <h2
              aria-hidden={meaningsHidden}
              style={{ visibility: meaningsHidden ? "hidden" : "visible" }}
              className="text-2xl font-bold text-orange-600 sm:text-4xl"
            >
              <SplitTerm word={word} />
            </h2>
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
        <div className="flex flex-row-reverse items-start justify-between gap-3 sm:flex-col sm:items-end">
          <div className="flex gap-1">
            <IconButton
              label={favorite ? "取消收藏" : "收藏到生词本"}
              className={favorite ? "text-orange-500" : "text-slate-500"}
              onClick={() => onToggleFavorite(word.id)}
            >
              <Star className={`h-5 w-5 sm:h-6 sm:w-6 ${favorite ? "fill-orange-400" : ""}`} />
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
          <div className="mt-4 text-lg leading-8 text-slate-950 sm:mt-6 sm:text-xl">
            <span className="font-semibold">{word.pos}</span> {word.meaning}
          </div>
          <WordImageryCard key={word.id}
            word={word}
            {...resolveWordImagery(word, imageries, wordImageryPresets)}
            onSave={(value) => onChangeImagery?.(word.id, value)}
          />
          <MemoryImageCard key={word.id + "-memory"}
            word={word}
            entry={memoryImages[termKey(word.term)] || memoryImages[word.id]}
          />
        </>
      )}

      <div className="reader-detail-tabs mt-4 flex gap-4 overflow-x-auto border-b border-slate-100 text-sm font-bold text-slate-400 sm:mt-6 sm:gap-6 sm:text-base">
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

export function DetailSheet({ word, favorite, accent, meaningsHidden, spellingSeparated, tab, note, imageries, onTabChange, onChangeNote, onChangeImagery, onClose, onToggleFavorite, onPlayExample, onSpellingAttempt, spellingRecord, favorites, onFamilyFavorite }) {
  const sheetRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  const isOpen = Boolean(word);
  useEffect(() => {
    if (!isOpen || window.matchMedia("(min-width: 1024px)").matches) return;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheetRef.current?.focus();
    const handleKey = (event) => {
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
          <button type="button" aria-label="关闭详情" className="absolute inset-0 bg-black/45" onClick={onClose} />
          <motion.section
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="单词详情"
            tabIndex={-1}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 280 }}
            className="reader-detail-sheet absolute inset-x-0 bottom-0 mx-auto max-h-[88vh] max-w-3xl overflow-hidden rounded-t-lg bg-white"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-4 py-1"><span className="text-sm font-bold">单词详情</span><IconButton label="关闭详情面板" onClick={onClose}><X className="h-5 w-5" /></IconButton></div>
            <DetailPane
              word={word}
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
              className="reader-detail-scroll min-h-0 overflow-auto px-4 pb-5 pt-4 sm:px-5 sm:pb-6 sm:pt-5"
            />
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
