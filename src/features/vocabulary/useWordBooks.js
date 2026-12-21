import { useMemo } from "react";
import { readerThemeStyle } from "../../core/readerSettings.js";
import { buildStudyBooks, buildWordBooks } from "../../core/vocabulary.js";

export function useWordBooks(stored, selectedId, detailId) {

  const studyBooks = useMemo(() => buildStudyBooks(stored.customBooks), [stored.customBooks]);
  const wordBooks = useMemo(() => buildWordBooks(stored.favorites, stored.customBooks, stored.familyWords, studyBooks), [studyBooks, stored.favorites, stored.customBooks, stored.familyWords]);
  const activeBook = useMemo(
    () => wordBooks.find((book) => book.id === stored.activeBookId) || wordBooks[0],
    [stored.activeBookId, wordBooks]
  );
  const allAvailableWords = useMemo(() => {
    const byId = new Map();
    studyBooks.forEach((book) => {
      book.words.forEach((word) => byId.set(word.id, word));
    });
    stored.familyWords.forEach((word) => byId.set(word.id, word));
    return Array.from(byId.values());
  }, [studyBooks, stored.familyWords]);
  const wordById = useMemo(() => new Map(allAvailableWords.map((word) => [word.id, word])), [allAvailableWords]);
  const wordBookById = useMemo(() => {
    const byId = new Map();
    studyBooks.forEach((book) => {
      book.words.forEach((word) => {
        if (!byId.has(word.id)) byId.set(word.id, { id: book.id, title: book.title });
      });
    });
    return byId;
  }, [studyBooks]);
  const activeWordIndexById = useMemo(
    () => new Map(activeBook.words.map((word, index) => [word.id, index])),
    [activeBook.words],
  );
  const effectiveSelectedId = activeWordIndexById.has(selectedId) ? selectedId : activeBook.words[0]?.id;
  const selectedWordIndex = activeWordIndexById.get(effectiveSelectedId);
  const selectedWord = selectedWordIndex === undefined ? undefined : activeBook.words[selectedWordIndex];
  const detailWord = useMemo(() => wordById.get(detailId), [detailId, wordById]);
  const favoriteSet = useMemo(() => new Set(stored.favorites), [stored.favorites]);
  const themeStyle = useMemo(() => readerThemeStyle(stored.backgroundColor), [stored.backgroundColor]);

  return { wordBooks, activeBook, allAvailableWords, wordById, wordBookById, activeWordIndexById, selectedWord, detailWord, favoriteSet, themeStyle };
}
