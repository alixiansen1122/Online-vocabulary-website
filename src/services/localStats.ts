import type { StudyEvent } from "../core/model.ts";
import { calculateStreaks, chinaDateKey, summarizeDays } from "../studyStats.js";

function newDay(date: string) {
  return { date, wordViews: 0, spellingAttempts: 0, correct: 0, wrong: 0,
    firstTryCorrect: 0, retryCorrect: 0, reviewAttempts: 0, reviewCorrect: 0 };
}

// Match the hosted statistics' China calendar and one view per word per day.
// Older readers may have only the first view timestamp. Never invent spelling dates.
export function localStats(events: StudyEvent[], viewed: Record<string, number>, year: number, today = chinaDateKey()) {
  const dates = new Set<string>();
  const days = new Map<string, ReturnType<typeof newDay>>();
  const seen = new Set<string>();
  const books = new Map<string, { id: string; title: string; dates: Set<string>; words: Set<string>; spellingAttempts: number }>();
  function visit(wordId: string, timestamp: number, event?: StudyEvent) {
    if (!Number.isFinite(timestamp) || timestamp <= 0 || timestamp > 8640000000000000) return;
    const date = chinaDateKey(timestamp);
    dates.add(date);
    if (!date.startsWith(year + "-")) return;
    const day = days.get(date) ?? newDay(date);
    days.set(date, day);
    const attempt = event?.type === "spelling_attempt";
    if (attempt) {
      day.spellingAttempts++;
      if (event.correct) {
        day.correct++;
        if (event.firstTry) day.firstTryCorrect++;
        else day.retryCorrect++;
      } else day.wrong++;
      if (event.review) {
        day.reviewAttempts++;
        if (event.correct) day.reviewCorrect++;
      }
    } else {
      const key = date + "/" + wordId;
      if (seen.has(key)) return;
      seen.add(key);
      day.wordViews++;
    }
    if (event?.bookId) {
      const id = event.bookId;
      const book = books.get(id) ?? { id, title: event.bookTitle || "未命名词书", dates: new Set<string>(), words: new Set<string>(), spellingAttempts: 0 };
      book.dates.add(date);
      if (attempt) book.spellingAttempts++;
      else book.words.add(wordId);
      books.set(id, book);
    }
  }
  for (const event of events) visit(event.wordId, event.occurredAt, event);
  for (const [id, timestamp] of Object.entries(viewed)) visit(id, Number(timestamp));
  const timeline = [...dates].sort();
  const entries = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  return {
    years: [...new Set([...timeline, today].map(date => Number(date.slice(0, 4))))],
    days: entries, yearTotals: summarizeDays(entries),
    activity: { ...calculateStreaks(timeline, today), firstDate: timeline[0] },
    books: [...books.values()].map(book => ({
      id: book.id, title: book.title, activeDays: book.dates.size, words: book.words.size, spellingAttempts: book.spellingAttempts,
    })),
  };
}
