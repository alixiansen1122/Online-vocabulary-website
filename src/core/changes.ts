import { z } from "zod";
import { normalizeSavedColors } from "./readerSettings.js";
import type { ReaderState, Settings, Note, Word, Book, Imagery } from "./model.ts";
import { recordSpellingAttempt, type ReviewRecord } from "./reviewScheduler.ts";
import { mergeSpellingRecords } from "../spellingRecords.js";

export const rows = ["favorites", "notebooks", "bookMarks", "lookupWords", "cards", "viewed", "notes", "noteConflicts", "imageries", "spellingRecords", "familyWords", "customBooks"] as const;
export const preferences = ["exampleBookId", "favoriteBookId", "showWordPosition", "meaningsHidden", "directMeanings", "spellingSeparated", "backgroundColor", "accent",
  "dailyNew", "dailyReview", "dailyDot", "ebbinghausSince", "startHome", "mobileAction", "autoAdvance", "termScale", "meaningScale", "exampleScale", "spellingScale", "artScale", "plainTerm", "focusSpeech", "focusReveal",
  "savedColors", "quickTheme", "expandMemoryImages", "hideShortcutHints", "ledaNotice",
  "usWordVoice", "ukWordVoice", "wordVoices", "swipeWords", "oneHanded", "thumbAction", "wordRate", "wordRepeat", "wordAutoPlay",
  "sentenceRate", "activeBookId", "bookNavigation", "searchHistory", "shortcutKeys"] as const satisfies readonly (keyof Settings)[];
export type Row = typeof rows[number];
const safeKey = z.string().min(1).max(512).refine(key => !["__proto__", "constructor", "prototype"].includes(key));
const attempt = z.object({ input: z.string().max(200), correct: z.boolean(), firstTry: z.boolean(), review: z.boolean() });
export const changeSchema = z.object({
  section: z.enum([...rows, "settings"]),
  key: safeKey,
  value: z.json(),
  before: z.json().optional(),
  at: z.number().int().nonnegative(),
  attempt: attempt.optional(),
});
export type Change = Omit<z.infer<typeof changeSchema>, "value" | "before"> & { value: unknown; before?: unknown };
export type Pending = Change & { seq: number };
export type SyncMeta = {
  settings?: Record<string, number>;
  writers: Record<string, number>;
  favorites: Record<string, number>;
  bookMarks?: Record<string, number>;
};
export const emptyMeta = (): SyncMeta => ({ writers: {}, favorites: {} });
export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function rowEntries(state: ReaderState, section: Row): [string, unknown][] {
  if (section === "favorites") return state.favorites.map(id => [id, true]);
  if (section === "customBooks" || section === "familyWords") return state[section].map((item): [string, unknown] => [item.id, item]);
  return Object.entries(state[section]);
}

// Compare only the slices changed by this action. No book serialization for a view or favorite.
export function diffState(previous: ReaderState, next: ReaderState, at = Date.now()): Change[] {
  const changes: Change[] = [];
  for (const section of rows) {
    if (previous[section] === next[section]) continue;
    const old = new Map(rowEntries(previous, section));
    const current = new Map(rowEntries(next, section));
    for (const key of new Set([...old.keys(), ...current.keys()])) {
      const before = old.get(key) ?? null;
      const value = current.get(key) ?? null;
      if (same(before, value)) continue;
      changes.push({ section, key, value, at, ...(section === "notes" ? { before } : {}) });
    }
  }
  for (const key of preferences) {
    if (!same(previous[key], next[key])) changes.push({ section: "settings", key, value: next[key], at,
      ...(key === "bookNavigation" || key === "shortcutKeys" || key === "wordVoices" || key === "savedColors" ? { before: previous[key] } : {}) });
  }
  // A device can keep reading its original book while another device switches.
  // Associate the new position with the book even if its local ID did not change.
  if (next.activeBookId === previous.activeBookId &&
      previous.bookNavigation.positions[next.activeBookId] !== next.bookNavigation.positions[next.activeBookId]) {
    changes.push({ section: "settings", key: "activeBookId", value: next.activeBookId, at });
  }
  return changes;
}

function preserveCopy(state: ReaderState, key: string, copy?: Note) {
  if (!copy) return;
  const copies = state.noteConflicts[key] || [];
  if (!copies.some(item => same(item, copy))) state.noteConflicts[key] = [...copies, copy];
}

// Consecutive keystrokes from one editing session have one common ancestor. Only
// the final draft belongs in a conflict archive. Preserve its sequence for acknowledgements.
export function compactNotes<T extends Change>(changes: T[]): T[] {
  const result: T[] = [];
  for (const change of changes) {
    const last = result[result.length - 1];
    if (change.section === "notes" && last?.section === "notes" &&
        change.key === last.key && same(last.value, change.before)) {
      result[result.length - 1] = { ...change, before: last.before };
    } else result.push(change);
  }
  return result;
}

