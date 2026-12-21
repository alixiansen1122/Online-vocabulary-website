import { useMemo } from "react";
import { buildListIndexes } from "./listIndexes.js";
import { buildStudyBooks, buildWordBooks } from "../../core/vocabulary.js";

export function useWordBooks(stored, detailId) {

  const studyBooks = useMemo(() => buildStudyBooks(stored.customBooks), [stored.customBooks]);
  const wordBooks = useMemo(() => buildWordBooks(stored.favorites, stored.customBooks, stored.familyWords, studyBooks), [studyBooks, stored.favorites, stored.customBooks, stored.familyWords]);
  const activeBook = useMemo(
    () => wordBooks.find((book) => book.id === stored.activeBookId) || wordBooks[0],
    [stored.activeBookId, wordBooks]
  );
  const wordById = useMemo(() => {
    const byId = new Map();
    for (const book of studyBooks) for (const word of book.words) byId.set(word.id, word);
    for (const word of stored.familyWords) byId.set(word.id, word);
    return byId;
  }, [studyBooks, stored.familyWords]);
  const wordBookById = useMemo(() => {
    const byId = new Map();
    studyBooks.forEach((book) => {
      const reference = { id: book.id, title: book.title };
      book.words.forEach((word) => {
        if (!byId.has(word.id)) byId.set(word.id, reference);
      });
    });
    return byId;
  }, [studyBooks]);
  const activeWordIndexById = useMemo(
    () => new Map(activeBook.words.map((word, index) => [word.id, index])),
    [activeBook.words],
  );
  const selectedId = stored.bookNavigation.positions[activeBook.id];
  const effectiveSelectedId = activeWordIndexById.has(selectedId) ? selectedId : activeBook.words[0]?.id;
  const selectedWordIndex = activeWordIndexById.get(effectiveSelectedId);
  const selectedWord = selectedWordIndex === undefined ? undefined : activeBook.words[selectedWordIndex];
  const detailWord = useMemo(() => wordById.get(detailId), [detailId, wordById]);
  const favoriteSet = useMemo(() => new Set(stored.favorites), [stored.favorites]);
  const listIndexes = useMemo(() => buildListIndexes(activeBook.chapters), [activeBook.chapters]);

  return { wordBooks, activeBook, wordById, wordBookById, activeWordIndexById, selectedWord, detailWord, favoriteSet, listIndexes, selectedWordIndex };
}
