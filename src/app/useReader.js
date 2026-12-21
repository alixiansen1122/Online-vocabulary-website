import { useCallback, useEffect, useState } from "react";
import { speakNavigationWord, speakWord } from "../offlineTts.js";
import { useAppInstall } from "../appInstall.js";
import { normalizeFamilyWords, termKey } from "../wordFamilies.js";
import { recordSpellingAttempt } from "../spellingRecords.js";
import { useStudyEventQueue } from "../studyEvents.js";
import { noteHasContent } from "../notes.js";
import { imageryHasContent } from "../imagery.js";
import { normalizeSentenceRate } from "../core/readerSettings.js";
import { downloadBackup, readBackupFile } from "../services/backup.js";
import { ALL_WORDS, buildWordBooks } from "../core/vocabulary.js";
import { NOTE_TAB, DEFAULT_DETAIL_TAB } from "../features/vocabulary/tabs.js";
import { useReaderState } from "../services/useReaderState.js";
import { useWordBooks } from "../features/vocabulary/useWordBooks.js";
import { useReaderShortcuts } from "../features/vocabulary/useReaderShortcuts.js";

const STATS_LEGACY_VIEWS_KEY = "word-memory-stats-legacy-views-v1";

export function useReader(initialCurrentUser) {

  const installation = useAppInstall();

  const { stored, setStored, cloudReady, accountUser, syncStatus, syncMessage, flushCloudState } = useReaderState(initialCurrentUser);

  const [selectedId, setSelectedId] = useState(ALL_WORDS[0].id);
  const [detailId, setDetailId] = useState(null);
  const [detailTab, setDetailTab] = useState(DEFAULT_DETAIL_TAB);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState("words");
  const [reviewScope, setReviewScope] = useState("due");
  const [pendingScrollId, setPendingScrollId] = useState(null);

  const { enqueueStudyEvent, flushStudyEvents, statsRevision } = useStudyEventQueue();

  const { wordBooks, activeBook, allAvailableWords, wordById, wordBookById, activeWordIndexById, selectedWord, detailWord, favoriteSet, themeStyle } = useWordBooks(stored, selectedId, detailId);

  const toggleWordPosition = useCallback(() => {
    setStored((current) => ({ ...current, showWordPosition: !current.showWordPosition }));
  }, []);

  useEffect(() => {
    if (!cloudReady || localStorage.getItem(STATS_LEGACY_VIEWS_KEY) === "1") return;
    Object.entries(stored.viewed || {}).forEach(([wordId, timestamp]) => {
      const word = wordById.get(wordId);
      const book = wordBookById.get(wordId);
      enqueueStudyEvent({ type: "word_viewed", wordId, wordTerm: word?.term || "", bookId: book?.id || "", bookTitle: book?.title || "", occurredAt: Number(timestamp) || Date.now() });
    });
    localStorage.setItem(STATS_LEGACY_VIEWS_KEY, "1");
    flushStudyEvents();
  }, [cloudReady, enqueueStudyEvent, flushStudyEvents, stored.viewed, wordBookById, wordById]);

  const clearPendingScroll = useCallback(() => setPendingScrollId(null), []);

  const trackWordViewed = useCallback((wordId) => {
    const word = wordById.get(wordId);
    const book = wordBookById.get(wordId) || activeBook;
    enqueueStudyEvent({
      type: "word_viewed",
      wordId,
      wordTerm: word?.term || "",
      bookId: book.id,
      bookTitle: book.title,
    });
  }, [activeBook, enqueueStudyEvent, wordBookById, wordById]);

  const recordAttempt = useCallback((wordId, result, review = false) => {
    const word = wordById.get(wordId);
    const book = wordBookById.get(wordId) || activeBook;
    enqueueStudyEvent({
      type: "spelling_attempt",
      wordId,
      wordTerm: word?.term || "",
      bookId: book.id,
      bookTitle: book.title,
      correct: result.correct,
      firstTry: result.firstTry,
      review,
    });
    setStored((current) => ({
      ...current,
      spellingRecords: recordSpellingAttempt(current.spellingRecords, wordId, result, review),
    }));
  }, [activeBook, enqueueStudyEvent, wordBookById, wordById]);

  const markViewed = useCallback((id) => {
    trackWordViewed(id);
    setStored((current) => {
      if (current.viewed[id]) return current;
      return { ...current, viewed: { ...current.viewed, [id]: Date.now() } };
    });
  }, [trackWordViewed]);

  const selectWord = useCallback((id, speechMode = "immediate") => {
    setSelectedId(id);
    trackWordViewed(id);
    setStored((current) => {
      const alreadyViewed = Boolean(current.viewed[id]);
      if (current.meaningsHidden && alreadyViewed) return current;
      return {
        ...current,
        meaningsHidden: true,
        viewed: alreadyViewed ? current.viewed : { ...current.viewed, [id]: Date.now() },
      };
    });
    const word = wordById.get(id);
    if (word) {
      if (speechMode === "navigation") speakNavigationWord(word.term, stored.accent);
      else speakWord(word.term, stored.accent);
    }
  }, [stored.accent, trackWordViewed, wordById]);

  const moveWordSelection = useCallback((direction) => {
    if (page !== "words" || activeBook.words.length === 0) return;
    const currentIndex = activeWordIndexById.get(selectedId) ?? -1;
    const nextIndex = currentIndex < 0
      ? 0
      : Math.min(activeBook.words.length - 1, Math.max(0, currentIndex + direction));
    const nextWord = activeBook.words[nextIndex];
    if (!nextWord || nextWord.id === selectedId) return;

    selectWord(nextWord.id, "navigation");
    if (detailId) setDetailId(nextWord.id);
    setPendingScrollId(nextWord.id);
  }, [activeBook.words, activeWordIndexById, detailId, page, selectWord, selectedId]);

  const toggleFavorite = useCallback((id) => {
    setStored((current) => {
      const set = new Set(current.favorites);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      return { ...current, favorites: Array.from(set) };
    });
  }, []);

  const toggleFamilyFavorite = useCallback((item) => {
    setStored((current) => {
      const known = allAvailableWords.find((word) => word.id === item.id);
      const word = known || { id: `family-${termKey(item.term)}`, term: item.term, pos: item.pos || "", meaning: item.meaning || "", source: "拓展", roots: [] };
      const favorites = new Set(current.favorites);
      if (favorites.has(word.id)) favorites.delete(word.id);
      else favorites.add(word.id);
      return { ...current, favorites: [...favorites], familyWords: known ? current.familyWords : normalizeFamilyWords([...current.familyWords, word]) };
    });
  }, [allAvailableWords]);

  const { changeShortcut, resetShortcuts, toggleMeanings, playExampleAtIndex } = useReaderShortcuts({ stored, setStored, setDetailTab, selectedWord, page, moveWordSelection, toggleFavorite });

  const openDetail = useCallback((id) => {
    setSelectedId(id);
    setDetailId(id);
    setDetailTab(noteHasContent(stored.notes?.[id]) ? NOTE_TAB : DEFAULT_DETAIL_TAB);
    setStored((current) => (current.meaningsHidden ? current : { ...current, meaningsHidden: true }));
    markViewed(id);
  }, [markViewed, stored.notes]);

  const openWordFromDashboard = useCallback((id) => {
    setPage("words");
    setSelectedId(id);
    setPendingScrollId(id);
    const word = wordById.get(id);
    if (word) speakWord(word.term, stored.accent);
    openDetail(id);
  }, [openDetail, stored.accent, wordById]);

  const openWordFromSearch = useCallback((id) => {
    setPage("words");
    setDetailId(null);
    setPendingScrollId(id);
    selectWord(id);
  }, [selectWord]);

  const addSearchHistory = useCallback((term) => {
    const trimmed = String(term || "").trim();
    if (!trimmed) return;
    setStored((current) => ({
      ...current,
      searchHistory: [trimmed, ...(current.searchHistory || []).filter((h) => h !== trimmed)].slice(0, 30),
    }));
  }, []);

  const removeSearchHistory = useCallback((term) => {
    setStored((current) => ({
      ...current,
      searchHistory: (current.searchHistory || []).filter((h) => h !== term),
    }));
  }, []);

  const clearSearchHistory = useCallback(() => {
    setStored((current) => ({ ...current, searchHistory: [] }));
  }, []);

  const toggleAccent = useCallback(() => {
    setStored((current) => ({ ...current, accent: current.accent === "us" ? "uk" : "us" }));
  }, []);

  const changeSentenceRate = useCallback((value) => {
    setStored((current) => ({ ...current, sentenceRate: normalizeSentenceRate(value) }));
  }, []);

  const changeNote = useCallback((wordId, value) => {
    setStored((current) => {
      const notes = { ...current.notes };
      if (noteHasContent(value)) notes[wordId] = value;
      else delete notes[wordId];
      return { ...current, notes };
    });
  }, []);

  const changeImagery = useCallback((wordId, value) => {
    setStored((current) => {
      const imageries = { ...(current.imageries || {}) };
      if (imageryHasContent(value)) imageries[wordId] = value;
      else delete imageries[wordId];
      return { ...current, imageries };
    });
  }, []);

  const changeBook = useCallback((bookId) => {
    const nextBook = wordBooks.find((book) => book.id === bookId) || wordBooks[0];
    setStored((current) => ({ ...current, activeBookId: nextBook.id, meaningsHidden: true }));
    setSearch("");
    setSelectedId(nextBook.words[0]?.id || "");
    setDetailId(null);
  }, [wordBooks]);

  const importBook = useCallback(async (file) => {
    const { importWordBookFromFile } = await import("../importWordBook");
    const book = await importWordBookFromFile(file);
    setStored((current) => ({
      ...current,
      customBooks: [...(current.customBooks || []).filter((item) => item.id !== book.id), book],
      activeBookId: book.id,
      meaningsHidden: true,
    }));
    setSearch("");
    setSelectedId(book.chapters[0]?.words[0]?.id || "");
    setDetailId(null);
    return book;
  }, []);

  const exportData = useCallback(() => {
    downloadBackup(stored);
  }, [stored]);

  const importData = useCallback(async (file) => {
    const backupState = await readBackupFile(file);
    const restoredBooks = buildWordBooks(backupState.favorites, backupState.customBooks);
    const restoredBook = restoredBooks.find((book) => book.id === backupState.activeBookId) || restoredBooks[0];
    const restoredState = { ...backupState, activeBookId: restoredBook.id };

    setStored(restoredState);
    setSelectedId(restoredBook.words[0]?.id || "");
    setDetailId(null);
    setSearch("");
    setPage("dashboard");
  }, []);

  return {
    page, setPage, setDetailId, setReviewScope, reviewScope, search, setSearch, pendingScrollId, clearPendingScroll,
    stored, setStored, installation, accountUser, syncStatus, syncMessage, flushCloudState, statsRevision, flushStudyEvents,
    wordBooks, wordById, activeBook, selectedWord, detailWord, themeStyle, favoriteSet, detailTab, setDetailTab,
    changeShortcut, resetShortcuts, changeSentenceRate, changeBook, importBook, exportData, importData, recordAttempt,
    addSearchHistory, removeSearchHistory, clearSearchHistory, openWordFromDashboard, openWordFromSearch,
    selectWord, toggleFavorite, toggleFamilyFavorite, toggleMeanings, toggleAccent, toggleWordPosition, openDetail,
    changeNote, changeImagery, playExampleAtIndex,
  };
}
