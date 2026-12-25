import { z } from "zod";
import { normalizeSpellingRecords } from "../spellingRecords.js";
import { normalizeFamilyWords } from "../wordFamilies.js";
import { normalizeNotes } from "../notes.js";
import { normalizeImageries } from "../imagery.js";
import { DEFAULT_BACKGROUND_COLOR, DEFAULT_SENTENCE_RATE, DEFAULT_SHORTCUT_KEYS, VOICE_OPTIONS, isRecord, normalizeShortcutKeys, normalizeSavedColors, normalizeBackgroundColor, normalizeSentenceRate } from "../core/readerSettings.js";
const scale = value => Number.isFinite(value) ? Math.max(80, Math.min(140, Math.round(value))) : 100;
const MAIN_BOOK_ID = "main";

export const STORAGE_KEY = "offline_vocab_reader_v1";
export const CLOUD_DIRTY_KEY = "offline_vocab_reader_cloud_dirty_v1";

const BACKUP_FORMAT = "word-memory-web-backup";
const BACKUP_VERSION = 2;

export function defaultState() {
  return {
    favorites: [], notebooks: {}, bookMarks: {}, lookupWords: {},
    exampleBookId: "favorites", favoriteBookId: "favorites",
    viewed: {},
    spellingRecords: {},
    notes: {},
    cards: {}, dailyNew: 15, dailyReview: 30, dailyDot: false, ebbinghausSince: 0, startHome: false, mobileAction: "stats",
    noteConflicts: {},
    imageries: {},
    customBooks: [],
    familyWords: [],
    showWordPosition: true,
    meaningsHidden: true,
    directMeanings: false,
    spellingSeparated: true,
    autoAdvance: false, plainTerm: false, focusSpeech: true, focusReveal: false,
    termScale: 100, meaningScale: 100, exampleScale: 100, spellingScale: 100, artScale: 100,
    backgroundColor: DEFAULT_BACKGROUND_COLOR,
    savedColors: [],
    quickTheme: false, expandMemoryImages: true, hideShortcutHints: false, ledaNotice: 0,
    accent: "us",
    usWordVoice: /** @type {const} */ ("browser"), ukWordVoice: /** @type {const} */ ("leda"),
    wordVoices: {}, swipeWords: true, oneHanded: false, thumbAction: "voice",
    wordRate: 1, wordRepeat: 1, wordAutoPlay: true,
    sentenceRate: DEFAULT_SENTENCE_RATE,
    activeBookId: MAIN_BOOK_ID,
    bookNavigation: { targetId: "favorites", returnId: MAIN_BOOK_ID, positions: {} },
    searchHistory: [],
    shortcutKeys: { ...DEFAULT_SHORTCUT_KEYS },
  };
}

