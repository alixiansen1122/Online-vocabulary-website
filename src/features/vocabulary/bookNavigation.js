import { FAVORITES_BOOK_ID } from "../../core/vocabulary.js";

// Use book and word IDs, since the same word can occur in the main list and favorites.
export function rememberWord(navigation, bookId, wordId) {
  if (!wordId || navigation.positions[bookId] === wordId) return navigation;
  return { ...navigation, positions: { ...navigation.positions, [bookId]: wordId } };
}

export function switchDestination(books, activeId, navigation) {
  const target = books.find(book => book.id === navigation.targetId)
    ?? books.find(book => book.id === FAVORITES_BOOK_ID);
  const next = target.id === activeId
    ? books.find(book => book.id === navigation.returnId && book.id !== activeId)
      ?? books.find(book => book.id !== activeId)
    : target;
  return { target, next };
}

export function leaveBook(state, bookId, wordId, nextId) {
  if (bookId === nextId) return state;
  return {
    ...state,
    activeBookId: nextId,
    meaningsHidden: true,
    bookNavigation: { ...rememberWord(state.bookNavigation, bookId, wordId), returnId: bookId },
  };
}
