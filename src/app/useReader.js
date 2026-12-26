import { attachVoices } from "../services/voiceCorrections.js";
import {useInterface} from "../features/interface/preferences.js";
import { changeMark, includesWord, saveLookup } from "../features/vocabulary/notebooks.js";
import { useReaderUI } from "../stores/uiStore.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import { cancelSpeech, configurePronunciation, speakNavigationWord, speakWord } from "../offlineTts.js";
import { readRecording, wordSource } from "../services/leda.js";
import { useAppInstall } from "../appInstall.js";
import { normalizeFamilyWords, termKey } from "../wordFamilies.js";
import { recordSpellingAttempt } from "../spellingRecords.js";
import { noteHasContent } from "../notes.js";
import { imageryHasContent } from "../imagery.js";
import { normalizeSentenceRate } from "../core/readerSettings.js";
import { NOTE_TAB, DEFAULT_DETAIL_TAB, EXAMPLE_TAB } from "../features/vocabulary/tabs.js";
import { useReaderState } from "../services/useReaderState.js";
import { useWordBooks } from "../features/vocabulary/useWordBooks.js";
import { leaveBook, rememberWord, switchDestination } from "../features/vocabulary/bookNavigation.js";
import { useGallery, useCustomArt } from "../features/images/useGallery.js";
import { original } from "../features/images/catalog.js";
import { useMemoryImage } from "../features/vocabulary/useMemoryImage.js";
import { useReaderShortcuts } from "../features/vocabulary/useReaderShortcuts.js";
import { chinaDateKey, chinaDayStart } from "../studyStats.js";
import { effectiveCutoff, enrollCard, isLegacyRecentDue, rate as rateEbbinghausCard } from "../features/studio/schedule.js";

