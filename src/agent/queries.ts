import type { StudyEvent, ReaderState, Word } from "../core/model.ts";
import { needsSpellingReview } from "../core/reviewScheduler.ts";
import { chinaDateKey, chinaDayStart, shiftDateKey } from "../studyStats.js";

export type Context = {
  owner: string;
  history: { owner: string; events: StudyEvent[] };
  now: number;
  book: { id: string; words: Word[] };
  records: ReaderState["spellingRecords"];
};

// Event ownership comes from the mounted reader's isolated database, never from a model argument.
export function queryHistory({owner, history, book, records, now}: Context, days = 7) {
  if (!owner || history.owner !== owner) throw Error("账号已切换，请重新查询");
  if (!Number.isInteger(days) || days < 1 || days > 30) throw Error("查询范围为 1–30 天");
  const to = chinaDateKey(now);
  const from = shiftDateKey(to, 1 - days);
  const start = chinaDayStart(from);
  const words = new Map(book.words.filter(w => /[a-z]/i.test(w.term)).map(w => [w.id, w]));
  const byId = new Map([...words.keys()].map(id => [id, {
    id, errors: 0, lastWrongAt: 0, due: needsSpellingReview(records[id], now)
  }]));
  const seen = new Set<string>();
  let attempts = 0, errors = 0, firstTryCorrect = 0, earliest = Infinity;
  for (const e of history.events) {
    const row = byId.get(e.wordId);
    if (!row || e.bookId !== book.id || e.type !== "spelling_attempt" || !e.id ||
        !Number.isFinite(e.occurredAt) || e.occurredAt <= 0 || e.occurredAt > now || seen.has(e.id)) continue;
    seen.add(e.id);
    earliest = Math.min(earliest, e.occurredAt);
    if (e.occurredAt < start) continue;
    attempts++;
    if (!e.correct) {
      errors++;
      row.errors++;
      row.lastWrongAt = Math.max(e.occurredAt, row.lastWrongAt);
    } else if (e.firstTry) firstTryCorrect++;
  }
  return { from, to, days, earliest: Number.isFinite(earliest) ? chinaDateKey(earliest) : null,
    attempts, errors, firstTryCorrect, rows: [...byId.values()] };
}

export type HistorySummary = ReturnType<typeof queryHistory>;
export function getLearningStats({attempts, errors, firstTryCorrect}: HistorySummary) {
  return { attempts, errors, firstTryCorrect };
}
export function getWrongWords({rows}: HistorySummary, minimum = 1) {
  return rows.filter(row => row.errors >= minimum);
}
export function getDueReviews({rows}: HistorySummary) {
  return rows.filter(row => row.due).map(row => row.id);
}
