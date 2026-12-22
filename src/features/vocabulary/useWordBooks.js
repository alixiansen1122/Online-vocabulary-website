import { destination, groupMarks, withNotebooks } from "./notebooks.js";
import { useMemo } from "react";
import { buildListIndexes } from "./listIndexes.js";
import { buildStudyBooks, buildWordBooks } from "../../core/vocabulary.js";

const empty=[];
export function useWordBooks(stored, detailId) {

  const studyBooks = useMemo(() => buildStudyBooks(stored.customBooks), [stored.customBooks]);
  const wordById = useMemo(() => {
    const byId = new Map();
    for (const book of studyBooks) for (const word of book.words) byId.set(word.id, word);
    for (const word of stored.familyWords) byId.set(word.id, word);
    for (const word of Object.values(stored.lookupWords)) byId.set(word.id,word);
    return byId;
  }, [studyBooks, stored.familyWords, stored.lookupWords]);
  const grouped = useMemo(()=>groupMarks(stored.bookMarks),[stored.bookMarks]);
  const wordBooks = useMemo(() => {
    const extras=[...stored.familyWords,...Object.values(stored.lookupWords)];
    const books=buildWordBooks(stored.favorites,stored.customBooks,extras,studyBooks);
    return withNotebooks(books,stored.notebooks,grouped,wordById);
  }, [stored.favorites,stored.customBooks,stored.familyWords,stored.lookupWords,stored.notebooks,studyBooks,grouped,wordById]);
  const activeBook = useMemo(
    () => wordBooks.find((book) => book.id === stored.activeBookId) || wordBooks[0],
    [stored.activeBookId, wordBooks]
  );
  const favoriteBook=destination(wordBooks,stored.favoriteBookId);
  const listFavorites=favoriteBook.id==="favorites"?stored.favorites:grouped.get(favoriteBook.id) || empty;
  const wordBookById = useMemo(() => {
    const byId = new Map();
    wordBooks.forEach((book) => {
      const reference = { id: book.id, title: book.title };
      book.words.forEach((word) => {
        if (!byId.has(word.id)) byId.set(word.id, reference);
      });
    });
    return byId;
  }, [wordBooks]);
  const activeWordIndexById = useMemo(
    () => new Map(activeBook.words.map((word, index) => [word.id, index])),
    [activeBook.words],
  );
  const selectedId = stored.bookNavigation.positions[activeBook.id];
  const effectiveSelectedId = activeWordIndexById.has(selectedId) ? selectedId : activeBook.words[0]?.id;
  const selectedWordIndex = activeWordIndexById.get(effectiveSelectedId);
  const selectedWord = selectedWordIndex === undefined ? undefined : activeBook.words[selectedWordIndex];
  const detailWord = useMemo(() => wordById.get(detailId), [detailId, wordById]);
  const favoriteSet = useMemo(() => new Set(listFavorites), [listFavorites]);
  const listIndexes = useMemo(() => buildListIndexes(activeBook.chapters), [activeBook.chapters]);

  return { wordBooks, listFavorites, favoriteBook, activeBook, wordById, wordBookById, activeWordIndexById, selectedWord, detailWord, favoriteSet, listIndexes, selectedWordIndex };
}
