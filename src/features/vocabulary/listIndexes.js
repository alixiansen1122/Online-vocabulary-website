export function buildListIndexes(chapters) {
  const items = [];
  const byWordId = new Map();
  const byChapterId = new Map();
  chapters.forEach((chapter, chapterIndex) => {
    if (!chapter.words.length && chapter.id === "favorites") return;
    byChapterId.set(chapter.id, items.length);
    items.push({ type: "chapter", key: "chapter-" + chapter.id, chapter, chapterIndex });
    chapter.words.forEach((word, wordIndex) => {
      byWordId.set(word.id, items.length);
      items.push({
        type: "word",
        key: "word-" + word.id,
        word,
        chapterId: chapter.id,
        position: { title: chapter.title, chapterNumber: chapterIndex + 1, wordNumber: wordIndex + 1, chapterTotal: chapter.words.length },
      });
    });
  });
  return { items, byWordId, byChapterId };
}
