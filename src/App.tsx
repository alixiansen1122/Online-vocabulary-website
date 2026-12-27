"use client";

import Experience from "./features/interface/Experience.jsx";
import QuickFind from "./features/interface/QuickFind.jsx";
import Skeleton from "./features/interface/Skeleton.jsx";
import { shortcutKeyLabel } from "./core/readerSettings.js";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DEFAULT_BACKGROUND_COLOR, NIGHT_BACKGROUND_COLOR, readerThemeStyle } from "./core/readerSettings.js";
import { dictionary } from "./features/studio/learning.js";
import { useMemo } from "react";
import "./features/studio/studio.css";
const Studio = lazy(() => import("./features/studio/Studio.jsx"));
const ChatRoom = lazy(() => import("./features/agent/ChatRoom.jsx"));
const SpellingReviewPage = lazy(() => import("./SpellingReviewPage.jsx"));
import SponsorButton from "./features/vocabulary/SponsorButton.jsx";
import SpeechFeedback from "./SpeechFeedback.jsx";
const StudyStatsPage = lazy(() => import("./StudyStatsPage.jsx"));
import { DEFAULT_DETAIL_TAB } from "./features/vocabulary/tabs.js";
import { spellingPattern } from "./core/terms.js";
import { useStudyTime } from "./features/studio/studyTime.js";
import "./features/studio/skins.css";
import { WallpaperPage } from "./features/wallpapers/Wallpaper.jsx";
import { useLiveWallpaper } from "./features/wallpapers/useLiveWallpaper.js";
import { useAppearance, useSupporter } from "./features/studio/appearance.js";
import { WordListPage } from "./features/vocabulary/WordListPage.jsx";
import { ShortcutHint } from "./features/vocabulary/ShortcutHint.jsx";
import { DetailPane, DetailSheet } from "./features/vocabulary/WordDetail.jsx";
const DashboardPage = lazy(() => import("./features/dashboard/DashboardPage.jsx").then(m => ({ default: m.DashboardPage })));
import { SearchPage } from "./features/search/SearchPage.jsx";
import { GalleryContext } from "./features/images/useGallery.js";
import { useReader } from "./app/useReader.js";

type Props = { currentUser?: { userId: string; email: string; displayName: string; localOnly?: boolean; cloudflare?: boolean } | null; signOutPath?: string };

export default function App(props: Props) {
  const owner=props.currentUser?.userId||"portable";
  return <Experience key={owner} owner={owner}><Suspense fallback={<Skeleton/>}><Reader {...props} /></Suspense></Experience>;
}

function VoiceAnnouncement({ acknowledge }: { acknowledge: () => void }) {
  return <dialog aria-labelledby="voice-update-title" ref={node => { if (node && !node.open) node.showModal(); }}
    onCancel={event => event.preventDefault()} onKeyDown={event => event.stopPropagation()}
    className="fixed inset-0 m-auto max-h-[92dvh] w-[min(42rem,94vw)] overflow-hidden rounded-2xl shadow-xl backdrop:bg-black/50"
    style={{background:"var(--reader-bg)",color:"var(--reader-text)"}}>
    <div className="max-h-[calc(92dvh-7rem)] overflow-y-auto overscroll-contain px-5 pt-5 pb-2">
    <p className="text-sm font-bold" style={{color:"var(--amber)"}}>更新公告</p>
    <h2 id="voice-update-title" className="mt-2 text-2xl font-bold">单词发音升级啦</h2>
    <p className="mt-4 leading-7">为了提升发音质量，已统一将美音和英音切换为付费生成的 <strong>Gemini 3.8 · Leda 女声</strong>。</p>
    <p className="mt-3 leading-7">因为贫穷，例句暂时只能交给浏览器朗读了 QWQ</p>
    <p className="mt-3 leading-7">如果播放不流畅，可以在「设置 → 发音」里，把美音来源或英音来源改回「浏览器朗读」。</p>
    <p className="mt-4 text-sm">点击单词旁的「AI 助手」查看搭配和例句解析。学习中心可以安排复习和读写练习，原有学习功能继续免费。</p>
    </div>
    <div className="px-5 py-4">
      <button type="button" className="min-h-12 rounded-xl w-full font-bold"
        style={{background:"var(--pine)",color:"var(--reader-bg)"}} onClick={acknowledge}>开始学习</button>
    </div>
  </dialog>;
}

