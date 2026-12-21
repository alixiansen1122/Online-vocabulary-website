import { z } from "zod";
import { normalizeSpellingRecords, mergeSpellingRecords } from "../spellingRecords.js";
import { normalizeFamilyWords } from "../wordFamilies.js";
import { normalizeNotes, mergeNotes } from "../notes.js";
import { normalizeImageries, mergeImageries } from "../imagery.js";
import { DEFAULT_BACKGROUND_COLOR, DEFAULT_SENTENCE_RATE, DEFAULT_SHORTCUT_KEYS, VOICE_OPTIONS, isRecord, normalizeShortcutKeys, normalizeBackgroundColor, normalizeSentenceRate } from "../core/readerSettings.js";
const MAIN_BOOK_ID = "main";

export const STORAGE_KEY = "offline_vocab_reader_v1";
export const CLOUD_DIRTY_KEY = "offline_vocab_reader_cloud_dirty_v1";

const BACKUP_FORMAT = "word-memory-web-backup";
const BACKUP_VERSION = 1;

export function defaultState() {
  return {
    favorites: [],
    viewed: {},
    spellingRecords: {},
    notes: {},
    noteConflicts: {},
    imageries: {},
    customBooks: [],
    familyWords: [],
    showWordPosition: true,
    meaningsHidden: true,
    spellingSeparated: true,
    backgroundColor: DEFAULT_BACKGROUND_COLOR,
    accent: "us",
    sentenceRate: DEFAULT_SENTENCE_RATE,
    activeBookId: MAIN_BOOK_ID,
    searchHistory: [],
    shortcutKeys: { ...DEFAULT_SHORTCUT_KEYS },
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return {
      ...defaultState(),
      ...parsed,
      spellingRecords: normalizeSpellingRecords(parsed.spellingRecords),
      familyWords: normalizeFamilyWords(parsed.familyWords),
      notes: normalizeNotes(parsed.notes),
      imageries: normalizeImageries(parsed.imageries),
      meaningsHidden: true,
      showWordPosition: parsed.showWordPosition !== false,
      spellingSeparated: parsed.spellingSeparated !== false,
      backgroundColor: normalizeBackgroundColor(parsed.backgroundColor),
      accent: VOICE_OPTIONS[parsed.accent] ? parsed.accent : "us",
      sentenceRate: normalizeSentenceRate(parsed.sentenceRate),
      shortcutKeys: normalizeShortcutKeys(parsed.shortcutKeys),
    };
  } catch {
    return defaultState();
  }
}

export function normalizeBackupState(value) {
  if (!isRecord(value)) throw new Error("备份数据格式不正确");

  const defaults = defaultState();
  return {
    ...defaults,
    ...Object.fromEntries(Object.keys(defaults).filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]])),
    favorites: Array.isArray(value.favorites) ? value.favorites.filter((item) => typeof item === "string") : [],
    viewed: isRecord(value.viewed) ? value.viewed : {},
    spellingRecords: normalizeSpellingRecords(value.spellingRecords),
    familyWords: normalizeFamilyWords(value.familyWords),
    notes: normalizeNotes(value.notes),
    noteConflicts: isRecord(value.noteConflicts) ? value.noteConflicts : {},
    imageries: normalizeImageries(value.imageries),
    customBooks: Array.isArray(value.customBooks) ? value.customBooks.filter((book) => isRecord(book)) : [],
    searchHistory: Array.isArray(value.searchHistory) ? value.searchHistory.filter((item) => typeof item === "string") : [],
    meaningsHidden: true,
    showWordPosition: value.showWordPosition !== false,
    spellingSeparated: value.spellingSeparated !== false,
    backgroundColor: normalizeBackgroundColor(value.backgroundColor),
    accent: VOICE_OPTIONS[value.accent] ? value.accent : defaults.accent,
    sentenceRate: normalizeSentenceRate(value.sentenceRate),
    activeBookId: typeof value.activeBookId === "string" ? value.activeBookId : defaults.activeBookId,
    shortcutKeys: normalizeShortcutKeys(value.shortcutKeys),
  };
}

export function mergeStoredStates(cloudValue, localValue) {
  const cloud = normalizeBackupState(cloudValue);
  const local = normalizeBackupState(localValue);
  const viewed = { ...cloud.viewed };
  Object.entries(local.viewed).forEach(([wordId, timestamp]) => {
    if (!viewed[wordId] || Number(timestamp) > Number(viewed[wordId])) viewed[wordId] = timestamp;
  });
  const customBooks = new Map(cloud.customBooks.map((book) => [book.id, book]));
  local.customBooks.forEach((book) => customBooks.set(book.id, book));

  return {
    ...cloud,
    ...local,
    favorites: Array.from(new Set([...cloud.favorites, ...local.favorites])),
    viewed,
    notes: mergeNotes(cloud.notes, local.notes),
    imageries: mergeImageries(cloud.imageries, local.imageries),
    spellingRecords: mergeSpellingRecords(cloud.spellingRecords, local.spellingRecords),
    customBooks: Array.from(customBooks.values()),
    familyWords: normalizeFamilyWords([...cloud.familyWords, ...local.familyWords]),
    searchHistory: Array.from(new Set([...local.searchHistory, ...cloud.searchHistory])).slice(0, 30),
    meaningsHidden: true,
  };
}

export function downloadBackup(state) {
  const payload = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: state,
  };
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

export async function readBackupFile(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error("无法读取备份文件，请选择导出的 JSON 文件");
  }

  if (parsed?.format !== BACKUP_FORMAT || parsed?.version !== BACKUP_VERSION) {
    throw new Error("备份文件版本或格式不受支持");
  }
  if (!isRecord(parsed.data) || !Object.keys(defaultState()).some(key => Object.hasOwn(parsed.data, key))) throw new Error("备份数据不完整");
  return checkedState(parsed.data);
}

const validId = z.string().min(1).refine(id => !["__proto__", "constructor", "prototype"].includes(id));
const keyed = z.record(validId, z.unknown());
const word = z.looseObject({ id: validId, term: z.string() });
const book = z.looseObject({
  id: validId, title: z.string().optional(),
  chapters: z.array(z.looseObject({ id: validId, words: z.array(word) })),
});
const schema = z.looseObject({
  favorites: z.array(validId).optional(), viewed: keyed.optional(),
  notes: keyed.optional(), spellingRecords: keyed.optional(), imageries: keyed.optional(),
  noteConflicts: z.record(validId, z.array(z.object({ format: z.literal("rich-text"), content: z.object({ type: z.literal("doc") }) }))).optional(),
  customBooks: z.array(book).optional(), familyWords: z.array(word).optional(),
  searchHistory: z.array(z.string()).optional(),
});

// A migration must fail closed if the old normalizers would silently drop a row.
export function checkedState(value, { resume = false } = {}) {
  if (!schema.safeParse(value).success) throw new Error("学习数据格式有误，原数据已保留");
  const state = normalizeBackupState(value);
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
