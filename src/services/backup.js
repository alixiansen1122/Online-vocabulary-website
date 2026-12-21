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
    ...value,
    favorites: Array.isArray(value.favorites) ? value.favorites.filter((item) => typeof item === "string") : [],
    viewed: isRecord(value.viewed) ? value.viewed : {},
    spellingRecords: normalizeSpellingRecords(value.spellingRecords),
    familyWords: normalizeFamilyWords(value.familyWords),
    notes: normalizeNotes(value.notes),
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
  return normalizeBackupState(parsed.data);
}