export function useReader(initialCurrentUser) {
  const installation = useAppInstall();
  useEffect(() => attachVoices(initialCurrentUser), [initialCurrentUser]);

  const { local, stored, setStored, cloudReady, accountUser, syncStatus, syncMessage, flushCloudState, flushStudyEvents, statsRevision, migrateViews } = useReaderState(initialCurrentUser);

  const {
    detailId, setDetailId, detailTab, setDetailTab, search, setSearch,
    page, setPage, reviewScope, setReviewScope, pendingScrollId, setPendingScrollId,
  } = useReaderUI(DEFAULT_DETAIL_TAB);

  const { wordBooks, listFavorites, favoriteBook, activeBook, wordById, wordBookById, activeWordIndexById, selectedWord, detailWord, favoriteSet, listIndexes, selectedWordIndex } = useWordBooks(stored, detailId);
  const selectedId = selectedWord?.id;
  const { wordRate, wordRepeat, accent, usWordVoice, ukWordVoice, wordVoices } = stored;
  useEffect(() => {
    configurePronunciation({ wordRate, wordRepeat, usWordVoice, ukWordVoice, wordVoices });
    return cancelSpeech;
  }, [wordRate, wordRepeat, accent, usWordVoice, ukWordVoice, wordVoices]);

  useEffect(() => {
    if (!cloudReady || page !== "words" || selectedWordIndex == null) return;
    if (navigator.onLine === false || navigator.connection?.saveData) return;
    const timer = setTimeout(() => {
      if (document.hidden) return;
      for (const word of activeBook.words.slice(selectedWordIndex, selectedWordIndex + 2)) {
        if (wordSource({ wordVoices, usWordVoice, ukWordVoice }, word.term, accent) === "leda") readRecording(word.term, accent).catch(() => {});
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [wordVoices, usWordVoice, ukWordVoice, accent, activeBook.words, selectedWordIndex, cloudReady, page]);
  const resumed = useRef(false);
  useEffect(() => {
    if (!cloudReady || resumed.current) return;
    resumed.current = true;
    if (stored.startHome) { setPage("studio"); return; }
    if (!accountUser?.transport) return;
    if (!selectedId || stored.bookNavigation.positions[activeBook.id] !== selectedId) return;
    setPendingScrollId(selectedId);
    if (!window.matchMedia("(min-width: 820px)").matches) setDetailId(selectedId);
  }, [cloudReady, accountUser, stored.startHome, setPage, activeBook.id, selectedId, stored.bookNavigation, setDetailId, setPendingScrollId]);

  const { target: quickBook, next: nextBook } = switchDestination(wordBooks, activeBook.id, stored.bookNavigation);
  const setQuickBook = useCallback(targetId => {
    setStored(current => ({ ...current, bookNavigation: { ...current.bookNavigation, targetId } }));
  }, [setStored]);

  const changeBook = useCallback((id) => {
    if (id === activeBook.id || !wordBooks.some(book => book.id === id)) return;
    if (document.querySelector("[data-imagery-editor]") && !window.confirm("联想内容尚未保存，确定放弃修改并切换词书？")) return;
    cancelSpeech();
    setStored(current => leaveBook(current, activeBook.id, selectedId, id));
    setSearch("");
    setDetailId(null);
    setDetailTab(DEFAULT_DETAIL_TAB);
    setPendingScrollId(null);
  }, [activeBook.id, selectedId, setDetailId, setDetailTab, setPendingScrollId, setSearch, setStored, wordBooks]);

  const switchBook = useCallback(() => changeBook(nextBook.id), [changeBook, nextBook.id]);

  const toggleWordPosition = useCallback(() => {
    setStored((current) => ({ ...current, showWordPosition: !current.showWordPosition }));
  }, [setStored]);

  useEffect(() => {
    if (!cloudReady) return;
    migrateViews(() => Object.entries(stored.viewed || {}).filter(([, time]) => Number(time) > 0 && Number(time) <= 8640000000000000).map(([wordId, timestamp]) => {
      const word = wordById.get(wordId);
      const book = wordBookById.get(wordId);
      return { type: "word_viewed", wordId, wordTerm: word?.term || "", bookId: book?.id || "", bookTitle: book?.title || "", occurredAt: Number(timestamp) };
    }));
  }, [cloudReady, migrateViews, stored.viewed, wordBookById, wordById]);

  const clearPendingScroll = useCallback(() => setPendingScrollId(null), [setPendingScrollId]);

  const viewEvent = useCallback((wordId) => {
    const word = wordById.get(wordId);
    const book = wordBookById.get(wordId) || activeBook;
    return {
      type: "word_viewed",
      wordId,
      wordTerm: word?.term || "",
      bookId: book.id,
      bookTitle: book.title,
    };
  }, [activeBook, wordBookById, wordById]);

  const recordAttempt = useCallback((wordId, result, review = false, source = null) => {
    const word = wordById.get(wordId);
    const book = source || wordBookById.get(wordId) || activeBook;
    const at = Date.now();
    const event = {
      type: "spelling_attempt", occurredAt: at,
      wordId,
      wordTerm: word?.term || "",
      bookId: book.id,
      bookTitle: book.title,
      correct: result.correct,
      firstTry: result.firstTry,
      review,
    };
    setStored((current) => ({
      ...current,
      spellingRecords: recordSpellingAttempt(current.spellingRecords, wordId, result, review, at),
    }), { at, events: [event], attempt: { correct: result.correct, firstTry: result.firstTry, input: result.input.slice(0, 200), review } });
  }, [activeBook, setStored, wordBookById, wordById]);

  const dwellSeq = useRef(0);
  const [dwellTarget, setDwellTarget] = useState(null);

  const enrollReview = useCallback((id) => {
    if (!id) return;
    setStored((current) => {
      if (current.cards[id]) return current;
      const now = Date.now();
      const today = chinaDateKey(now);
      const ebbinghausSince = current.ebbinghausSince || chinaDayStart(today);
      return {
        ...current,
        ebbinghausSince,
        cards: { ...current.cards, [id]: enrollCard(now) },
      };
    });
  }, [setStored]);

  const enrollLegacyWords = useCallback((wordIds, dueToday = true) => {
    if (!wordIds?.length) return 0;
    let added = 0;
    setStored((current) => {
      const now = Date.now();
      const today = chinaDateKey(now);
      const ebbinghausSince = current.ebbinghausSince || chinaDayStart(today);
      let cards = current.cards;
      for (const id of wordIds) {
        if (cards[id]) continue;
        if (cards === current.cards) cards = { ...current.cards };
        cards[id] = enrollCard(now, { dueToday });
        added += 1;
      }
      if (cards === current.cards) return current;
      return { ...current, ebbinghausSince, cards };
    });
    return added;
  }, [setStored]);

  const enrollTomorrowWords = useCallback((wordIds) => enrollLegacyWords(wordIds, false), [enrollLegacyWords]);

  const favoriteWords = useCallback((wordIds) => {
    if (!wordIds?.length) return 0;
    let added = 0;
    const targetBookId = favoriteBook.id;
    setStored((current) => {
      let next = current;
      for (const id of wordIds) {
        const updated = changeMark(next, targetBookId, id, true);
        if (updated !== next) {
          next = updated;
          added += 1;
        }
      }
      return next;
    });
    return added;
  }, [favoriteBook.id, setStored]);

  const rateCard = useCallback((wordId, rating, options = {}) => {
    const word = wordById.get(wordId);
    const book = wordBookById.get(wordId) || activeBook;
    const at = Date.now();
    setStored((current) => {
      const today = chinaDateKey(at);
      const ebbinghausSince = current.ebbinghausSince || chinaDayStart(today);
      const previous = current.cards[wordId];
      const legacyDue = options.legacyDue ?? (!previous && isLegacyRecentDue(current.viewed[wordId], effectiveCutoff(current, today), today));
      const nextCard = rateEbbinghausCard(previous, rating, at, { legacyDue });
      const viewedToday = Boolean(current.viewed[wordId] && chinaDateKey(current.viewed[wordId]) === today);
      return {
        ...current,
        ebbinghausSince,
        cards: { ...current.cards, [wordId]: nextCard },
        viewed: viewedToday ? current.viewed : { ...current.viewed, [wordId]: at },
      };
    }, {
      at,
      events: [{
        type: "word_viewed", occurredAt: at, wordId,
        wordTerm: word?.term || "", bookId: book.id, bookTitle: book.title,
        correct: false, firstTry: false, review: false,
      }],
    });
  }, [activeBook, setStored, wordBookById, wordById]);

  useEffect(() => {
    if (page !== "words" || !dwellTarget?.id) return undefined;
    const id = dwellTarget.id;
    const timer = window.setTimeout(() => {
      if (!document.hidden) enrollReview(id);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [dwellTarget, enrollReview, page]);

  const markViewed = useCallback((id) => {
    setDwellTarget({ id, seq: ++dwellSeq.current });
    setStored((current) => {
      const now = Date.now();
      const today = chinaDateKey(now);
      const activeBookId = activeWordIndexById.has(id) ? activeBook.id : wordBookById.get(id)?.id ?? current.activeBookId;
      const bookNavigation = rememberWord(current.bookNavigation, activeBookId, id);
      const meaningsHidden = id !== selectedId || current.meaningsHidden;
      const ebbinghausSince = current.ebbinghausSince || chinaDayStart(today);
      const existingViewed = current.viewed[id];
      const viewedToday = Boolean(existingViewed && chinaDateKey(existingViewed) === today);
      const preserveLegacy = !current.cards[id] && isLegacyRecentDue(existingViewed, ebbinghausSince, today);
      if (
        activeBookId === current.activeBookId &&
        bookNavigation === current.bookNavigation &&
        meaningsHidden === current.meaningsHidden &&
        ebbinghausSince === current.ebbinghausSince &&
        viewedToday &&
        !preserveLegacy
      ) return current;
      return {
        ...current,
        activeBookId, bookNavigation,
        meaningsHidden,
        ebbinghausSince,
        cards: preserveLegacy ? { ...current.cards, [id]: enrollCard(existingViewed, { dueToday: true }) } : current.cards,
        viewed: viewedToday ? current.viewed : { ...current.viewed, [id]: now },
      };
    }, { events: [viewEvent(id)] });
  }, [activeBook.id, activeWordIndexById, selectedId, setStored, viewEvent, wordBookById]);

  // The default or restored word can be studied without first selecting a list row.
  const studyWord = useCallback((id) => {
    if (!id) return;
    const lastView = stored.viewed[id];
    if (!lastView || chinaDateKey(lastView) !== chinaDateKey(Date.now())) markViewed(id);
    enrollReview(id);
  }, [enrollReview, markViewed, stored.viewed]);

  const selectWord = useCallback((id, speechMode = "immediate") => {
    if (id !== selectedId) setDetailTab(current => current === EXAMPLE_TAB ? DEFAULT_DETAIL_TAB : current);
    markViewed(id);
    const word = wordById.get(id);
    if (word) {
      if ((!stored.wordAutoPlay && id !== selectedId) ||
          (speechMode === "navigation" && document.querySelector(".reader-layout.is-focused") && !stored.focusSpeech)) {
        cancelSpeech();
        return;
      }
      if (speechMode === "navigation") speakNavigationWord(word.term, stored.accent);
      else speakWord(word.term, stored.accent);
    }
  }, [markViewed, selectedId, setDetailTab, stored.accent, stored.focusSpeech, stored.wordAutoPlay, wordById]);

  const moveWordSelection = useCallback((direction) => {
    if (page !== "words" || activeBook.words.length === 0) return;
    const currentIndex = selectedWordIndex ?? -1;
    const nextIndex = currentIndex < 0
      ? 0
      : Math.min(activeBook.words.length - 1, Math.max(0, currentIndex + direction));
    const nextWord = activeBook.words[nextIndex];
    if (!nextWord || nextWord.id === selectedId) return;

    selectWord(nextWord.id, "navigation");
    if (detailId) setDetailId(nextWord.id);
    setPendingScrollId(nextWord.id);
  }, [activeBook.words, selectedWordIndex, detailId, page, selectWord, selectedId, setDetailId, setPendingScrollId]);

  const {notify}=useInterface();
  const defaultFavoriteId=favoriteBook.id;
  const {favorites:favoriteIds,bookMarks}=stored;
  const toggleFavorite = useCallback((id, target = defaultFavoriteId, added) => {
    const had=includesWord({favorites:favoriteIds,bookMarks},target,id);
    const next=added??!had;
    if(next===had)return;
    setStored(current=>changeMark(current,target,id,next));
    const name=wordBooks.find(b=>b.id===target)?.title||"生词本";
    notify((wordById.get(id)?.term||"词条")+(next?" 已加入":" 已移出")+"「"+name+"」",()=>{
      setStored(current=>includesWord(current,target,id)===next?changeMark(current,target,id,had):current);
    });
  }, [setStored,defaultFavoriteId,notify,favoriteIds,bookMarks,wordBooks,wordById]);

  const onSaveLookup = useCallback((book,word,added) => {
    setStored(current=>saveLookup(current,book,word,added));
  },[setStored]);
  const createNotebook = useCallback(title=>{
    const id="notebook-"+crypto.randomUUID();
    setStored(current=>({...current,notebooks:{...current.notebooks,[id]:title}}));
  },[setStored]);

  const toggleFamilyFavorite = useCallback((item) => {
    setStored((current) => {
      const known = wordById.get(item.id);
      const word = known || { id: `family-${termKey(item.term)}`, term: item.term, pos: item.pos || "", meaning: item.meaning || "", source: "拓展", roots: [] };
      return { ...changeMark(current,defaultFavoriteId,word.id), familyWords: known ? current.familyWords : normalizeFamilyWords([...current.familyWords, word]) };
    });
  }, [setStored, wordById, defaultFavoriteId]);

  const flag = key => accountUser?.transport
    ? [stored[key], () => setStored(current => ({ ...current, [key]: !current[key] }))]
    : null;
  useEffect(() => {
    if (page !== "words" || !navigator.onLine || navigator.connection?.saveData || !stored.expandMemoryImages) return;
    const next = activeBook.words[selectedWordIndex + 1];
    const src = next && original(next)?.src;
    if (!src) return;
    const timer = window.setTimeout(() => {
      const image = new Image();
      image.fetchPriority = "low";
      image.src = src;
    }, 650);
    return () => window.clearTimeout(timer);
  }, [activeBook.words, selectedWordIndex, stored.expandMemoryImages, page]);
  const gallery = useGallery(accountUser);
  const customArt = useCustomArt(gallery, detailWord || selectedWord);
  // In direct mode, hiding a definition is a temporary action for this word on this device.
  const [hiddenFor, setHiddenFor] = useState(null);
  const wordId = detailWord?.id ?? selectedId;
  const bookId = activeBook.id;
  const direct = stored.directMeanings;
  const hiddenHere = hiddenFor?.bookId === bookId && hiddenFor?.wordId === wordId;
  if (hiddenFor && (!direct || !hiddenHere)) setHiddenFor(null);
  const meaningsHidden = direct ? hiddenHere : stored.meaningsHidden;
  const toggleMeanings = useCallback(() => {
    setDetailTab(current => current === EXAMPLE_TAB ? DEFAULT_DETAIL_TAB : current);
    if (meaningsHidden && wordId) studyWord(wordId);
    if (direct) setHiddenFor(current => current ? null : { bookId, wordId });
    else setStored(current => ({ ...current, meaningsHidden: !current.meaningsHidden }));
  }, [direct, bookId, wordId, meaningsHidden, studyWord, setDetailTab, setStored]);
  const memoryImage = useMemoryImage(detailWord || selectedWord, meaningsHidden, flag("expandMemoryImages"), customArt);
  const { shortcutKeys, changeShortcut, resetShortcuts, playExampleAtIndex } = useReaderShortcuts({
    stored, setStored, setDetailTab, selectedWord, page, moveWordSelection, toggleFavorite, toggleMeanings, toggleMemoryImage: memoryImage.toggle, switchBook,
  });

  const openDetail = useCallback((id) => {
    setDetailId(window.matchMedia("(min-width: 820px)").matches ? null : id);
    setDetailTab(noteHasContent(stored.notes?.[id]) ? NOTE_TAB : DEFAULT_DETAIL_TAB);
    markViewed(id);
    enrollReview(id);
  }, [enrollReview, markViewed, setDetailId, setDetailTab, stored.notes]);

  const openWordFromDashboard = useCallback((id) => {
    setPage("words");
    setPendingScrollId(id);
    const word = wordById.get(id);
    if (word && stored.wordAutoPlay) speakWord(word.term, stored.accent);
    else cancelSpeech();
    openDetail(id);
  }, [openDetail, setPage, setPendingScrollId, stored.accent, stored.wordAutoPlay, wordById]);

  const openWordFromSearch = useCallback((id) => {
    setPage("words");
    setDetailId(null);
    setPendingScrollId(id);
    selectWord(id);
  }, [selectWord, setDetailId, setPage, setPendingScrollId]);

  const addSearchHistory = useCallback((term) => {
    const trimmed = String(term || "").trim();
    if (!trimmed) return;
    setStored((current) => ({
      ...current,
      searchHistory: [trimmed, ...(current.searchHistory || []).filter((h) => h !== trimmed)].slice(0, 30),
    }));
  }, [setStored]);

  const removeSearchHistory = useCallback((term) => {
    setStored((current) => ({
      ...current,
      searchHistory: (current.searchHistory || []).filter((h) => h !== term),
    }));
  }, [setStored]);

  const clearSearchHistory = useCallback(() => {
    setStored((current) => ({ ...current, searchHistory: [] }));
  }, [setStored]);

  const toggleAccent = useCallback(() => {
    setStored((current) => ({ ...current, accent: current.accent === "us" ? "uk" : "us" }));
  }, [setStored]);

  const changeSentenceRate = useCallback((value) => {
    setStored((current) => ({ ...current, sentenceRate: normalizeSentenceRate(value) }));
  }, [setStored]);

  const changeNote = useCallback((wordId, value) => {
    setStored((current) => {
      const notes = { ...current.notes };
      if (noteHasContent(value)) notes[wordId] = value;
      else delete notes[wordId];
      return { ...current, notes };
    });
  }, [setStored]);

  const changeImagery = useCallback((wordId, value) => {
    setStored((current) => {
      const imageries = { ...(current.imageries || {}) };
      if (imageryHasContent(value)) imageries[wordId] = value;
      else delete imageries[wordId];
      return { ...current, imageries };
    });
  }, [setStored]);

  const importBook = useCallback(async (file) => {
    const { importWordBookFromFile } = await import("../importWordBook");
    const book = await importWordBookFromFile(file);
    await setStored((current) => ({
      ...leaveBook(current, activeBook.id, selectedId, book.id),
      customBooks: [...(current.customBooks || []).filter((item) => item.id !== book.id), book],
    }));
    setSearch("");
    setPendingScrollId(null);
    setDetailId(null);
    return book;
  }, [activeBook.id, selectedId, setDetailId, setPendingScrollId, setSearch, setStored]);

  const exportData = local.exportBackup;

  const importData = useCallback(async file => {
    if (!await local.restore(file)) return false;
    setPendingScrollId(null);
    setDetailId(null);
    setSearch("");
    setPage("dashboard");
    return true;
  }, [local, setDetailId, setPage, setPendingScrollId, setSearch]);

  return {
    page, setPage, setDetailId, setReviewScope, reviewScope, search, setSearch, pendingScrollId, clearPendingScroll,
    gallery, cloudReady, hintPreference: flag("hideShortcutHints"), local, stored, setStored, installation, accountUser, syncStatus, syncMessage, flushCloudState, statsRevision, flushStudyEvents,
    wordBooks, listFavorites, favoriteBook, wordById, activeBook, selectedWord, detailWord, listIndexes, selectedWordIndex, favoriteSet, detailTab, setDetailTab,
    quickBook, nextBook, setQuickBook, switchBook,
    memoryImage, shortcutKeys, changeShortcut, resetShortcuts, changeSentenceRate, changeBook, importBook, exportData, importData, recordAttempt,
    addSearchHistory, removeSearchHistory, clearSearchHistory, openWordFromDashboard, openWordFromSearch,
    moveWordSelection, detailIndex: activeWordIndexById.get(detailId) ?? -1,
    selectWord, onSaveLookup, createNotebook, toggleFavorite, toggleFamilyFavorite, meaningsHidden, toggleMeanings, toggleAccent, toggleWordPosition, openDetail,
    studyWord, enrollLegacyWords, enrollTomorrowWords, favoriteWords, rateCard,
    changeNote, changeImagery, playExampleAtIndex,
  };
}