// Mutate an isolated snapshot only. Run the same conflict rules in the API and on offline replay.
export function replay(state: ReaderState, changes: Change[], meta: SyncMeta = emptyMeta()) {
  const favorites = new Set(state.favorites);
  const books = new Map(state.customBooks.map(item => [item.id, item]));
  const family = new Map(state.familyWords.map(item => [item.id, item]));
  for (const change of changes) {
    const { section, key, value, before, at } = change;
    if (section === "settings") {
      // Ignore retired recording options queued by a device before it updated.
      if (["wordAudioSource", "wordCache", "wordPreload"].includes(key)) continue;
      if (!preferences.some(name => name === key)) throw new Error("未知学习设置");
      if (key === "ledaNotice") {
        if (value === 1 || value === 2) state.ledaNotice = Math.max(state.ledaNotice ?? 0, value);
        continue;
      }
      if (key === "ebbinghausSince") {
        if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
          state.ebbinghausSince = state.ebbinghausSince > 0 ? Math.min(state.ebbinghausSince, value) : value;
        }
        continue;
      }
      const clocks = meta.settings ??= {};
      const latest = (field: string) => {
        if ((clocks[field] ?? -1) > at) return false;
        clocks[field] = at;
        return true;
      };
      if (key === "savedColors") {
        // Merge individual swatches so adding a color offline keeps edits from other devices.
        const old = new Set<string>(normalizeSavedColors(before));
        const next = new Set<string>(normalizeSavedColors(value));
        const palette = new Set(state.savedColors);
        for (const color of new Set([...old, ...next])) {
          if (old.has(color) === next.has(color) || !latest("color:" + color)) continue;
          if (next.has(color)) palette.add(color);
          else palette.delete(color);
        }
        state.savedColors = [...palette];
      } else if (key === "bookNavigation" && before) {
        const old = before as Settings["bookNavigation"];
        const next = value as Settings["bookNavigation"];
        const nav = state.bookNavigation;
        const positions = { ...nav.positions };
        for (const [id, word] of Object.entries(next.positions)) {
          if (word !== old.positions[id] && latest("position:" + id)) positions[id] = word;
        }
        state.bookNavigation = {
          targetId: next.targetId === old.targetId || !latest("targetId") ? nav.targetId : next.targetId,
          returnId: next.returnId === old.returnId || !latest("returnId") ? nav.returnId : next.returnId,
          positions,
        };
      } else if (key === "wordVoices" && before) {
        const old = before as Settings["wordVoices"];
        const updated = value as Settings["wordVoices"];
        const choices = { ...state.wordVoices };
        for (const term of new Set([...Object.keys(old), ...Object.keys(updated)])) {
          if (!/^(us|uk):.{1,200}$/u.test(term) || old[term] === updated[term] || !latest("voice:" + term)) continue;
          if (updated[term] === "browser" || updated[term] === "leda") choices[term] = updated[term];
          else delete choices[term];
        }
        state.wordVoices = choices;
      } else if (key === "shortcutKeys" && before) {
        const keys = { ...state.shortcutKeys };
        const old = before as Settings["shortcutKeys"];
        for (const [action, shortcut] of Object.entries(value as Settings["shortcutKeys"])) {
          if (Object.hasOwn(keys, action) && old[action] !== shortcut && latest("shortcut:" + action)) keys[action] = shortcut;
        }
        state.shortcutKeys = keys;
      } else if (latest(key)) Object.assign(state, { [key]: value });
    } else if (section === "favorites") {
      if ((meta.favorites[key] ?? -1) > at) continue;
      meta.favorites[key] = at;
      if (value) favorites.add(key);
      else favorites.delete(key);
    } else if (section === "bookMarks") {
      const clocks = meta.bookMarks ??= {};
      if ((clocks[key] ?? -1) > at) continue;
      clocks[key] = at;
      if (value === true) state.bookMarks[key] = true;
      else if (value === null) delete state.bookMarks[key];
      else throw Error("无效的词书收藏");
    } else if (section === "notebooks") {
      if (value !== null) state.notebooks[key] = value as string;
    } else if (section === "lookupWords") {
      if (value !== null && !state.lookupWords[key]?.meaning) state.lookupWords[key] = value as Word;
    } else if (section === "customBooks") {
      if (value === null) books.delete(key);
      else books.set(key, value as Book);
    } else if (section === "familyWords") {
      if (value === null) family.delete(key);
      else family.set(key, value as Word);
    } else if (section === "notes") {
      const current = state.notes[key];
      const incoming = value as Note | null;
      if (!same(current ?? null, before) && !same(current ?? null, incoming)) {
        // Never let a concurrent deletion erase an edit.
        if (!incoming) { preserveCopy(state, key, current); continue; }
        if (current && current.updatedAt > incoming.updatedAt) { preserveCopy(state, key, incoming); continue; }
        preserveCopy(state, key, current);
      }
      if (incoming) state.notes[key] = incoming;
      else delete state.notes[key];
    } else if (section === "noteConflicts") {
      for (const copy of (value as Note[] | null) ?? []) preserveCopy(state, key, copy);
    } else if (section === "spellingRecords" && change.attempt) {
      const { review, ...result } = change.attempt;
      const record = recordSpellingAttempt({ [key]: state.spellingRecords[key] }, key, result, review, at);
      state.spellingRecords[key] = record[key];
    } else if (value === null) {
      delete state[section][key];
    } else if (section === "cards") {
      const card = value as ReaderState["cards"][string];
      const existing = state.cards[key];
      if (!existing) state.cards[key] = card;
      else if (existing.reps > 0 && card.reps === 0) continue;
      else if ((card.reps > 0 && existing.reps === 0) || card.last_review >= existing.last_review) state.cards[key] = card;
    } else if (section === "viewed") {
      state.viewed[key] = Math.max(state.viewed[key] || 0, Number(value));
    } else if (section === "imageries") {
      const incoming = value as Imagery;
      if (!state.imageries[key] || incoming.updatedAt >= state.imageries[key].updatedAt) state.imageries[key] = incoming;
    } else if (section === "spellingRecords") {
      state.spellingRecords[key] = mergeSpellingRecords({ [key]: state.spellingRecords[key] }, { [key]: value })[key] as ReviewRecord;
    }
  }
  state.favorites = [...favorites];
  state.customBooks = [...books.values()];
  state.familyWords = [...family.values()];
  return state;
}