export function normalizeBackupState(value) {
  if (!isRecord(value)) throw new Error("备份数据格式不正确");

  const defaults = defaultState();
  return {
    ...defaults,
    notebooks: isRecord(value.notebooks) ? value.notebooks : {},
    bookMarks: isRecord(value.bookMarks) ? value.bookMarks : {},
    lookupWords: isRecord(value.lookupWords) ? value.lookupWords : {},
    exampleBookId: value.exampleBookId || "favorites",
    favoriteBookId: value.favoriteBookId || "favorites",
    favorites: Array.isArray(value.favorites) ? value.favorites.filter((item) => typeof item === "string") : [],
    viewed: isRecord(value.viewed) ? value.viewed : {},
    spellingRecords: normalizeSpellingRecords(value.spellingRecords),
    familyWords: normalizeFamilyWords(value.familyWords),
    notes: normalizeNotes(value.notes),
    cards: isRecord(value.cards) ? value.cards : {},
    dailyDot: value.dailyDot === true,
    ebbinghausSince: Number.isSafeInteger(value.ebbinghausSince) && value.ebbinghausSince > 0 && value.ebbinghausSince <= 8640000000000000 ? value.ebbinghausSince : 0,
    startHome: value.startHome === true,
    mobileAction: ["stats", "home", "reading", "quiz"].includes(value.mobileAction) ? value.mobileAction : "stats",
    dailyNew: goal(value.dailyNew, 15), dailyReview: goal(value.dailyReview, 30),
    noteConflicts: isRecord(value.noteConflicts) ? value.noteConflicts : {},
    imageries: normalizeImageries(value.imageries),
    customBooks: Array.isArray(value.customBooks) ? value.customBooks.filter((book) => isRecord(book)) : [],
    searchHistory: Array.isArray(value.searchHistory) ? value.searchHistory.filter((item) => typeof item === "string") : [],
    meaningsHidden: true,
    directMeanings: value.directMeanings === true,
    showWordPosition: value.showWordPosition !== false,
    spellingSeparated: value.spellingSeparated !== false,
    autoAdvance: value.autoAdvance === true, plainTerm: value.plainTerm === true, focusSpeech: value.focusSpeech !== false, focusReveal: value.focusReveal === true,
    termScale: scale(value.termScale),
    meaningScale: scale(value.meaningScale),
    exampleScale: scale(value.exampleScale),
    spellingScale: scale(value.spellingScale),
    artScale: scale(value.artScale),
    backgroundColor: normalizeBackgroundColor(value.backgroundColor),
    savedColors: normalizeSavedColors(value.savedColors),
    quickTheme: value.quickTheme === true,
    expandMemoryImages: value.expandMemoryImages !== false,
    hideShortcutHints: value.hideShortcutHints === true,
    ledaNotice: value.ledaNotice === 2 ? 2 : value.ledaNotice === 1 ? 1 : 0,
    accent: VOICE_OPTIONS[value.accent] ? value.accent : defaults.accent,
    usWordVoice: value.usWordVoice === "leda" ? /** @type {const} */ ("leda") : defaults.usWordVoice,
    ukWordVoice: value.ukWordVoice === "browser" ? /** @type {const} */ ("browser") : defaults.ukWordVoice,
    wordVoices: isRecord(value.wordVoices) ? Object.fromEntries(Object.entries(value.wordVoices).filter(([key, choice]) =>
      /^(us|uk):.{1,200}$/u.test(key) && (choice === "browser" || choice === "leda"))) : {},
    swipeWords: value.swipeWords !== false,
    oneHanded: value.oneHanded === true,
    thumbAction: ["meaning","favorite","compare"].includes(value.thumbAction) ? value.thumbAction : "voice",
    wordRate: normalizeSentenceRate(value.wordRate),
    wordRepeat: [1,2,3,4,5].includes(value.wordRepeat) ? value.wordRepeat : 1,
    wordAutoPlay: value.wordAutoPlay !== false,
    sentenceRate: normalizeSentenceRate(value.sentenceRate),
    activeBookId: typeof value.activeBookId === "string" ? value.activeBookId : defaults.activeBookId,
    bookNavigation: navigationSchema.safeParse(value.bookNavigation).data ?? defaults.bookNavigation,
    shortcutKeys: normalizeShortcutKeys(value.shortcutKeys),
  };
}

export function backupPayload(data, studyEvents) {
  return {
    format: BACKUP_FORMAT, version: studyEvents === undefined ? 1 : BACKUP_VERSION,
    exportedAt: new Date().toISOString(), data,
    ...(studyEvents === undefined ? {} : { studyEvents }),
  };
}