function Reader({ currentUser: initialCurrentUser = null, signOutPath = "/signout-with-chatgpt?return_to=%2F" }: Props) {
  const {
    page, setPage, setDetailId, setReviewScope, reviewScope, search, setSearch, pendingScrollId, clearPendingScroll,
    gallery, cloudReady, hintPreference, local, stored, setStored, installation, accountUser, syncStatus, syncMessage, flushCloudState, statsRevision, flushStudyEvents,
    wordBooks, listFavorites, favoriteBook, wordById, activeBook, selectedWord, detailWord, listIndexes, selectedWordIndex, favoriteSet, detailTab, setDetailTab,
    quickBook, nextBook, setQuickBook, switchBook,
    memoryImage, shortcutKeys, changeShortcut, resetShortcuts, changeSentenceRate, changeBook, importBook, exportData, importData, recordAttempt,
    addSearchHistory, removeSearchHistory, clearSearchHistory, openWordFromDashboard, openWordFromSearch,
    moveWordSelection, detailIndex, selectWord, onSaveLookup, createNotebook, toggleFavorite, toggleFamilyFavorite, meaningsHidden, toggleMeanings, toggleAccent, toggleWordPosition, openDetail,
    studyWord, enrollLegacyWords, enrollTomorrowWords, favoriteWords, rateCard,
    changeNote, changeImagery, playExampleAtIndex,
  } = useReader(initialCurrentUser);

  // Quick day/night switching leaves the saved preset or custom HEX untouched.
  const [temporaryColor, setTemporaryColor] = useState<string | null>(null);
  const cloud = initialCurrentUser?.cloudflare || initialCurrentUser?.userId.startsWith("cloudbase:");
  const [focusMode, setFocusMode] = useState(false);
  const [directReview, setDirectReview] = useState(false);
  const toggleFocus = useCallback(() => setFocusMode(v => !v), []);
  const advance = useCallback(() => {
    const mobile = !window.matchMedia("(min-width: 820px)").matches;
    const keepKeyboard = mobile && document.activeElement?.matches("[data-spelling-input]");
    moveWordSelection(1);
    if (keepKeyboard) requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".reader-detail-sheet [data-spelling-input]")?.focus({ preventScroll: true }));
  }, [moveWordSelection]);
  const readyForNext = page === "words" && stored.autoAdvance && selectedWordIndex < activeBook.words.length - 1;
  const preference = (key: string, value: number | boolean | string) =>
    setStored((prev: import("./core/model.ts").ReaderState) => ({
      ...prev, [key]: value,
      ...(key === "backgroundColor" ? { quickTheme: false } : {}),
      ...(key === "directMeanings" && !value ? { meaningsHidden: true } : {}),
    }));
  useEffect(() => {
    if (page !== "words") return;
    const handle = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented ||
        document.querySelector('dialog[open], [aria-label="关闭大图"], .rich-note-editor.fixed, [data-imagery-editor], .theme-color-popover, #chapter-jump-menu') ||
        (event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable=true]'))) return;
      if (event.key === "Escape" && focusMode) { event.preventDefault(); setFocusMode(false); }
    };
    window.addEventListener("keydown", handle, true);
    return () => window.removeEventListener("keydown", handle, true);
  }, [focusMode, page]);
  useEffect(() => {
    if (page !== "words" || !selectedWord || !focusMode || stored.directMeanings || !stored.focusReveal || !stored.meaningsHidden || detailTab !== DEFAULT_DETAIL_TAB) return;
    const timer = setTimeout(() => {
      if (!document.hidden && !document.querySelector("[data-imagery-editor], .theme-color-popover") &&
          (window.matchMedia("(min-width: 820px)").matches || detailWord)) {
        setStored((current: import("./core/model.ts").ReaderState) => ({ ...current, meaningsHidden:false }));
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [focusMode, page, selectedWord, detailWord, stored.directMeanings, stored.focusReveal, stored.meaningsHidden, detailTab, setStored]);
  const opposite = readerThemeStyle(stored.backgroundColor).colorScheme === "dark" ? DEFAULT_BACKGROUND_COLOR : NIGHT_BACKGROUND_COLOR;
  const backgroundColor = (cloud ? stored.quickTheme && opposite : temporaryColor) || stored.backgroundColor;
  const owner = initialCurrentUser?.userId || "portable";
  const access = useSupporter(accountUser);
  const wall = useLiveWallpaper(accountUser,access.member);
  const display = useAppearance(owner,wall.scene?.color ?? backgroundColor,stored.plainTerm,access.member);
  const themeStyle = {
    ...readerThemeStyle(wall.scene?.color ?? backgroundColor),
    "--term-scale": stored.termScale / 100, "--meaning-scale": stored.meaningScale / 100,
    "--example-scale": stored.exampleScale / 100, "--spelling-scale": stored.spellingScale / 100,
    "--art-scale": stored.artScale / 100, ...(wall.scene ? {"--term-font":display.style["--term-font"],"--serif":"--serif" in display.style?display.style["--serif"]:undefined} : display.style),
  };
  const dark = themeStyle.colorScheme === "dark";
  const paper = themeStyle["--reader-bg"];
  useEffect(() => {
    // Keep mobile browser chrome and overscroll in sync with temporary themes too.
    const root = document.documentElement;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previousColor = meta?.content;
    const previousBackground = root.style.backgroundColor;
    root.style.backgroundColor = paper;
    if (meta) meta.content = paper;
    return () => {
      root.style.backgroundColor = previousBackground;
      if (meta && previousColor !== undefined) meta.content = previousColor;
    };
  }, [paper]);

  const [area, setArea] = useState("home");
  const [resumeMix,resumePractice]=useState(false);
  const [chat, setChat] = useState<{wide:boolean,word?:string,prompt?:string,excerpt?:string}|null>(null);
  const onChat = (wide=false,word?:string,prompt?:string,excerpt?:string) => { flushStudyEvents(); setChat({wide,word,prompt,excerpt}); };
  useStudyTime(owner, (!cloud || cloudReady) && stored.ledaNotice !== 1 && (page==="words" || page==="spelling" || (page==="studio" && ["review","walkman","quiz","reading","mixed","listen","library"].includes(area))));
  const [studioEntry,newEntry]=useState(0);
  const onStudio = (area = "home") => { if(page==="studio")newEntry(v=>v+1); setDetailId(null); setArea(area); setPage("studio"); flushStudyEvents(); };
  const lexicon = useMemo(() => dictionary(wordById.values()), [wordById]);
  const allWords = useMemo(() => [...wordById.values()], [wordById]);
  const startSmart=()=>{resumePractice(true);onStudio("mixed");};
  const learning = { startSmart, resumeMix,continueMix:()=>resumePractice(true),consumeResume:()=>resumePractice(false), reviewCenter:(kind="meaning")=>{setDetailId(null);setDirectReview(true);setReviewScope(kind==="spell"?"plan":"meaning");setPage("spelling");flushStudyEvents();}, access, stored, lexicon, wordBooks, favoriteBook, onSaveLookup, toggleFavorite, open:openWordFromDashboard, onStudio, onChat };
  const room = chat && <Suspense fallback={<div className="fixed top-6 right-6 z-50" role="status">正在打开自习室…</div>}>
    <ChatRoom prompt={chat.prompt} excerpt={chat.excerpt} key={JSON.stringify([owner,activeBook.id])} initialWide={chat.wide} close={()=>setChat(null)}
      learning={{...learning,owner,book:activeBook,user:accountUser,wordById,local,setStored,changeNote,onAttempt:recordAttempt,
        onRateCard:rateCard,selectedWord:chat.word?wordById.get(chat.word):selectedWord}}/>
  </Suspense>;
  const [settingsQuery,querySettings]=useState("");
  const configure=(s:string)=>{querySettings(s);setDetailId(null);setPage("dashboard");};
  const readerTools = {
    configure, bookId:activeBook.id, index:selectedWordIndex,
    hint:(k:keyof typeof shortcutKeys)=>shortcutKeyLabel(shortcutKeys[k]),
    learning, user: accountUser, onStudyWord: studyWord, chooseVoice: (key: string, voice: "browser" | "leda" | "") =>
      setStored((previous: import("./core/model.ts").ReaderState) => {
        const wordVoices = { ...previous.wordVoices };
        if (voice) wordVoices[key] = voice;
        else delete wordVoices[key];
        return { ...previous, wordVoices };
      }),
    setScale: (n: number) => preference("artScale", n), artScale: stored.artScale,
    focusMode: focusMode && page === "words", toggleFocus: page === "words" ? toggleFocus : undefined,
    autoNext: readyForNext ? advance : undefined,
    syncMessage, syncStatus, retry: flushCloudState,
    dark,
    onToggleNight: () => {
      wall.clear();
      if(cloud) setStored((current: import("./core/model.ts").ReaderState) => ({ ...current, quickTheme: wall.scene ? (readerThemeStyle(current.backgroundColor).colorScheme === "dark") === dark : !current.quickTheme }));
      else setTemporaryColor(temporaryColor ? null : dark ? DEFAULT_BACKGROUND_COLOR : NIGHT_BACKGROUND_COLOR);
    },
    position: stored.showWordPosition ? listIndexes.items[listIndexes.byWordId.get(selectedWord?.id)]?.position : null,
  };

  const toolbar = <QuickFind learning={learning} page={page} area={area} tab={detailTab} detail={detailWord} selected={selectedWord?.id}
    book={activeBook} scope={reviewScope} go={onStudio} review={()=>{setDirectReview(true);setReviewScope("meaning");setDetailId(null);setPage("spelling");}}
    configure={configure}
    sync={syncStatus} allWords={allWords} ready={cloudReady}
    back={()=>{setDetailId(null);setPage(page==="stats"||page==="spelling"&&!directReview?"dashboard":"words");}}
    restore={(s:any)=>{
      if(s.page==="words"){
        setDetailId(s.detail&&!window.matchMedia("(min-width: 820px)").matches?s.selected:null);
        setDetailTab(s.tab);
      }else setDetailId(null);
      if(s.page==="spelling") {setDirectReview(true);setReviewScope(s.scope);}
      if(s.page==="studio"){setArea(s.area);resumePractice(!!s.activeMix&&["mixed","listen"].includes(s.area));}
      setPage(s.page);
    }}/>;
  const updateBanner = installation.updateAvailable ? (
    <div role="status" className="fixed bottom-16 right-4 z-50 flex items-center gap-3 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white shadow-xl sm:bottom-5">
      <span>发现新版本</span>
      <button type="button" onClick={installation.applyUpdate} className="rounded-lg bg-orange-500 px-3 py-1 text-xs font-bold text-white hover:bg-orange-600">立即刷新</button>
    </div>
  ) : null;

  if (cloud && !cloudReady) return <div className="account-loading">{syncMessage}</div>;

  if (initialCurrentUser?.userId.startsWith("cloudbase:") && stored.ledaNotice === 1) {
    return <WallpaperPage wall={wall} className="reader-theme min-h-screen" data-skin={wall.scene?undefined:display.skin} data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}>
      <VoiceAnnouncement acknowledge={() => preference("ledaNotice", 2)} />
    </WallpaperPage>;
  }
  if (page === "studio") return <WallpaperPage wall={wall} className="reader-theme min-h-screen" data-skin={wall.scene?undefined:display.skin} data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}>
    {toolbar}{updateBanner}
    {room}
    <Studio key={JSON.stringify([owner,activeBook.id,studioEntry])} {...learning} onAttempt={recordAttempt} owner={owner} access={access} display={display} resetTemporary={()=>setTemporaryColor(null)} area={area} setArea={setArea} setStored={setStored} onRateCard={rateCard} onEnrollLegacy={enrollLegacyWords} onEnrollTomorrow={enrollTomorrowWords} onFavoriteWords={favoriteWords} wordById={wordById} selectedWord={selectedWord} book={activeBook} local={local} user={accountUser} gallery={gallery} back={() => setPage("words")} settings={() => setPage("dashboard")} />
  </WallpaperPage>;

  if (page === "stats") {
    return <WallpaperPage wall={wall} className="reader-theme" data-skin={wall.scene?undefined:display.skin} data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}>{toolbar}{updateBanner}<StudyStatsPage localStats={local?.stats} viewed={stored.viewed} spellingRecords={stored.spellingRecords} wordById={wordById} onOpenWord={openWordFromDashboard} onBack={() => setPage("dashboard")} statsRevision={statsRevision} /></WallpaperPage>;
  }

  if (page === "spelling") {
    return <WallpaperPage wall={wall} className="reader-theme min-h-screen" data-skin={wall.scene?undefined:display.skin} data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}>{toolbar}{updateBanner}<SpeechFeedback /><SpellingReviewPage startSmart={startSmart} owner={owner} user={accountUser} onMixed={()=>onStudio("mixed")} onCards={()=>onStudio("review")} onQuiz={()=>onStudio("quiz")} support={<SponsorButton user={accountUser} go={onStudio} access={access} />} stored={stored} allWords={allWords} viewed={stored.viewed} autoAdvance={stored.autoAdvance} book={activeBook} records={stored.spellingRecords} accent={stored.accent} separated={stored.spellingSeparated} getPattern={spellingPattern} onAttempt={recordAttempt} onRateCard={rateCard} onEnrollLegacy={enrollLegacyWords} onOpenWord={openWordFromDashboard} onBack={() => setPage(directReview ? "words" : "dashboard")} initialScope={reviewScope} /></WallpaperPage>;
  }

  return (
    <WallpaperPage wall={wall} className="reader-theme min-h-screen" data-skin={wall.scene?undefined:display.skin} data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}>
      {toolbar}{updateBanner}
      {room}
      <SpeechFeedback />
      <div className={`reader-layout reader-${page} ${readerTools.focusMode ? "is-focused" : ""} lg:grid lg:h-screen lg:overflow-hidden`}>
        <div className="lg:min-h-0 lg:overflow-hidden lg:border-r lg:border-slate-200">
          {page === "dashboard" ? (
            <GalleryContext.Provider value={gallery}>
            <DashboardPage query={settingsQuery} clearQuery={()=>querySettings("")} memory={memoryImage.entry} selectedWord={selectedWord} onCreateNotebook={createNotebook} onStudio={onStudio}
              preferences={stored} onPreference={preference}
              local={local}
              installation={installation}
              favorites={listFavorites}
              viewed={stored.viewed}
              wordBooks={wordBooks}
              activeBook={activeBook}
              onBack={() => setPage("words")}
              onChangeBook={changeBook}
              quickBook={quickBook}
              nextBook={nextBook}
              onChangeQuickBook={setQuickBook}
              onImportBook={importBook}
              onExportData={exportData}
              onImportData={importData}
              shortcutKeys={shortcutKeys}
              expandMemoryImages={memoryImage.defaultExpanded}
              onToggleMemoryImages={memoryImage.toggleDefault}
              onChangeShortcut={changeShortcut}
              onResetShortcuts={resetShortcuts}
              sentenceRate={stored.sentenceRate}
              onChangeSentenceRate={changeSentenceRate}
              currentUser={accountUser}
              signOutPath={signOutPath}
              syncStatus={syncStatus}
              syncMessage={syncMessage}
              onRetrySync={flushCloudState}
              spellingRecords={stored.spellingRecords}
              onReviewSpelling={(scope: string) => { setDetailId(null); setDirectReview(false); setReviewScope(scope); setPage("spelling"); }}
              onOpenStats={() => { setDetailId(null); setPage("stats"); flushStudyEvents(); }}
            />
            </GalleryContext.Provider>
          ) : page === "search" ? (
            <SearchPage
              book={activeBook}
              query={search}
              onQueryChange={setSearch}
              onBack={() => setPage("words")}
              onSelectResult={openWordFromSearch}
              searchHistory={stored.searchHistory || []}
              onSelectHistory={addSearchHistory}
              onRemoveHistory={removeSearchHistory}
              onClearHistory={clearSearchHistory}
            />
          ) : (
            <WordListPage onQuick={(id:string,kind:string)=>{if(kind==="note"){openWordFromDashboard(id);setDetailTab("笔记");}else onChat(false,id,"解析这个词的常用搭配、语境和易混点："+wordById.get(id)?.term);}} onChat={onChat} supportUser={accountUser} access={access} wordBooks={wordBooks} onStudio={onStudio} stored={stored}
              onReview={() => { setDirectReview(true); setReviewScope("meaning"); setPage("spelling"); }}
              syncMessage={syncMessage} syncStatus={syncStatus} onRetry={flushCloudState}
              key={activeBook.id}
              nextBook={nextBook}
              onSwitchBook={switchBook}
              listIndexes={listIndexes}
              favoriteBook={favoriteBook} onOpenFavorites={() => changeBook(favoriteBook.id)}
              book={activeBook}
              selectedId={selectedWord?.id}
              favorites={listFavorites}
              meaningsHidden={meaningsHidden}
              showWordPosition={stored.showWordPosition}
              onToggleWordPosition={toggleWordPosition}
              accent={stored.accent}
              onSelectWord={selectWord}
              onToggleFavorite={toggleFavorite}
              onOpenDetail={openDetail}
              onToggleMeanings={toggleMeanings}
              onToggleAccent={toggleAccent}
              backgroundColor={backgroundColor}
              savedColors={stored.savedColors}
              onRemoveColor={(color: string) => setStored((current: import("./core/model.ts").ReaderState) => ({
                ...current, savedColors: current.savedColors.filter(value => value !== color),
              }))}
              onBackgroundColorChange={(backgroundColor: string, save = false) => {
                setTemporaryColor(null);
                setStored((current: import("./core/model.ts").ReaderState) => ({
                  ...current, backgroundColor, quickTheme: false,
                  savedColors: save && !current.savedColors.includes(backgroundColor)
                    ? [...current.savedColors, backgroundColor] : current.savedColors,
                }));
              }}
              onOpenSearch={() => setPage("search")}
              onOpenStats={() => { setDetailId(null); setPage("stats"); flushStudyEvents(); }}
              onOpenDashboard={() => setPage("dashboard")}
              pendingScrollId={pendingScrollId}
              onPendingScrollHandled={clearPendingScroll}
            />
          )}
        </div>

        <aside className="relative hidden h-screen min-h-0 flex-col bg-white lg:flex">
          <DetailPane
            readerTools={readerTools}
            memoryImage={memoryImage}
            onToggleMeanings={toggleMeanings}
            word={selectedWord}
            favorite={selectedWord ? favoriteSet.has(selectedWord.id) : false}
            accent={stored.accent}
            meaningsHidden={meaningsHidden}
            spellingSeparated={stored.spellingSeparated}
            tab={detailTab}
            note={selectedWord ? stored.notes?.[selectedWord.id] || "" : ""}
            imageries={stored.imageries}
            onTabChange={setDetailTab}
            onChangeNote={(value: unknown) => {
              if (selectedWord) changeNote(selectedWord.id, value);
            }}
            onChangeImagery={changeImagery}
            onToggleFavorite={toggleFavorite}
            onPlayExample={playExampleAtIndex}
            favorites={favoriteSet}
            onFamilyFavorite={toggleFamilyFavorite}
            onSpellingAttempt={recordAttempt}
            spellingRecord={selectedWord ? stored.spellingRecords[selectedWord.id] : undefined}
            spellingEnabled={page === "words"}
            layoutId="active-detail-tab-desktop"
            className="reader-detail-scroll mx-auto min-h-0 w-full flex-1 overflow-y-auto"
          />
          {page === "words" && (
            <nav className="field-navigation" aria-label="切换单词">
              <button type="button" title={"上一词 · "+shortcutKeyLabel(shortcutKeys.previous)} disabled={!selectedWordIndex} onClick={() => moveWordSelection(-1)}>
                <ArrowLeft size={17} />上一词
              </button>
              {!readerTools.focusMode && <ShortcutHint preference={hintPreference} keys={shortcutKeys} memoryImage={memoryImage} nextBook={nextBook} onSwitchBook={switchBook} />}
              <button type="button" title={"下一词 · "+shortcutKeyLabel(shortcutKeys.next)} disabled={!selectedWord || selectedWordIndex >= activeBook.words.length - 1} onClick={() => moveWordSelection(1)}>
                下一词<ArrowRight size={17} />
              </button>
            </nav>
          )}
        </aside>
      </div>

      <DetailSheet
        readerTools={readerTools}
        memoryImage={memoryImage}
        onToggleMeanings={toggleMeanings}
        onMove={moveWordSelection}
        canPrev={detailIndex > 0}
        canNext={detailIndex >= 0 && detailIndex < activeBook.words.length - 1}
        word={detailWord}
        favorite={detailWord ? favoriteSet.has(detailWord.id) : false}
        accent={stored.accent}
        meaningsHidden={meaningsHidden}
        spellingSeparated={stored.spellingSeparated}
        tab={detailTab}
        note={detailWord ? stored.notes?.[detailWord.id] || "" : ""}
        imageries={stored.imageries}
        onTabChange={setDetailTab}
        onChangeNote={(value: unknown) => {
          if (detailWord) changeNote(detailWord.id, value);
        }}
        onChangeImagery={changeImagery}
        onClose={() => setDetailId(null)}
        onToggleFavorite={toggleFavorite}
        onPlayExample={playExampleAtIndex}
        favorites={favoriteSet}
        onFamilyFavorite={toggleFamilyFavorite}
        onSpellingAttempt={recordAttempt}
        spellingRecord={detailWord ? stored.spellingRecords[detailWord.id] : undefined}
      />
    </WallpaperPage>
  );
}
