"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DEFAULT_BACKGROUND_COLOR, NIGHT_BACKGROUND_COLOR, readerThemeStyle } from "./core/readerSettings.js";
import SpellingReviewPage from "./SpellingReviewPage.jsx";
import SpeechFeedback from "./SpeechFeedback.jsx";
import StudyStatsPage from "./StudyStatsPage.jsx";
import { spellingPattern } from "./core/terms.js";
import { WordListPage } from "./features/vocabulary/WordListPage.jsx";
import { ShortcutHint } from "./features/vocabulary/ShortcutHint.jsx";
import { DetailPane, DetailSheet } from "./features/vocabulary/WordDetail.jsx";
import { DashboardPage } from "./features/dashboard/DashboardPage.jsx";
import { SearchPage } from "./features/search/SearchPage.jsx";
import { useReader } from "./app/useReader.js";

type Props = { currentUser?: { userId: string; email: string; displayName: string; localOnly?: boolean; cloudflare?: boolean } | null; signOutPath?: string };

export default function App({ currentUser: initialCurrentUser = null, signOutPath = "/signout-with-chatgpt?return_to=%2F" }: Props) {
  const {
    page, setPage, setDetailId, setReviewScope, reviewScope, search, setSearch, pendingScrollId, clearPendingScroll,
    cloudReady, hintPreference, local, stored, setStored, installation, accountUser, syncStatus, syncMessage, flushCloudState, statsRevision, flushStudyEvents,
    wordBooks, wordById, activeBook, selectedWord, detailWord, listIndexes, selectedWordIndex, favoriteSet, detailTab, setDetailTab,
    quickBook, nextBook, setQuickBook, switchBook,
    memoryImage, shortcutKeys, changeShortcut, resetShortcuts, changeSentenceRate, changeBook, importBook, exportData, importData, recordAttempt,
    addSearchHistory, removeSearchHistory, clearSearchHistory, openWordFromDashboard, openWordFromSearch,
    moveWordSelection, detailIndex, selectWord, toggleFavorite, toggleFamilyFavorite, toggleMeanings, toggleAccent, toggleWordPosition, openDetail,
    changeNote, changeImagery, playExampleAtIndex,
  } = useReader(initialCurrentUser);

  // Quick day/night switching leaves the saved preset or custom HEX untouched.
  const [temporaryColor, setTemporaryColor] = useState<string | null>(null);
  const cloud = initialCurrentUser?.cloudflare;
  const opposite = readerThemeStyle(stored.backgroundColor).colorScheme === "dark" ? DEFAULT_BACKGROUND_COLOR : NIGHT_BACKGROUND_COLOR;
  const backgroundColor = (cloud ? stored.quickTheme && opposite : temporaryColor) || stored.backgroundColor;
  const themeStyle = readerThemeStyle(backgroundColor);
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

  const readerTools = {
    dark,
    onToggleNight: () => cloud ? setStored((current: import("./core/model.ts").ReaderState) => ({ ...current, quickTheme: !current.quickTheme })) : setTemporaryColor(temporaryColor ? null : dark ? DEFAULT_BACKGROUND_COLOR : NIGHT_BACKGROUND_COLOR),
    position: stored.showWordPosition ? listIndexes.items[listIndexes.byWordId.get(selectedWord?.id)]?.position : null,
  };

  if (cloud && !cloudReady) return <div className="account-loading">{syncMessage}</div>;

  if (page === "stats") {
    return <div className="reader-theme" data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}><StudyStatsPage localStats={local?.stats} viewed={stored.viewed} spellingRecords={stored.spellingRecords} wordById={wordById} onOpenWord={openWordFromDashboard} onBack={() => setPage("dashboard")} statsRevision={statsRevision} /></div>;
  }

  if (page === "spelling") {
    return <div className="reader-theme min-h-screen" data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}><SpellingReviewPage book={activeBook} records={stored.spellingRecords} accent={stored.accent} separated={stored.spellingSeparated} getPattern={spellingPattern} onAttempt={recordAttempt} onBack={() => setPage("dashboard")} initialScope={reviewScope} /></div>;
  }

  return (
    <div className="reader-theme min-h-screen" data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}>
      <SpeechFeedback />
      <div className={`reader-layout reader-${page} lg:grid lg:h-screen lg:overflow-hidden`}>
        <div className="lg:min-h-0 lg:overflow-hidden lg:border-r lg:border-slate-200">
          {page === "dashboard" ? (
            <DashboardPage
              local={local}
              installation={installation}
              favorites={stored.favorites}
              viewed={stored.viewed}
              wordBooks={wordBooks}
              activeBook={activeBook}
              onBack={() => setPage("words")}
              onOpenWord={openWordFromDashboard}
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
              onReviewSpelling={(scope: string) => { setDetailId(null); setReviewScope(scope); setPage("spelling"); }}
              onOpenStats={() => { setDetailId(null); setPage("stats"); flushStudyEvents(); }}
            />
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
            <WordListPage
              key={activeBook.id}
              nextBook={nextBook}
              onSwitchBook={switchBook}
              listIndexes={listIndexes}
              onOpenFavorites={() => changeBook("favorites")}
              book={activeBook}
              selectedId={selectedWord?.id}
              favorites={stored.favorites}
              meaningsHidden={stored.meaningsHidden}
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
            meaningsHidden={stored.meaningsHidden}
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
              <button type="button" disabled={!selectedWordIndex} onClick={() => moveWordSelection(-1)}>
                <ArrowLeft size={17} />上一词
              </button>
              <ShortcutHint preference={hintPreference} keys={shortcutKeys} memoryImage={memoryImage} nextBook={nextBook} onSwitchBook={switchBook} />
              <button type="button" disabled={!selectedWord || selectedWordIndex >= activeBook.words.length - 1} onClick={() => moveWordSelection(1)}>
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
        meaningsHidden={stored.meaningsHidden}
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
    </div>
  );
}
