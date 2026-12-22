import { chapterLabel } from "../../core/chapterLabel.ts";
import type { Chapter, Word } from "../../core/model.ts";

const IPA_CHAR_RE = /[ˈˌːæɑɒɔəɜɚɝɪʊʌθðʃʒŋɡɛ]/i;
const PART_OF_SPEECH = /^(?:(?:abbr|adj|adv|aux|conj|det|int|n|num|phr|pl|prep|pron|v|vi|vt)\.\s*)+/i;
const PAGE_SIZE = 200;
const CACHE_SIZE = 12;

type Entry = {
  word: Word;
  chapterTitle: string;
  indexOrder: number;
  term: string;
  meaning: string;
  phonetic: string;
  parts?: string[];
  segments?: string[];
  clean?: string;
};

function stripPhoneticDelimiters(value: string) {
  return value.toLowerCase().replace(/[/[\]ˈˌ'.,\s()-]+/g, "");
}

// Avoid splitting thousands of strings on every mount. Only a substring hit
// can rank as an exact segment or a prefix of one.
function rank(entry: Entry, query: string, clean: string) {
  if (entry.term === query) return 0;
  if (entry.term.startsWith(query)) return 1;
  if (entry.term.includes(query)) {
    entry.parts ??= entry.term.split(/[\s\-/]+/);
    return entry.parts.some(part => part.startsWith(query)) ? 2 : 3;
  }
  if (entry.meaning.includes(query)) {
    entry.segments ??= entry.meaning.split(/[；;，,、（）()【】\n]+/).map(item => item.trim());
    if (entry.segments.includes(query)) return 4;
    return entry.segments.some(segment => segment.startsWith(query)) ? 5 : 6;
  }
  if (entry.phonetic.includes(query)) return 7;
  if (clean) {
    entry.clean ??= stripPhoneticDelimiters(entry.phonetic);
    if (entry.clean.includes(clean)) return 8;
  }
  return -1;
}

export function buildSearchIndex(chapters: Chapter[]) {
  const index: Entry[] = [];
  chapters.forEach((chapter, chapterIndex) => {
    const chapterTitle = chapterLabel(chapter, chapterIndex);
    chapter.words.forEach((word, wordIndex) => {
      index.push({
        word, chapterTitle, indexOrder: chapterIndex * 10000 + wordIndex,
        term: String(word.term || "").toLowerCase(),
        meaning: ((word.meaning || "") + " " + (word.rawMeaning || "")).replace(PART_OF_SPEECH, "").toLowerCase(),
        phonetic: [word.phoneticUs, word.phoneticUk, word.phonetic].filter(Boolean).join(" ").toLowerCase(),
      });
    });
  });
  return index;
}

function ranked(index: Entry[], query: string) {
  const hasDelimiters = /^[/[]|[/\]]$/.test(query);
  const clean = stripPhoneticDelimiters(query);
  const phonetic = (hasDelimiters && clean.length >= 2) || IPA_CHAR_RE.test(query) ? clean : "";
  const matches: { entry: Entry; rank: number }[] = [];
  if (!query) return matches;
  for (const entry of index) {
    const score = rank(entry, query, phonetic);
    if (score >= 0) matches.push({ entry, rank: score });
  }
  matches.sort((a, b) => a.rank - b.rank ||
    (a.rank <= 3 ? a.entry.term.length - b.entry.term.length : 0) ||
    a.entry.indexOrder - b.entry.indexOrder);
  return matches;
}

function result({ entry }: { entry: Entry }) {
  return { ...entry.word, chapterTitle: entry.chapterTitle };
}

export function searchWords(index: Entry[], query: string) {
  return ranked(index, query.trim().toLowerCase()).map(result);
}

export type SearchPageResult = { total: number; visible: ReturnType<typeof result>[] };
type SearchCache = { index: Entry[]; recent: Map<string, SearchPageResult> };
// A backup restore may reuse a book ID. Its new chapters must get a fresh index.
const books = new WeakMap<Chapter[], SearchCache>();
export const emptyResults: SearchPageResult = { total: 0, visible: [] };

export function searchPage(chapters: Chapter[], value: string): SearchPageResult {
  const query = value.trim().toLowerCase();
  // Prepare the index when search opens so the first keystroke only ranks matches.
  let book = books.get(chapters);
  if (!book) {
    book = { index: buildSearchIndex(chapters), recent: new Map() };
    books.set(chapters, book);
  }
  if (!query) return emptyResults;
  const cached = book.recent.get(query);
  if (cached) return cached;
  const matches = ranked(book.index, query);
  const page = { total: matches.length, visible: matches.slice(0, PAGE_SIZE).map(result) };
  if (book.recent.size >= CACHE_SIZE) book.recent.delete(book.recent.keys().next().value!);
  book.recent.set(query, page);
  return page;
}
