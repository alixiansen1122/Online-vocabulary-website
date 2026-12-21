export interface ReviewRecord {
  attempts: number;
  errors: number;
  firstTryCorrect: number;
  retryCorrect: number;
  lastAttemptAt: number;
  lastWrongAt: number;
  clearedAt: number;
  reviewStage: number;
  nextReviewAt: number;
  lastReviewAt: number;
  lastWrongInput: string;
}

export type Attempt = { correct: boolean; firstTry: boolean; input: string };
const DAY_MS = 24 * 60 * 60 * 1000;
export const SPELLING_REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30];

export function needsSpellingReview(record: ReviewRecord | undefined, timestamp = Date.now()) {
  if (!record) return false;
  if (record.lastWrongAt > record.clearedAt) return true;
  return record.nextReviewAt > 0 && record.nextReviewAt <= timestamp;
}

export function hasScheduledSpellingReview(record: ReviewRecord | undefined) {
  return (record?.nextReviewAt ?? 0) > 0;
}

// One completed answer is recorded once; re-renders and audio playback never record answers.
export function recordSpellingAttempt(records: Record<string, ReviewRecord>, wordId: string, result: Attempt, review = false, timestamp = Date.now()): Record<string, ReviewRecord> {
  const previous = records[wordId] || {
    attempts: 0, errors: 0, firstTryCorrect: 0, retryCorrect: 0,
    lastAttemptAt: 0, lastWrongAt: 0, clearedAt: 0, reviewStage: 0,
    nextReviewAt: 0, lastReviewAt: 0, lastWrongInput: "",
  };
  const now = Math.max(timestamp, previous.lastAttemptAt + 1);
  const next = {
    ...previous,
    attempts: previous.attempts + 1,
    errors: previous.errors + Number(!result.correct),
    firstTryCorrect: previous.firstTryCorrect + Number(result.correct && result.firstTry),
    retryCorrect: previous.retryCorrect + Number(result.correct && !result.firstTry),
    lastAttemptAt: now,
  };
  if (!result.correct) {
    next.lastWrongAt = now;
    next.lastWrongInput = result.input.slice(0, 200);
    next.reviewStage = 0;
    next.nextReviewAt = now;
  } else if (result.firstTry) {
    const pendingMistake = previous.lastWrongAt > previous.clearedAt;
    const due = previous.nextReviewAt === 0 || previous.nextReviewAt <= now;
    if (review || (!pendingMistake && due)) {
      const stage = Math.min(previous.reviewStage + 1, SPELLING_REVIEW_INTERVAL_DAYS.length);
      next.reviewStage = stage;
      next.lastReviewAt = now;
      next.nextReviewAt = now + SPELLING_REVIEW_INTERVAL_DAYS[stage - 1] * DAY_MS;
      if (review) next.clearedAt = now;
    }
  }
  return { ...records, [wordId]: next };
}