export function downloadBackup(state, studyEvents) {
  const payload = backupPayload(state, studyEvents);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `word-memory-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const eventSchema = z.looseObject({
  id: z.string().min(1), wordId: z.string().min(1), type: z.enum(["word_viewed", "spelling_attempt"]),
  // Legacy event journals can have no timestamp. Keep these out of the calendar.
  occurredAt: z.number().int().positive().max(8640000000000000).optional(),
  wordTerm: z.string().optional(), bookId: z.string().optional(), bookTitle: z.string().optional(),
  correct: z.boolean().optional(), firstTry: z.boolean().optional(), review: z.boolean().optional(),
});

export function validateBackup(parsed, fallback = {}) {
  if (parsed?.format !== BACKUP_FORMAT || ![1, BACKUP_VERSION].includes(parsed.version)) {
    throw new Error("备份文件版本或格式不受支持");
  }
  const fields = Object.keys(defaultState());
  if (!isRecord(parsed.data) || !fields.some(key => Object.hasOwn(parsed.data, key))) throw new Error("备份数据不完整");
  if (parsed.version === 2) {
    // Existing v2 backups predate the optional per-book reading positions.
    if (fields.some(key => !["ledaNotice", "swipeWords", "thumbAction", "oneHanded", "wordVoices", "usWordVoice", "ukWordVoice", "wordRate", "wordRepeat", "wordAutoPlay", "notebooks", "bookMarks", "lookupWords", "exampleBookId", "favoriteBookId", "directMeanings", "cards", "dailyDot", "ebbinghausSince", "startHome", "mobileAction", "dailyNew", "dailyReview", "autoAdvance", "termScale", "meaningScale", "exampleScale", "spellingScale", "artScale", "plainTerm", "focusSpeech", "focusReveal", "bookNavigation", "savedColors", "quickTheme", "expandMemoryImages", "hideShortcutHints"].includes(key) && !Object.hasOwn(parsed.data, key))) throw new Error("备份缺少学习数据");
    const events = parsed.studyEvents;
    if (!Array.isArray(events) || events.some(e => !eventSchema.safeParse(e).success) ||
        new Set(events.map(e => e.id)).size !== events.length) throw new Error("学习事件不完整或重复");
  }
  const data = checkedState({ ...fallback, ...parsed.data }, { resume: parsed.version === 2 });
  if (parsed.version === 2) {
    // Older, partial backups use tolerant migration. A complete snapshot must not
    // silently zero a damaged counter, truncate an entry or discard a timestamp.
    for (const section of ["spellingRecords", "imageries"]) {
      for (const [id, row] of Object.entries(data[section])) {
        if (Object.entries(row).some(([key, value]) => parsed.data[section][id]?.[key] !== value)) {
          throw new Error("学习记录内容不完整，已停止恢复");
        }
      }
    }
    if (Object.values(data.viewed).some(time => !/^\d+$/.test(String(time)) || Number(time) > 8640000000000000)) {
      throw new Error("学习日期格式错误，已停止恢复");
    }
  }
  return {
    data,
    studyEvents: parsed.version === 2 ? parsed.studyEvents : undefined,
  };
}

export async function readBackupBundle(file, fallback = {}) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error("无法读取备份文件，请选择导出的 JSON 文件");
  }

  return validateBackup(parsed, fallback);
}

export async function readBackupFile(file, fallback = {}) {
  return (await readBackupBundle(file, fallback)).data;
}

const validId = z.string().min(1).refine(id => !["__proto__", "constructor", "prototype"].includes(id));
const navigationSchema = z.object({
  targetId: validId, returnId: validId, positions: z.record(validId, validId),
});
const keyed = z.record(validId, z.unknown());
const word = z.looseObject({ id: validId, term: z.string() });
const book = z.looseObject({
  id: validId, title: z.string().optional(),
  chapters: z.array(z.looseObject({ id: validId, words: z.array(word) })),
});
const goal = (n, fallback) => Number.isInteger(n) && n >= 1 && n <= 500 ? n : fallback;
const count = z.number().int().nonnegative();
const card = z.object({ due: count.max(8640000000000000), last_review: count.max(8640000000000000),
  rating: count.min(1).max(4), state: count.max(3), reps: count, lapses: count,
  stability: z.number().positive(), difficulty: z.number().nonnegative(),
  elapsed_days: count, scheduled_days: count, learning_steps: count });
const markPair = z.tuple([validId,validId]);
const schema = z.looseObject({
  notebooks: z.record(z.string().regex(/^notebook-[a-z0-9-]+$/), z.string().trim().min(1).max(40)).optional(),
  bookMarks: z.record(validId.refine(key => {
    try { const pair=JSON.parse(key); return markPair.safeParse(pair).success && JSON.stringify(pair)===key; } catch { return false; }
  }),z.literal(true)).optional(),
  lookupWords: z.record(validId, word.extend({meaning:z.string().max(1200)})).refine(entries=>Object.entries(entries).every(([key,w])=>key===w.id && key.startsWith("lookup:") && w.term.length<=100)).optional(),
  exampleBookId: validId.optional(), favoriteBookId: validId.optional(),
  favorites: z.array(validId).optional(), viewed: keyed.optional(),
  notes: keyed.optional(), spellingRecords: keyed.optional(), imageries: keyed.optional(),
  cards: z.record(validId, card).optional(),
  noteConflicts: z.record(validId, z.array(z.object({ format: z.literal("rich-text"), content: z.object({ type: z.literal("doc") }) }))).optional(),
  customBooks: z.array(book).optional(), familyWords: z.array(word).optional(),
  searchHistory: z.array(z.string()).optional(),
  bookNavigation: navigationSchema.optional(),
  savedColors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).optional(),
});

// A migration must fail closed if the old normalizers would silently drop a row.
export function checkedState(value, { resume = false } = {}) {
  if (!schema.safeParse(value).success) throw new Error("学习数据格式有误，原数据已保留");
  const state = normalizeBackupState(value);
  for (const [id, note] of Object.entries(value.notes || {})) {
    const text = typeof note === "string" ? note : note?.plainText;
    if (typeof text === "string" && state.notes[id]?.plainText !== text.replace(/\r\n?/g, "\n")) {
      throw new Error("笔记未能完整读取，原数据已保留");
    }
  }
  for (const key of ["notes", "spellingRecords", "imageries", "viewed"]) {
    if (Object.keys(value[key] || {}).some(id => !Object.hasOwn(state[key], id))) {
      throw new Error("学习记录不完整或超出上限，原数据已保留");
    }
  }
  for (const key of ["customBooks", "familyWords"]) {
    if (new Set(state[key].map(item => item.id)).size !== (value[key]?.length || 0)) {
      throw new Error("存在重复或不完整的词书、词条，原数据已保留");
    }
  }
  state.favorites = [...new Set(state.favorites)];
  if (resume) state.meaningsHidden = value.meaningsHidden !== false;
  return state;
}
