import {useInterface} from "../interface/preferences.js";
import SponsorButton from "./SponsorButton.jsx";
import { dotLevelOf, levelOf } from "../studio/learning.js";
import { isDueForReview, queue } from "../studio/schedule.js";
import { chinaDateKey } from "../../studyStats.js";
import { Sprout, ListChecks, Sparkles } from "lucide-react";
import { ReaderMark } from "../../shared/ReaderMark.jsx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useVirtualizer } from "@tanstack/react-virtual";
import { RotateCcw, ArrowLeftRight, Star, Settings, BookOpen, CalendarDays, Eye, EyeOff, Palette, Search } from "lucide-react";
import { BackgroundPalette } from "./BackgroundPalette.jsx";
import { VOICE_OPTIONS } from "../../core/readerSettings.js";
import { IconButton } from "../../shared/IconButton.jsx";
import { chapterLabel, FAVORITES_BOOK_ID } from "../../core/vocabulary.js";
import { WordRow } from "./WordRow.jsx";

export function WordListPage({
  book,
  listIndexes, stored, onStudio, onChat, onQuick, wordBooks, supportUser, access,
  onOpenFavorites, favoriteBook,
  nextBook,
  onSwitchBook,
  selectedId,
  favorites,
  meaningsHidden,
  showWordPosition,
  accent,
  onToggleWordPosition,
  onSelectWord,
  onToggleFavorite,
  onOpenDetail,
  onToggleMeanings,
  onToggleAccent,
  backgroundColor, savedColors, onRemoveColor,
  onBackgroundColorChange,
  onOpenSearch,
  onOpenStats, onReview, syncMessage, syncStatus, onRetry,
  onOpenDashboard,
  pendingScrollId,
  onPendingScrollHandled,
}) {
  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const MobileAction={stats:CalendarDays,home:Sprout,reading:BookOpen,quiz:ListChecks}[stored.mobileAction] || CalendarDays;
  const chapters = book.chapters;
  const [chapterPickerOpen, setChapterPickerOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [filter, setFilter] = useState("all");
  const {level:motionLevel}=useInterface();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const id = window.setInterval(refresh, 60000);
    const onVisible = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  const dueCount = useMemo(() => queue(book.words, stored, now).due.length, [book.words, stored, now]);
  const todayKey = chinaDateKey(now);
  const isUnseen = useCallback((wordId) => (
    stored.dailyDot
      ? !(stored.viewed?.[wordId] && chinaDateKey(stored.viewed[wordId]) === todayKey)
      : levelOf(stored, wordId) === 0
  ), [stored, todayKey]);
  const filterCounts = useMemo(() => {
    let unseen = 0;
    let fav = 0;
    for (const w of book.words) {
      if (isUnseen(w.id)) unseen += 1;
      if (favoriteSet.has(w.id)) fav += 1;
    }
    return { all: book.words.length, unseen, due: dueCount, favorite: fav };
  }, [book.words, dueCount, favoriteSet, isUnseen]);
  const activeIndexes = useMemo(() => {
    if (filter === "all") return listIndexes;
    const items = [];
    const byWordId = new Map();
    const byChapterId = new Map();
    let pendingChapter = null;
    for (const entry of listIndexes.items) {
      if (entry.type === "chapter") {
        pendingChapter = entry;
        continue;
      }
      const id = entry.word.id;
      const keep = filter === "unseen" ? isUnseen(id)
        : filter === "due" ? isDueForReview(stored, id, now)
        : favoriteSet.has(id);
      if (!keep) continue;
      if (pendingChapter) {
        byChapterId.set(pendingChapter.chapter.id, items.length);
        items.push(pendingChapter);
        pendingChapter = null;
      }
      byWordId.set(id, items.length);
      items.push(entry);
    }
    return { items, byWordId, byChapterId };
  }, [favoriteSet, filter, isUnseen, listIndexes, now, stored]);
  const scrollParentRef = useRef(null);
  const listItems = activeIndexes.items;
  const selectedChapterId = listItems[activeIndexes.byWordId.get(selectedId)]?.chapterId;
  // A new key function invalidates the virtualizer's measurement cache.
  const getItemKey = useCallback(index => listItems[index]?.key || index, [listItems]);
  const rowVirtualizer = useVirtualizer({
    count: listItems.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: (index) => {
      const item = listItems[index];
      if (item?.type === "chapter") return 44;
      return item?.word.id === selectedId ? 150 : 50;
    },
    getItemKey,
    overscan: 12,
  });

  useEffect(() => {
    if (!chapterPickerOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setChapterPickerOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [chapterPickerOpen]);

  useEffect(() => {
    if (!colorPickerOpen) return;
    const close = event => {
      if (event.key === "Escape" && !event.defaultPrevented) setColorPickerOpen(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [colorPickerOpen]);

  // On mount, book change or initial hydration, bring an off-screen bookmark
  // into the virtualized window. Manual clicks keep their scroll position.
  useEffect(() => {
    const index = activeIndexes.byWordId.get(pendingScrollId || selectedId);
    if (index === undefined && !pendingScrollId) return;
    const frame = requestAnimationFrame(() => {
      if (index !== undefined) rowVirtualizer.scrollToIndex(index, { align: pendingScrollId ? "center" : "auto" });
      if (pendingScrollId) onPendingScrollHandled();
    });
    return () => cancelAnimationFrame(frame);
  }, [activeIndexes, onPendingScrollHandled, pendingScrollId, rowVirtualizer, selectedId]);

  const jumpToChapter = (chapterId) => {
    setChapterPickerOpen(false);
    const index = activeIndexes.byChapterId.get(chapterId);
    if (index !== undefined) rowVirtualizer.scrollToIndex(index, { align: "start", behavior: "smooth" });
  };

  return (
    <main className="reader-word-list flex h-screen min-h-0 flex-col text-slate-950">
      <header className="reader-toolbar">
        <div className="field-brand">
          <button type="button" aria-label="返回设置" title="返回设置" onClick={onOpenDashboard}>
            <ReaderMark />
          </button>
          <h1 className="min-w-0 truncate" title={book.title}>{book.title}</h1>
          <span>{book.total.toLocaleString()} 词</span>
          <button type="button" title="学习中心" aria-label="学习中心" className="studio-entry" onClick={() => onStudio()}><Sprout size={17} aria-hidden="true"/>学习中心</button>
          <button type="button" className="reader-sync" data-status={syncStatus} aria-label={syncMessage} title={syncMessage}
            onClick={syncStatus === "error" || syncStatus === "offline" ? onRetry : onOpenDashboard}>
            {syncStatus === "error" || syncStatus === "offline" ? "重试" : syncStatus === "saved" ? (syncMessage?.includes("本机") ? "本机" : "已同步") : "同步中"}
          </button>
          <button type="button" className="grid shrink-0 place-items-center lg:hidden" aria-label={`切换到${nextBook.title}`} title={`切换到「${nextBook.title}」`} onClick={onSwitchBook}>
            <ArrowLeftRight size={18} />
          </button>
        </div>
        <div className="support-search">
          <button type="button" aria-label="搜索" title="搜索单词 · Ctrl / ⌘ + K 全站搜索" className="field-search" onClick={onOpenSearch}>
          <Search size={16} /> 搜索单词或释义
        </button>
            {import.meta.env.VITE_READER_COACH==="true"&&<button type="button" aria-label="打开 AI 自习室" title="AI 自习室" className="chat-entry" onClick={()=>onChat(true)}><Sparkles size={16}/>AI</button>}
            <SponsorButton user={supportUser} access={access} go={onStudio} />
        </div>
        <div className="reader-toolbar-actions">
          <div className="relative">
            <IconButton
              label="跳转章节"
              aria-haspopup="menu"
              aria-expanded={chapterPickerOpen}
              aria-controls="chapter-jump-menu"
              onClick={() => setChapterPickerOpen((open) => !open)}
              className={chapterPickerOpen ? "bg-orange-50 text-orange-600" : ""}
            >
              <BookOpen className="h-5 w-5 sm:h-6 sm:w-6" />
            </IconButton>
            <AnimatePresence>
              {chapterPickerOpen && (
                <>
                  <button
                    type="button"
                    aria-label="关闭章节菜单"
                    className="fixed inset-0 z-30 cursor-default"
                    onClick={() => setChapterPickerOpen(false)}
                  />
                  <motion.div
                    id="chapter-jump-menu"
                    role="menu"
                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: motionLevel==="off"?0:0.15 }}
                    className="absolute right-0 top-11 z-40 max-h-[min(70vh,34rem)] w-72 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl sm:top-12 sm:w-80"
                  >
                    <div className="px-2 pb-2 pt-1 text-xs font-bold tracking-wide text-slate-400">跳转到章节</div>
                    {chapters.map((chapter, chapterIndex) => {
                      const firstWord = chapter.words[0]?.term || "";
                      const lastWord = chapter.words.at(-1)?.term || "";
                      const active = chapter.id === selectedChapterId;
                      return (
                        <button
                          key={chapter.id}
                          type="button"
                          role="menuitem"
                          onClick={() => jumpToChapter(chapter.id)}
                          className={`mb-1 w-full rounded-lg px-3 py-2.5 text-left transition last:mb-0 ${
                            active ? "bg-orange-50 text-orange-700" : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span className="flex items-center justify-between gap-3">
                            <span className="truncate text-sm font-extrabold sm:text-base">{chapter.title || `Chapter ${chapterIndex + 1}`}</span>
                            <span className="shrink-0 text-xs font-bold text-slate-400">{chapter.words.length}词</span>
                          </span>
                          {firstWord && lastWord && (
                            <span className="mt-1 block truncate text-xs font-semibold text-slate-400">
                              {firstWord} — {lastWord}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
          <IconButton label={meaningsHidden ? "显示释义" : "隐藏释义"} onClick={onToggleMeanings}>
            {meaningsHidden ? <Eye className="h-5 w-5 sm:h-6 sm:w-6" /> : <EyeOff className="h-5 w-5 sm:h-6 sm:w-6" />}
          </IconButton>
          <div className="relative">
            <IconButton
              label="更改背景颜色"
              aria-haspopup="dialog"
              aria-expanded={colorPickerOpen}
              onClick={() => setColorPickerOpen((open) => !open)}
              className={colorPickerOpen ? "bg-orange-50 text-orange-600" : ""}
            >
              <Palette className="h-5 w-5 sm:h-6 sm:w-6" />
            </IconButton>
            <AnimatePresence>
              {colorPickerOpen && (
                <>
                  <button type="button" aria-label="关闭背景颜色设置" className="fixed inset-0 z-30 cursor-default" onClick={() => setColorPickerOpen(false)} />
                  <motion.div
                    role="dialog"
                    aria-label="背景颜色设置"
                    initial={{ opacity: 0, y: -8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: motionLevel==="off"?0:0.15 }}
                    className="theme-color-popover absolute right-0 top-11 z-40 w-72 rounded-xl border p-4 shadow-xl sm:top-12"
                  >
                    <BackgroundPalette
                      color={backgroundColor} savedColors={savedColors}
                      onChange={onBackgroundColorChange} onRemove={onRemoveColor}
                    />
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
          <button
            type="button"
            aria-label="切换英美发音"
            title="切换英美发音"
            onClick={onToggleAccent}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-orange-600 transition hover:bg-orange-50 active:scale-95 sm:h-10 sm:w-10 sm:text-base"
          >
            {VOICE_OPTIONS[accent]?.label || VOICE_OPTIONS.us.label}
          </button>
          <button type="button" className="field-favorites" title={favoriteBook.title} onClick={book.id === favoriteBook.id ? onOpenDashboard : onOpenFavorites}>
            {book.id === favoriteBook.id ? <><BookOpen size={16} />切换词书</> : <><Star size={16} />{favoriteBook.id === FAVORITES_BOOK_ID ? "生词本" : <span className="max-w-16 truncate">{favoriteBook.title}</span>}</>}
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-3xl shrink-0 items-center gap-1.5 overflow-x-auto px-3 pb-2 pt-0.5 text-xs sm:px-5" role="tablist" aria-label="词表筛选">
        {[
          ["all", "全部", filterCounts.all],
          ["unseen", stored.dailyDot ? "今日未看" : "未学习", filterCounts.unseen],
          ["due", "待复习", filterCounts.due],
          ["favorite", "已收藏", filterCounts.favorite],
        ].map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={`shrink-0 rounded-full px-3 py-1 font-bold transition ${
              filter === key
                ? "bg-orange-500 text-white shadow-sm"
                : "bg-black/5 text-slate-600 hover:bg-black/10"
            }`}
          >
            {label} <span className="opacity-75">{count}</span>
          </button>
        ))}
      </div>

      <section ref={scrollParentRef} className="reader-word-scroll mx-auto min-h-0 w-full max-w-3xl flex-1 overflow-y-auto">
        {listItems.length > 0 && (
          <div className="relative w-full" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const item = listItems[virtualRow.index];
              return (
                <div
                  key={item.key}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  className="absolute left-0 top-0 w-full"
                  style={{ transform: `translateY(${virtualRow.start}px)` }}
                >
                  {item.type === "chapter" ? (
                    <div
                      id={`chapter-section-${item.chapter.id}`}
                      className="field-chapter"
                    >
                      {chapterLabel(item.chapter, item.chapterIndex)}
                    </div>
                  ) : (
                    <WordRow onQuick={onQuick} wordBooks={wordBooks} favoriteTitle={favoriteBook.title} level={dotLevelOf(stored, item.word.id, now)}
                      word={item.word}
                      selected={selectedId === item.word.id}
                      favorite={favoriteSet.has(item.word.id)}
                      meaningsHidden={meaningsHidden}
                      wordPosition={item.position}
                      showWordPosition={showWordPosition}
                      onToggleWordPosition={onToggleWordPosition}
                      accent={accent}
                      onSelect={onSelectWord}
                      onToggleFavorite={onToggleFavorite}
                      onToggleMeanings={onToggleMeanings}
                      onOpenDetail={onOpenDetail}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {listItems.length === 0 && (
          <div className="px-4 py-12 text-center text-sm text-slate-400 sm:px-5 sm:py-16 sm:text-base">
            {filter === "all" ? (book.emptyText || "没有找到匹配的单词") : (
              <div>
                <p>当前筛选下暂无单词</p>
                <button type="button" onClick={() => setFilter("all")} className="mt-3 rounded-lg bg-orange-50 px-3.5 py-2 text-xs font-bold text-orange-700 hover:bg-orange-100">显示全部单词</button>
              </div>
            )}
          </div>
        )}
      </section>

      <nav className="reader-bottom-nav z-30 shrink-0 border-t border-slate-100">
        <div className={"mx-auto grid h-14 max-w-3xl sm:h-16 "+(import.meta.env.VITE_READER_COACH==="true"?"grid-cols-5":"grid-cols-4")}>
          <button type="button" onClick={() => rowVirtualizer.scrollToIndex(activeIndexes.byWordId.get(selectedId) ?? 0, { align: "center" })} className="flex flex-col items-center justify-center gap-1 text-orange-600">
            <BookOpen className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="text-xs font-semibold">词汇</span>
          </button>
          <button
            type="button"
            onClick={onReview} className="flex flex-col items-center justify-center gap-1 text-xs font-semibold text-slate-500" aria-label={dueCount ? `今日复习，${dueCount} 词到期` : "今日复习"}>
            <RotateCcw className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="inline-flex items-center gap-1">复习{dueCount > 0 && <b className="rounded-full bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{dueCount > 99 ? "99+" : dueCount}</b>}</span>
          </button>
          <button type="button"
            onClick={stored.mobileAction === "stats" ? onOpenStats : () => onStudio(stored.mobileAction)}
            className="flex flex-col items-center justify-center gap-1 text-slate-500"
          >
            <MobileAction className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="text-xs font-semibold">{{stats:"统计",home:"学习",reading:"阅读",quiz:"测验"}[stored.mobileAction]}</span>
          </button>
          {import.meta.env.VITE_READER_COACH==="true"&&<button type="button" className="flex flex-col items-center justify-center gap-1 text-slate-500" onClick={()=>onChat(true)}><Sparkles size={20}/><span className="text-xs font-semibold">自习室</span></button>}
          <button
            type="button"
            onClick={onOpenDashboard}
            className="flex flex-col items-center justify-center gap-1 text-slate-500"
          >
            <Settings className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="text-xs font-semibold">设置</span>
          </button>
        </div>
      </nav>
    </main>
  );
}
