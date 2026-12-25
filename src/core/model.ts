import type { ReviewRecord } from "./reviewScheduler.ts";
import type { createRichNote } from "../notes.js";

export type Word = {
  id: string;
  term: string;
  meaning?: string;
  rawMeaning?: string;
  phonetic?: string;
  phoneticUk?: string;
  phoneticUs?: string;
  [key: string]: unknown;
};
export type Chapter = { id: string; title: string; declaredCount?: number; words: Word[] };
export type Book = { id: string; title: string; declaredTotal?: number; chapters: Chapter[] };
export type Note = ReturnType<typeof createRichNote>;
export type Imagery = { core: string; detail: string; updatedAt: number };
export interface Settings {
  showWordPosition: boolean;
  meaningsHidden: boolean;
  directMeanings: boolean;
  exampleBookId: string;
  favoriteBookId: string;
  spellingSeparated: boolean;
  dailyNew: number;
  dailyReview: number;
  dailyDot: boolean;
  ebbinghausSince: number;
  startHome: boolean;
  mobileAction: string;
  autoAdvance: boolean;
  termScale: number;
  meaningScale: number;
  exampleScale: number;
  spellingScale: number;
  artScale: number;
  plainTerm: boolean;
  focusSpeech: boolean;
  focusReveal: boolean;
  backgroundColor: string;
  savedColors: string[];
  quickTheme: boolean;
  expandMemoryImages: boolean;
  hideShortcutHints: boolean;
  ledaNotice: number; // 0: legacy, 1: switched, 2: acknowledged
  accent: "uk" | "us";
  sentenceRate: number;
  usWordVoice: "browser" | "leda";
  ukWordVoice: "browser" | "leda";
  wordVoices: Record<string, "browser" | "leda">;
  swipeWords: boolean;
  oneHanded: boolean;
  thumbAction: "voice" | "meaning" | "favorite" | "compare";
  wordRate: number;
  wordRepeat: number;
  wordAutoPlay: boolean;
  activeBookId: string;
  bookNavigation: { targetId: string; returnId: string; positions: Record<string, string> };
  searchHistory: string[];
  shortcutKeys: Record<string, string>;
}
export interface ReaderState extends Settings {
  favorites: string[];
  notebooks: Record<string, string>;
  bookMarks: Record<string, boolean>;
  lookupWords: Record<string, Word>;
  cards: Record<string, Record<string, number>>;
  viewed: Record<string, number>;
  spellingRecords: Record<string, ReviewRecord>;
  notes: Record<string, Note>;
  noteConflicts: Record<string, Note[]>;
  imageries: Record<string, Imagery>;
  customBooks: Book[];
  familyWords: Word[];
}
export type StudyEvent = {
  id: string;
  type: "word_viewed" | "spelling_attempt";
  occurredAt: number;
  wordId: string;
  wordTerm: string;
  bookId: string;
  bookTitle: string;
  correct: boolean;
  firstTry: boolean;
  review: boolean;
};
