import { PronunciationSettings } from "./PronunciationSettings.jsx";
import { NotebookSettings } from "./NotebookSettings.jsx";
import { lazy, Suspense, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, BookOpen, CalendarDays, HardDrive, Cloud, CloudOff, FileUp, Image as ImageIcon, Keyboard, LoaderCircle, LogOut, RefreshCw, RotateCcw, Star, Volume2 } from "lucide-react";
import { ReadingOptions, ReadingSwitch } from "./ReadingOptions.jsx";
import BackupCard from "./BackupCard.jsx";
import AppInstallCard from "../../AppInstallCard.jsx";
import { hasScheduledSpellingReview, needsSpellingReview } from "../../spellingRecords.js";
import { queue as reviewQueue } from "../studio/schedule.js";
import { MIN_SENTENCE_RATE, MAX_SENTENCE_RATE, SHORTCUT_ACTIONS, BLOCKED_SHORTCUT_KEYS, canonicalShortcutKey, shortcutKeyLabel } from "../../core/readerSettings.js";
import { IconButton } from "../../shared/IconButton.jsx";
import { MAIN_BOOK_ID, FAVORITES_BOOK_ID, chapterLabel } from "../../core/vocabulary.js";

const CoachCard = lazy(() => import("../agent/CoachCard.jsx"));

