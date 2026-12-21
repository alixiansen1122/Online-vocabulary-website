"use client";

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

type Props = { currentUser?: { userId: string; email: string; displayName: string; localOnly?: boolean } | null; signOutPath?: string };

export default function App({ currentUser: initialCurrentUser = null, signOutPath = "/signout-with-chatgpt?return_to=%2F" }: Props) {
  const {
    page, setPage, setDetailId, setReviewScope, reviewScope, search, setSearch, pendingScrollId, clearPendingScroll,
    local, stored, setStored, installation, accountUser, syncStatus, syncMessage, flushCloudState, statsRevision, flushStudyEvents,
    wordBooks, wordById, activeBook, selectedWord, detailWord, themeStyle, favoriteSet, detailTab, setDetailTab,
    memoryImage, shortcutKeys, changeShortcut, resetShortcuts, changeSentenceRate, changeBook, importBook, exportData, importData, recordAttempt,
    addSearchHistory, removeSearchHistory, clearSearchHistory, openWordFromDashboard, openWordFromSearch,
    moveWordSelection, detailIndex, selectWord, toggleFavorite, toggleFamilyFavorite, toggleMeanings, toggleAccent, toggleWordPosition, openDetail,
    changeNote, changeImagery, playExampleAtIndex,
  } = useReader(initialCurrentUser);

  if (page === "stats") {
    return <div className="reader-theme" data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}><StudyStatsPage localStats={local?.stats} viewed={stored.viewed} spellingRecords={stored.spellingRecords} wordById={wordById} onOpenWord={openWordFromDashboard} onBack={() => setPage("dashboard")} statsRevision={statsRevision} /></div>;
  }

  if (page === "spelling") {
    return <div className="reader-theme min-h-screen" data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}><SpellingReviewPage book={activeBook} records={stored.spellingRecords} accent={stored.accent} separated={stored.spellingSeparated} getPattern={spellingPattern} onAttempt={recordAttempt} onBack={() => setPage("dashboard")} initialScope={reviewScope} /></div>;
  }

  return (
    <div className="reader-theme min-h-screen" data-theme={themeStyle.colorScheme} style={themeStyle as React.CSSProperties}>
      <SpeechFeedback />
      <div className="lg:grid lg:h-screen lg:grid-cols-[minmax(420px,46%)_minmax(0,54%)] lg:overflow-hidden xl:grid-cols-[minmax(460px,42%)_minmax(0,58%)]">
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
              backgroundColor={stored.backgroundColor}
              onBackgroundColorChange={(backgroundColor: string) => setStored((current: import("./core/model.ts").ReaderState) => ({ ...current, backgroundColor }))}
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
            className="reader-detail-scroll mx-auto min-h-0 w-full max-w-4xl flex-1 overflow-y-auto px-6 py-7 xl:px-10 xl:py-8"
          />
          {page === "words" && <ShortcutHint keys={shortcutKeys} memoryImage={memoryImage} />}
        </aside>
      </div>

      <DetailSheet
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
