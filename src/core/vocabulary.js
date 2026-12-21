import bbdcBook from "../data/bbdc-yszch.json" with { type: "json" };
import { createSynonymLookup } from "../synonyms.js";
import reviewedSynonyms from "../data/reviewed-synonyms.json" with { type: "json" };
import wordFamilies from "../data/word-families.json" with { type: "json" };
import { createFamilyLookup } from "../wordFamilies.js";

const SAMPLE_CHAPTERS = [];

const IMPORTED_CHAPTERS = Array.isArray(bbdcBook.chapters) ? bbdcBook.chapters : [];
const ORIGINAL_BOOK_CHAPTERS = [
  { title: "自然地理", start: "atmosphere", end: "petroleum" },
  { title: "植物研究", start: "photosynthesis", end: "optimal" },
  { title: "动物保护", start: "biologist", end: "shepherd" },
  { title: "太空探索", start: "galaxy", end: "hopeless" },
  { title: "学校教育", start: "education", end: "fee" },
  { title: "科技发明", start: "technology", end: "circumstance" },
  { title: "文化历史", start: "culture", end: "adversity" },
  { title: "语言演化", start: "language", end: "contention" },
  { title: "娱乐运动", start: "medium", end: "bow" },
  { title: "物品材料", start: "stuff", end: "durable" },
  { title: "时尚潮流", start: "fashion", end: "slight" },
  { title: "饮食健康", start: "food", end: "slice" },
  { title: "建筑场所", start: "architecture", end: "internal" },
  { title: "交通旅行", start: "navigate", end: "swift" },
  { title: "国家政府", start: "republic", end: "germany" },
  { title: "社会经济", start: "economy", end: "collaborate" },
  { title: "法律法规", start: "law", end: "instruct" },
  { title: "沙场争锋", start: "violence", end: "veteran" },
  { title: "社会角色", start: "pioneer", end: "coward" },
  { title: "行为动作", start: "act", end: "sideways" },
  { title: "身心健康", start: "feel", end: "stereotype" },
  { title: "时间日期", start: "daily", end: null },
];

function groupOriginalBookChapters(sourceChapters) {
  const words = sourceChapters.flatMap((chapter) => chapter.words || []);
  if (words.length === 0) return sourceChapters;

  const normalizedTerm = (word) => String(word?.term || "").trim().toLowerCase();
  const chapters = [];
  let cursor = 0;

  for (const [index, definition] of ORIGINAL_BOOK_CHAPTERS.entries()) {
    const start = words.findIndex((word, wordIndex) => wordIndex >= cursor && normalizedTerm(word) === definition.start);
    const end = definition.end
      ? words.findIndex((word, wordIndex) => wordIndex >= start && normalizedTerm(word) === definition.end)
      : words.length - 1;

    if (start !== cursor || end < start) return sourceChapters;

    const chapterWords = words.slice(start, end + 1);
    chapters.push({
      id: `chapter-${String(index + 1).padStart(2, "0")}`,
      title: `Chapter ${index + 1} ${definition.title}`,
      declaredCount: chapterWords.length,
      words: chapterWords,
    });
    cursor = end + 1;
  }

  return cursor === words.length ? chapters : sourceChapters;
}

const CHAPTERS = IMPORTED_CHAPTERS.length > 0 ? groupOriginalBookChapters(IMPORTED_CHAPTERS) : SAMPLE_CHAPTERS;
const BOOK_TITLE = bbdcBook.title || "IELTS Vocabulary";
const BOOK_TOTAL = bbdcBook.declaredTotal || CHAPTERS.reduce((total, chapter) => total + chapter.words.length, 0);

function flattenWords() {
  return CHAPTERS.flatMap((chapter) => chapter.words.map((word) => ({ ...word, chapterId: chapter.id })));
}

export const ALL_WORDS = flattenWords();
export const FAMILY_LOOKUP = createFamilyLookup(ALL_WORDS, wordFamilies);
export const SYNONYM_LOOKUP = createSynonymLookup(ALL_WORDS, reviewedSynonyms);
export const MAIN_BOOK_ID = "main";
export const FAVORITES_BOOK_ID = "favorites";

function flattenBookWords(book) {
  return book.chapters.flatMap((chapter) => chapter.words.map((word) => ({ ...word, chapterId: chapter.id })));
}

export function buildStudyBooks(customBooks = []) {
  const importedBooks = customBooks
    .filter((book) => Array.isArray(book.chapters))
    .map((book) => {
      const words = flattenBookWords(book);
      return {
        id: book.id,
        title: book.title || "\u5bfc\u5165\u8bcd\u4e66",
        total: book.declaredTotal || words.length,
        words,
        chapters: book.chapters,
        emptyText: "\u6682\u65e0\u8bcd\u6761",
      };
    });
  return [
    {
      id: MAIN_BOOK_ID,
      title: BOOK_TITLE,
      total: BOOK_TOTAL,
      words: ALL_WORDS,
      chapters: CHAPTERS,
      emptyText: "\u6682\u65e0\u8bcd\u6761",
    },
    ...importedBooks,
  ];
}

export function buildWordBooks(favorites, customBooks = [], familyWords = [], studyBooks = buildStudyBooks(customBooks)) {
  const favoriteSet = new Set(favorites);
  const allWords = [...studyBooks.flatMap((book) => book.words), ...familyWords];
  const favoriteWords = allWords.filter((word) => favoriteSet.has(word.id));

  return [
    ...studyBooks,
    {
      id: FAVORITES_BOOK_ID,
      title: "\u751f\u8bcd\u672c",
      total: favoriteWords.length,
      words: favoriteWords,
      chapters: [
        {
          id: FAVORITES_BOOK_ID,
          title: "\u751f\u8bcd\u672c",
          declaredCount: favoriteWords.length,
          words: favoriteWords,
        },
      ],
      emptyText: "\u8fd8\u6ca1\u6709\u6536\u85cf\u751f\u8bcd",
    },
  ];
}

export { chapterLabel } from "./chapterLabel.ts";

export function phoneticFor(word, accent) {
  if (accent === "uk") return word.phoneticUk || word.phoneticUs || word.phonetic || "";
  return word.phoneticUs || word.phoneticUk || word.phonetic || "";
}