export function DashboardPage({
  onCoachAttempt, onCoachEdit,
  preferences, onPreference, onStudio, onCreateNotebook, selectedWord,
  local,
  installation,
  favorites,
  viewed,
  wordBooks,
  activeBook,
  onBack,
  onOpenWord,
  onChangeBook,
  quickBook,
  nextBook,
  onChangeQuickBook,
  onImportBook,
  onExportData,
  onImportData,
  sentenceRate,
  onChangeSentenceRate,
  shortcutKeys,
  expandMemoryImages,
  onToggleMemoryImages,
  onChangeShortcut,
  onResetShortcuts,
  currentUser,
  signOutPath,
  syncStatus,
  syncMessage,
  onRetrySync,
  spellingRecords,
  onReviewSpelling,
  onOpenStats,
}) {
  const [bookChooserOpen, setBookChooserOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMessage, setImportMessage] = useState("");
  const [recordingShortcut, setRecordingShortcut] = useState(null);
  const [shortcutMessage, setShortcutMessage] = useState("");
  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const ebbinghausDueCount = useMemo(() => reviewQueue(activeBook.words, { viewed, cards: preferences.cards || {}, ebbinghausSince: preferences.ebbinghausSince || 0 }).due.length, [activeBook.words, preferences.cards, preferences.ebbinghausSince, viewed]);
  const reviewCount = activeBook.words.filter((word) => needsSpellingReview(spellingRecords[word.id])).length;
  const scheduledReviewCount = activeBook.words.filter((word) => hasScheduledSpellingReview(spellingRecords[word.id]) && !needsSpellingReview(spellingRecords[word.id])).length;
  const mistakeCount = activeBook.words.filter((word) => spellingRecords[word.id]?.errors > 0).length;
  const activeViewedCount = activeBook.words.filter((word) => viewed[word.id]).length;
  const progress = activeBook.total > 0 ? Math.round((activeViewedCount / activeBook.total) * 100) : 0;
  const listWords = activeBook.id === FAVORITES_BOOK_ID ? activeBook.words : activeBook.words.slice(0, 30);

  const handleShortcutKeyDown = (actionId, event) => {
    if (recordingShortcut !== actionId) return;
    event.preventDefault();
    event.stopPropagation();

    if (event.key === "Escape") {
      setRecordingShortcut(null);
      setShortcutMessage("已取消设置");
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      setShortcutMessage("请直接按一个按键，不要组合 Ctrl、Alt 或 Command");
      return;
    }

    const key = canonicalShortcutKey(event.key);
    if (!key || BLOCKED_SHORTCUT_KEYS.has(key)) {
      setShortcutMessage("这个按键不能用作快捷键，请换一个");
      return;
    }
    const duplicate = SHORTCUT_ACTIONS.find((action) => action.id !== actionId && shortcutKeys[action.id] === key);
    if (duplicate) {
      setShortcutMessage(`${shortcutKeyLabel(key)} 已用于“${duplicate.label}”`);
      return;
    }

    onChangeShortcut(actionId, key);
    setRecordingShortcut(null);
    setShortcutMessage(`“${SHORTCUT_ACTIONS.find((action) => action.id === actionId)?.label}”已改为 ${shortcutKeyLabel(key)}`);
  };

  return (
    <main className="field-dashboard min-h-screen bg-slate-50 pb-8 text-slate-950 lg:h-screen lg:min-h-0 lg:overflow-y-auto">
      <header className="sticky top-0 z-20 bg-slate-50/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-3 sm:h-16 sm:px-4">
          <IconButton label="返回词汇" onClick={onBack}>
            <ArrowLeft className="h-5 w-5 sm:h-6 sm:w-6" />
          </IconButton>
          <h1 className="text-lg font-bold sm:text-xl">设置</h1>
          <div className="h-9 w-9 sm:h-10 sm:w-10" />
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-4 sm:px-5">
        <SettingsIndex onStudio={onStudio} />
        {(import.meta.env.VITE_READER_COACH === "true" || new URLSearchParams(window.location.search).get("coach") === "1") &&
          <Suspense fallback={<p>正在打开学习教练…</p>}>
            <CoachCard onUpgrade={()=>onStudio("support")} key={JSON.stringify([currentUser?.userId, activeBook.id])}
              user={currentUser} book={activeBook} books={wordBooks} local={local} preferences={preferences}
              onAttempt={onCoachAttempt} edit={onCoachEdit} onOpenWord={onOpenWord} />
          </Suspense>}
        <div data-settings="账号与数据 云同步 备份 恢复 登录 密码 导入 导出 存储 安装 App">
        <details open className="mb-3 rounded-lg bg-white shadow-sm">
          <summary className="cursor-pointer px-4 py-3 font-bold">账号与数据 · {local.cloud ? "云同步" : "本机学习"}</summary>
        <div className="mb-2 rounded-lg border-t border-slate-100 bg-white px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                syncStatus === "offline" || syncStatus === "error"
                  ? "bg-amber-50 text-amber-600"
                  : "bg-emerald-50 text-emerald-600"
              }`}>
                {!local.cloud ? <HardDrive className="h-5 w-5" /> : syncStatus === "loading" || syncStatus === "syncing" ? (
                  <LoaderCircle className="h-5 w-5 animate-spin" />
                ) : syncStatus === "offline" || syncStatus === "error" ? (
                  <CloudOff className="h-5 w-5" />
                ) : (
                  <Cloud className="h-5 w-5" />
                )}
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-base font-bold sm:text-lg">{!local.cloud ? "本机学习" : currentUser?.displayName || "学习账号"}</h2>
                <p className="truncate text-xs font-semibold text-slate-400 sm:text-sm">{local.cloud && currentUser?.email}</p>
                <p className={`mt-1 text-xs font-bold ${
                  syncStatus === "offline" || syncStatus === "error" ? "text-amber-600" : "text-emerald-600"
                }`} aria-live="polite">
                  {syncMessage}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {(syncStatus === "offline" || syncStatus === "error") && (
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200 sm:text-sm"
                >
                  <RefreshCw className="h-4 w-4" />
                  重试
                </button>
              )}
              {currentUser?.showLogin && <button type="button" onClick={currentUser.showLogin} className="rounded-md bg-slate-950 px-3 py-2 text-sm font-bold text-white">{currentUser.loginLabel || "账号登录"}</button>}
              {currentUser?.managePassword && <button type="button" onClick={currentUser.managePassword} className="rounded-md bg-slate-100 px-3 py-2 text-sm font-bold">设置密码</button>}
              {local.cloud && <a
                href={signOutPath}
                onClick={async event => {
                  if (!currentUser?.signOut) return;
                  event.preventDefault();
                  try {
                    if (!await local.finish() && !window.confirm("还有记录未同步。请在同一浏览器重新登录此账号继续同步。确认退出？")) return;
                    await currentUser.signOut();
                  } catch (error) { window.alert("退出未完成，请重试。" + error.message); }
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-950 px-3 py-2 text-xs font-bold text-white transition hover:bg-slate-800 sm:text-sm"
              >
                <LogOut className="h-4 w-4" />
                退出
              </a>}
            </div>
          </div>
        </div>
        {currentUser?.admin && currentUser.Usage && <currentUser.Usage />}
        <BackupCard local={local} onExportData={onExportData} onImportData={onImportData} />
        </details>
        <details className="mb-4 rounded-lg border border-slate-100 bg-white shadow-sm">
          <summary className="cursor-pointer px-4 py-3.5 text-base font-bold sm:px-5">安装 App</summary>
          <AppInstallCard installation={installation} localOnly={!local.cloud} />
        </details>
        </div>
        <div data-settings="词书管理 章节进度 统计 复习 释义复习 已浏览 词条 词汇 生词本 导入 收藏 例句词 换书">
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold leading-tight sm:text-3xl">正在学习</h2>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 py-2 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-100">
              <FileUp className="h-4 w-4" />
              导入词书
              <input
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="hidden"
                disabled={importing}
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  setImporting(true);
                  setImportMessage("正在导入...");
                  try {
                    const book = await onImportBook(file);
                    setImportMessage(`已导入 ${book.parsedTotal || book.declaredTotal} 词`);
                  } catch (error) {
                    setImportMessage(error instanceof Error ? error.message : "导入失败");
                  } finally {
                    setImporting(false);
                  }
                }}
              />
            </label>
            <button
              type="button"
              onClick={() => setBookChooserOpen((open) => !open)}
              className="rounded-full bg-orange-50 px-3 py-2 text-sm font-bold text-orange-600 transition hover:bg-orange-100 sm:px-4"
            >
              换本词书
            </button>
          </div>
        </div>
        {importMessage && <div className="mt-3 text-sm font-semibold text-slate-500">{importMessage}</div>}

        <AnimatePresence initial={false}>
          {bookChooserOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mt-4 grid grid-cols-1 gap-2 rounded-lg bg-white p-2 shadow-sm"
            >
              {wordBooks.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => {
                    onChangeBook(book.id);
                    setBookChooserOpen(false);
                  }}
                  className={`flex items-center justify-between rounded-md px-3 py-3 text-left text-sm font-bold sm:px-4 sm:py-4 sm:text-base transition ${
                    activeBook.id === book.id ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span>{book.title}</span>
                  <span className={activeBook.id === book.id ? "text-white/70" : "text-slate-400"}>{book.total}词</span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="field-book mt-3 rounded-lg bg-white p-4 shadow-sm sm:mt-4 sm:p-6">
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-400 sm:text-sm">当前词书</div>
              <div className="mt-1.5 text-xl font-bold leading-tight sm:text-2xl">{activeBook.title}</div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-orange-600 sm:text-3xl">{progress}%</div>
              <div className="mt-1 text-xs font-semibold text-slate-400 sm:text-sm">已查看</div>
            </div>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100 sm:mt-5">
            <div className="h-full rounded-full bg-orange-500 transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="mb-4 mt-3 grid grid-cols-3 gap-2 sm:mt-4 sm:gap-3">
          <div className="rounded-lg bg-white p-3 text-center shadow-sm sm:p-4">
            <div className="text-xl font-bold sm:text-2xl">{activeBook.total}</div>
            <div className="mt-1 text-xs font-semibold text-slate-400">总词数</div>
          </div>
          <div className="rounded-lg bg-white p-3 text-center shadow-sm sm:p-4">
            <div className="text-xl font-bold sm:text-2xl">{activeViewedCount}</div>
            <div className="mt-1 text-xs font-semibold text-slate-400">已点开</div>
          </div>
          <div className="rounded-lg bg-white p-3 text-center shadow-sm sm:p-4">
            <div className="text-xl font-bold sm:text-2xl">{favorites.length}</div>
            <div className="mt-1 text-xs font-semibold text-slate-400">生词</div>
          </div>
        </div>
        <div className="mb-4 rounded-lg border border-orange-100 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">今日复习 · 曲线 {ebbinghausDueCount} 词{reviewCount > 0 ? ` / 拼写 ${reviewCount} 词` : ""}</h2>
              <p className="mt-1 text-sm text-slate-500">{activeBook.title} · 艾宾浩斯 1/3/7/14/30 天 · {scheduledReviewCount} 词已安排拼写复习</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => onReviewSpelling("meaning")} className="rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-600">曲线复习{ebbinghausDueCount > 0 ? ` · ${ebbinghausDueCount}` : ""}</button>
              <button type="button" onClick={() => onReviewSpelling("plan")} className="rounded-lg bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-200">拼写计划</button>
              {reviewCount > 0 && <button type="button" onClick={() => onReviewSpelling("due")} className="rounded-lg bg-orange-50 px-4 py-2.5 text-sm font-bold text-orange-700 hover:bg-orange-100">开始拼写复习</button>}
            </div>
          </div>
        </div>
        <button type="button" onClick={onOpenStats} className="mb-4 flex w-full items-center justify-between gap-4 rounded-xl bg-slate-950 p-4 text-left text-white shadow-sm transition hover:bg-slate-800 sm:p-5">
          <span className="flex min-w-0 items-center gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10 text-orange-300"><CalendarDays className="h-5 w-5" /></span>
            <span><strong className="block text-base sm:text-lg">全年学习统计</strong><span className="mt-1 block text-xs font-semibold text-white/55 sm:text-sm">年度日历、每日详情、连续学习与薄弱单词</span></span>
          </span>
          <span className="shrink-0 text-sm font-bold text-orange-300">查看</span>
        </button>
        <details className="mb-4 rounded-lg border border-slate-100 bg-white shadow-sm">
          <summary className="cursor-pointer px-4 py-3.5 text-base font-bold sm:px-5">章节进度</summary>
        <div className="px-4 pb-4 sm:px-5">

          <div className="mt-3 space-y-3 sm:mt-4 sm:space-y-4">
            {activeBook.chapters.map((chapter, chapterIndex) => {
              const learned = chapter.words.filter((word) => viewed[word.id]).length;
              const chapterProgress = chapter.words.length > 0 ? Math.round((learned / chapter.words.length) * 100) : 0;
              return (
                <div key={chapter.id}>
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span>{chapterLabel(chapter, chapterIndex)}</span>
                    <span className="text-slate-400">
                      {learned}/{chapter.words.length}
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-slate-900" style={{ width: `${chapterProgress}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        </details>
        <NotebookSettings books={wordBooks} preferences={preferences} onPreference={onPreference} onCreate={onCreateNotebook}
          onOpen={id=>{onChangeBook(id);onBack();}} mistakeCount={mistakeCount} onReview={()=>onReviewSpelling("mistakes")} />
        </div>
        <ReadingOptions preferences={preferences} set={onPreference} book={activeBook} />
        <div data-settings="学习设置 单词 释义 记忆图 专注 拼写 自动切词 快捷切换 词书 小点 每日刷新 掌握度 艾宾浩斯 曲线">
        <details className="mb-4 rounded-lg border border-slate-100 bg-white shadow-sm">
          <summary className="cursor-pointer px-4 py-3.5 text-base font-bold sm:px-5">学习设置</summary>
          <ReadingSwitch label="列表小点每日刷新" checked={preferences.dailyDot} onChange={value => onPreference("dailyDot", value)} />
          <p className="px-4 pb-3 text-sm text-slate-500">默认显示 5 档长期掌握度（未学习→掌握）；开启后每日零点自动刷新：今日已看亮起，艾宾浩斯今日到期显示橙点，未看恢复空心。</p>
          <ReadingSwitch label="打开时先显示学习中心" checked={preferences.startHome} onChange={value=>onPreference("startHome",value)} />
          <ReadingSwitch label="直接显示释义" checked={preferences.directMeanings} onChange={value => onPreference("directMeanings", value)} />
          <p className="px-4 pb-3 text-sm text-slate-500">打开或切换单词时立即显示释义。仍可用眼睛按钮或快捷键临时隐藏当前词的释义。</p>
          <ReadingSwitch label="拼写分隔" checked={preferences.spellingSeparated} onChange={value => onPreference("spellingSeparated", value)} />
          <p className="px-4 pb-3 text-sm text-slate-500">在单词标题和拼写区用圆点分隔音节。开启时显示 hy·dros·phere，关闭时显示 hydrosphere。</p>
          <ReadingSwitch label="拼对后自动切到下一个词" checked={preferences.autoAdvance} onChange={value => onPreference("autoAdvance", value)} />
          <p className="px-4 pb-3 text-sm text-slate-500">适用于词汇页和拼写复习。答对后等待 0.9 秒，答错停留。</p>
          <ReadingSwitch label="专注时 3 秒后自动显示释义" checked={preferences.focusReveal} onChange={value => onPreference("focusReveal", value)} />
          <div className="border-t border-slate-100 p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                <BookOpen className="h-5 w-5" />
              </span>
              <label htmlFor="quick-book" className="text-base font-bold sm:text-lg">快捷切换的目标词书</label>
              <kbd className="ml-auto rounded border border-slate-200 bg-slate-50 px-2 py-1 text-sm">{shortcutKeyLabel(shortcutKeys.switchBook)}</kbd>
            </div>
            <select
              id="quick-book"
              value={quickBook.id}
              onChange={event => onChangeQuickBook(event.target.value)}
              className="mt-3 w-full truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm"
              aria-describedby="quick-book-help"
            >
              {wordBooks.map(book => <option key={book.id} value={book.id}>{book.title}（{book.words.length} 词）</option>)}
            </select>
            <p id="quick-book-help" className="mt-2 break-words text-sm leading-6 text-slate-500">
              在词汇页按 <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5">{shortcutKeyLabel(shortcutKeys.switchBook)}</kbd> 切到「{nextBook.title}」，再按一次返回。每本词书都会记住上次选中的单词。
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="默认展开联想记忆图"
            aria-checked={expandMemoryImages}
            onClick={onToggleMemoryImages}
            className="flex w-full items-center justify-between gap-3 border-t border-slate-100 p-4 text-left sm:p-5"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                <ImageIcon className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-base font-bold sm:text-lg">默认展开联想记忆图</span>
                <span className="mt-0.5 block text-xs font-semibold leading-5 text-slate-500">显示释义时生效。临时展开或收起只影响当前单词。</span>
              </span>
            </span>
            <span aria-hidden="true" className={expandMemoryImages ? "w-11 shrink-0 rounded-full bg-orange-500 p-0.5" : "w-11 shrink-0 rounded-full bg-slate-400 p-0.5"}>
              <span className={expandMemoryImages ? "block h-5 w-5 translate-x-5 rounded-full bg-white shadow-sm" : "block h-5 w-5 rounded-full bg-white shadow-sm"} />
            </span>
          </button>
        </details>
        </div>
        <div data-settings="发音设置 单词发音设置 来源 英音 美音 浏览器 Leda 语速 朗读 速度 录音 音频 例句 播放 离线 下载 缓存 重复">
          <PronunciationSettings preferences={preferences} set={onPreference} book={activeBook} word={selectedWord} />
        <div className="mb-4 border-t border-slate-100 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                <Volume2 className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-bold sm:text-lg">例句朗读速度</h2>
                <p className="mt-0.5 text-xs font-semibold text-slate-400 sm:text-sm">仅调整例句，不影响单词发音</p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-orange-50 px-3 py-1.5 text-sm font-extrabold tabular-nums text-orange-600">
              {sentenceRate.toFixed(1)}×
            </span>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <span className="text-xs font-bold text-slate-400">慢</span>
            <input
              type="range"
              min={MIN_SENTENCE_RATE}
              max={MAX_SENTENCE_RATE}
              step="0.1"
              value={sentenceRate}
              onChange={(event) => onChangeSentenceRate(event.target.value)}
              aria-label="例句朗读速度"
              className="h-2 min-w-0 flex-1 cursor-pointer accent-orange-500"
            />
            <span className="text-xs font-bold text-slate-400">快</span>
          </div>
        </div>
        </div>
        <div data-settings="操作设置 手机 底栏 手势 单手 滑动 切词 快捷键">
        <details className="mb-4 rounded-lg bg-white shadow-sm">
          <summary className="cursor-pointer px-4 py-3.5 font-bold">手机操作</summary>
          <label className="studio-row px-4 py-2">手机底栏快捷入口<select value={preferences.mobileAction} onChange={e=>onPreference("mobileAction",e.target.value)}><option value="stats">统计</option><option value="home">学习中心</option><option value="reading">阅读</option><option value="quiz">测验</option></select></label>
          <ReadingSwitch label="左右滑动切词" checked={preferences.swipeWords} onChange={value=>onPreference("swipeWords",value)} />
          <ReadingSwitch label="单手模式" checked={preferences.oneHanded} onChange={value=>onPreference("oneHanded",value)} />
          <label className="studio-row px-4 py-2">单词详情底栏
            <select value={preferences.thumbAction} onChange={e=>onPreference("thumbAction",e.target.value)}>
              <option value="voice">朗读单词</option><option value="compare">英美对比</option>
              <option value="meaning">切换释义</option><option value="favorite">切换收藏</option>
            </select>
          </label>
          <p className="px-4 pb-4 text-sm text-slate-500">长按列表中的单词可选择生词本。单手模式把切词和快捷操作集中在右侧。</p>
        </details>
        <details className="mb-4 rounded-lg bg-white shadow-sm">
          <summary className="cursor-pointer px-4 py-3.5 font-bold">快捷键</summary>
        <div className="border-t border-slate-100 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                <Keyboard className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-lg font-bold">自定义按键</h2>
                <p className="mt-1 text-xs font-semibold leading-5 text-slate-400 sm:text-sm">
                  点击一个按键后，再按下你想使用的键；拼写进行中或聚焦拼写框时不会误触字母快捷键。
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onResetShortcuts();
                setRecordingShortcut(null);
                setShortcutMessage("已恢复默认快捷键");
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-200 sm:text-sm"
            >
              <RotateCcw className="h-4 w-4" />
              恢复默认
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
            {SHORTCUT_ACTIONS.map((action) => {
              const recording = recordingShortcut === action.id;
              return (
                <button
                  key={action.id}
                  type="button"
                  aria-pressed={recording}
                  onClick={() => {
                    setRecordingShortcut(recording ? null : action.id);
                    setShortcutMessage(recording ? "已取消设置" : `请按下“${action.label}”的新按键`);
                  }}
                  onKeyDown={(event) => handleShortcutKeyDown(action.id, event)}
                  onBlur={() => {
                    if (recordingShortcut === action.id) setRecordingShortcut(null);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-3 text-left transition sm:block sm:px-4 ${
                    recording
                      ? "border-orange-400 bg-orange-50 ring-2 ring-orange-100"
                      : "border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100"
                  }`}
                >
                  <span>
                    <span className="block text-sm font-bold text-slate-800">{action.label}</span>
                    <span className="mt-0.5 block text-xs font-semibold text-slate-400">{action.description}</span>
                  </span>
                  <kbd className={`inline-flex min-w-12 shrink-0 items-center justify-center rounded-md border px-2.5 py-1.5 font-mono text-sm font-extrabold shadow-sm sm:mt-3 ${
                    recording ? "border-orange-300 bg-white text-orange-600" : "border-slate-200 bg-white text-slate-800"
                  }`}>
                    {recording ? "请按键" : shortcutKeyLabel(shortcutKeys[action.id])}
                  </kbd>
                </button>
              );
            })}
          </div>
          <p className="mt-3 min-h-5 text-xs font-semibold text-slate-500" aria-live="polite">{shortcutMessage}</p>
        </div>
        </details>
        </div>
        <div data-settings="词书管理 预览">
        <div className="mt-3 rounded-lg bg-white p-4 shadow-sm sm:mt-4 sm:p-5">
          <h2 className="text-lg font-bold">{activeBook.id === FAVORITES_BOOK_ID ? "生词本" : "词条预览"}</h2>
          <div className="mt-3 divide-y divide-slate-100">
            {listWords.length === 0 && <div className="py-8 text-center text-slate-400">{activeBook.emptyText}</div>}
            {listWords.map((word) => (
              <button
                key={word.id}
                type="button"
                onClick={() => onOpenWord(word.id)}
                className="flex w-full items-center justify-between gap-3 py-3 text-left sm:gap-4 sm:py-4"
              >
                <div>
                  <div className="text-base font-bold sm:text-lg">{word.term}</div>
                  <div className="mt-1 text-sm text-slate-500">{word.meaning}</div>
                </div>
                {favoriteSet.has(word.id) ? (
                  <Star className="h-6 w-6 fill-orange-400 text-orange-500" />
                ) : (
                  <BookOpen className="h-6 w-6 text-slate-300" />
                )}
              </button>
            ))}
          </div>
          {activeBook.id === MAIN_BOOK_ID && activeBook.words.length > listWords.length && (
            <div className="pt-4 text-center text-sm font-semibold text-slate-400">
              已显示前 {listWords.length} 个词条
            </div>
          )}
        </div>
        </div>
      </section>
    </main>
  );
}

function SettingsIndex({ onStudio }) {
  const [text, change] = useState("");
  const [category, choose] = useState("");
  const [empty, setEmpty] = useState(false);
  function filter(event, value, group = "") {
    change(value);
    choose(group);
    const section = event.currentTarget.closest("section");
    const query = (group || value).trim().toLowerCase();
    let found = false;
    for (const part of section.querySelectorAll("[data-settings]")) {
      const terms = part.dataset.settings + " " + [...part.querySelectorAll("summary,label,h2,[role=switch]")].map(el=>el.textContent).join(" ");
      part.hidden = !!query && !(group ? part.dataset.settings.startsWith(group) : terms.toLowerCase().includes(query));
      if (!part.hidden) found = true;
      for (const item of part.matches("details") ? [part] : part.querySelectorAll(":scope > details")) {
        if (query && !item.hasAttribute("data-before")) item.dataset.before=String(item.open);
        if (query && !part.hidden) item.open=true;
        else if (item.hasAttribute("data-before")) { item.open=item.dataset.before==="true"; delete item.dataset.before; }
      }
    }
    setEmpty(!found);
  }
  return <>
    <div className="studio-row settings-find">
      <input type="search" placeholder="搜索设置，如发音、字号" aria-label="搜索设置" value={text} onChange={event=>filter(event,event.target.value)} />
      <button type="button" onClick={() => onStudio()}>学习中心</button>
      <button type="button" onClick={() => onStudio("appearance")}>主题与字体</button>
      <button type="button" onClick={()=>onStudio("support")}>支持者中心</button>
      <button type="button" onClick={() => onStudio("support")}>赞助与感谢墙</button>
    </div>
    <nav className="settings-categories" aria-label="设置分类">
      {["","账号与数据","词书管理","外观","学习设置","发音设置","操作设置"].map(group=>
        <button key={group} type="button" aria-pressed={!text && group===category} onClick={event=>filter(event,"",group)}>{group.replace("设置","") || "全部"}</button>)}
    </nav>
    {empty && <p role="status">没有找到相关设置，试试「发音」或「拼写」。</p>}
  </>;
}
