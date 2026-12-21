import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useVirtualizer } from "@tanstack/react-virtual";
import { ArrowLeft, BarChart3, BookOpen, CalendarDays, Eye, EyeOff, Palette, Search } from "lucide-react";
import { BACKGROUND_PRESETS, normalizeBackgroundColor, readerThemeStyle, VOICE_OPTIONS } from "../../core/readerSettings.js";
import { IconButton } from "../../shared/IconButton.jsx";
import { chapterLabel } from "../../core/vocabulary.js";
import { WordRow } from "./WordRow.jsx";

export function WordListPage({
  book,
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
  backgroundColor,
  onBackgroundColorChange,
  onOpenSearch,
  onOpenStats,
  onOpenDashboard,
  pendingScrollId,
  onPendingScrollHandled,
}) {
  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const chapters = book.chapters;
  const [chapterPickerOpen, setChapterPickerOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [colorDraft, setColorDraft] = useState(backgroundColor);
  const scrollParentRef = useRef(null);
  const listItems = useMemo(
    () =>
      chapters.flatMap((chapter, chapterIndex) => [
        { type: "chapter", key: `chapter-${chapter.id}`, chapter, chapterIndex },
        ...chapter.words.map((word, wordIndex) => ({
          type: "word",
          key: `word-${word.id}`,
          word,
          chapterId: chapter.id,
          chapterIndex,
          wordIndex,
          chapterTotal: chapter.words.length,
        })),
      ]),
    [chapters],
  );
  const listIndexes = useMemo(() => {
    const byWordId = new Map();
    const byChapterId = new Map();
    const chapterByWordId = new Map();
    const positionByWordId = new Map();
    listItems.forEach((item, index) => {
      if (item.type === "chapter") byChapterId.set(item.chapter.id, index);
      else {
        byWordId.set(item.word.id, index);
        chapterByWordId.set(item.word.id, item.chapterId);
        positionByWordId.set(item.word.id, {
          chapterNumber: item.chapterIndex + 1,
          wordNumber: item.wordIndex + 1,
          chapterTotal: item.chapterTotal,
        });
      }
    });
    return { byWordId, byChapterId, chapterByWordId, positionByWordId };
  }, [chapters, listItems]);
  const selectedChapterId = listIndexes.chapterByWordId.get(selectedId);
  const rowVirtualizer = useVirtualizer({
    count: listItems.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: (index) => {
      const item = listItems[index];
      if (item?.type === "chapter") return 44;
      return item?.word.id === selectedId ? 132 : 64;
    },
    getItemKey: (index) => listItems[index]?.key || index,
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

  useEffect(() => setColorDraft(backgroundColor), [backgroundColor]);

  const applyBackgroundColor = (value) => {
    const normalized = normalizeBackgroundColor(value);
    if (normalized !== String(value || "").trim().toUpperCase()) return false;
    setColorDraft(normalized);
    onBackgroundColorChange(normalized);
    return true;
  };

  useEffect(() => {
    if (!pendingScrollId) return undefined;
    const index = listIndexes.byWordId.get(pendingScrollId);
    const frame = requestAnimationFrame(() => {
      if (index !== undefined) rowVirtualizer.scrollToIndex(index, { align: "center" });
      onPendingScrollHandled();
    });
    return () => cancelAnimationFrame(frame);
  }, [listIndexes, onPendingScrollHandled, pendingScrollId, rowVirtualizer]);

  const jumpToChapter = (chapterId) => {
    setChapterPickerOpen(false);
    const index = listIndexes.byChapterId.get(chapterId);
    if (index !== undefined) rowVirtualizer.scrollToIndex(index, { align: "start", behavior: "smooth" });
  };

  return (
    <main className="reader-word-list flex h-screen min-h-0 flex-col bg-white text-slate-950">
      <header className="z-20 shrink-0 bg-white/95 backdrop-blur">
        <div className="reader-toolbar mx-auto flex h-14 max-w-3xl items-center justify-between px-3 sm:h-16 sm:px-4">
          <IconButton label="返回仪表盘" onClick={onOpenDashboard}>
            <ArrowLeft className="h-5 w-5 sm:h-6 sm:w-6" />
          </IconButton>
          <h1 className="min-w-0 truncate px-2 text-base font-bold sm:text-xl">{book.title}</h1>
          <div className="reader-toolbar-actions flex items-center gap-1">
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
                      transition={{ duration: 0.15 }}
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
            <IconButton label="搜索" onClick={onOpenSearch}>
              <Search className="h-5 w-5 sm:h-6 sm:w-6" />
            </IconButton>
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
                      transition={{ duration: 0.15 }}
                      className="theme-color-popover absolute right-0 top-11 z-40 w-72 rounded-xl border p-4 shadow-xl sm:top-12"
                    >
                      <p className="text-sm font-bold">背景颜色</p>
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        {BACKGROUND_PRESETS.map((preset) => (
                          <button
                            key={preset.value}
                            type="button"
                            onClick={() => applyBackgroundColor(preset.value)}
                            className={`rounded-lg border px-2 py-2 text-xs font-bold transition ${backgroundColor === preset.value ? "ring-2 ring-orange-500" : ""}`}
                            style={{ backgroundColor: preset.value, color: readerThemeStyle(preset.value)["--reader-text"], borderColor: backgroundColor === preset.value ? "#F97316" : "#CBD5E1" }}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <label className="mt-4 block text-xs font-bold" htmlFor="reader-background-hex">输入 HEX 色值</label>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          id="reader-background-hex"
                          type="color"
                          value={normalizeBackgroundColor(colorDraft)}
                          onChange={(event) => applyBackgroundColor(event.target.value)}
                          className="h-10 w-11 cursor-pointer rounded border bg-transparent p-1"
                          aria-label="选择背景颜色"
                        />
                        <input
                          type="text"
                          value={colorDraft}
                          onChange={(event) => {
                            const next = event.target.value.toUpperCase();
                            setColorDraft(next);
                            if (/^#[0-9A-F]{6}$/.test(next)) onBackgroundColorChange(next);
                          }}
                          onBlur={() => setColorDraft(backgroundColor)}
                          placeholder="#F3E8C8"
                          maxLength={7}
                          className="min-w-0 flex-1 rounded-lg border px-3 py-2 font-mono text-sm uppercase outline-none focus:border-orange-500"
                          aria-describedby="reader-background-hint"
                        />
                      </div>
                      <p id="reader-background-hint" className="mt-2 text-xs opacity-70">格式示例：#F3E8C8</p>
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
          </div>
        </div>

        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 pb-4 pt-1 sm:px-5 sm:pb-5">
          <span className="h-5 w-1.5 rounded-full bg-slate-300" />
          <span className="text-2xl font-bold sm:text-3xl">{book.total}词</span>
        </div>
      </header>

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
                      className="border-y border-slate-100 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-400 sm:px-5 sm:py-3 sm:text-base"
                    >
                      {chapterLabel(item.chapter, item.chapterIndex)}
                    </div>
                  ) : (
                    <WordRow
                      word={item.word}
                      selected={selectedId === item.word.id}
                      favorite={favoriteSet.has(item.word.id)}
                      meaningsHidden={meaningsHidden}
                      wordPosition={listIndexes.positionByWordId.get(item.word.id)}
                      showWordPosition={showWordPosition}
                      onToggleWordPosition={onToggleWordPosition}
                      accent={accent}
                      onSelect={onSelectWord}
                      onToggleFavorite={onToggleFavorite}
                      onOpenDetail={onOpenDetail}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {listItems.length === 0 && (
          <div className="px-4 py-12 text-center text-sm text-slate-400 sm:px-5 sm:py-16 sm:text-base">没有找到匹配的单词</div>
        )}
      </section>

      <nav className="reader-bottom-nav z-30 shrink-0 border-t border-slate-100 bg-white">
        <div className="mx-auto grid h-14 max-w-3xl grid-cols-3 sm:h-16">
          <button type="button" className="flex flex-col items-center justify-center gap-1 text-orange-600">
            <BookOpen className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="text-xs font-semibold">词汇</span>
          </button>
          <button
            type="button"
            onClick={onOpenStats}
            className="flex flex-col items-center justify-center gap-1 text-slate-500"
          >
            <CalendarDays className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="text-xs font-semibold">统计</span>
          </button>
          <button
            type="button"
            onClick={onOpenDashboard}
            className="flex flex-col items-center justify-center gap-1 text-slate-500"
          >
            <BarChart3 className="h-5 w-5 sm:h-6 sm:w-6" />
            <span className="text-xs font-semibold">仪表盘</span>
          </button>
        </div>
      </nav>
    </main>
  );
}
