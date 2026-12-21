import { SPELLING_REVIEW_INTERVAL_DAYS } from "./core/reviewScheduler.ts";
export * from "./core/reviewScheduler.ts";

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : 0;

function reviewStage(value) {
  return Math.min(SPELLING_REVIEW_INTERVAL_DAYS.length, count(value));
}

export function normalizeSpellingRecords(value) {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, record]) => id.length <= 200 && isRecord(record)).slice(0, 10000).map(([id, record]) => [id, {
    attempts: count(record.attempts),
    errors: count(record.errors),
    firstTryCorrect: count(record.firstTryCorrect),
    retryCorrect: count(record.retryCorrect),
    lastAttemptAt: count(record.lastAttemptAt),
    lastWrongAt: count(record.lastWrongAt),
    clearedAt: count(record.clearedAt),
    reviewStage: reviewStage(record.reviewStage),
    nextReviewAt: count(record.nextReviewAt),
    lastReviewAt: count(record.lastReviewAt),
    lastWrongInput: typeof record.lastWrongInput === "string" ? record.lastWrongInput.slice(0, 200) : "",
  }]));
}

export function mergeSpellingRecords(cloudValue, localValue) {
  const cloud = normalizeSpellingRecords(cloudValue);
  const local = normalizeSpellingRecords(localValue);
  const merged = { ...cloud };
  for (const [id, record] of Object.entries(local)) {
    const remote = cloud[id];
    if (!remote) { merged[id] = record; continue; }
    const latest = record.lastAttemptAt >= remote.lastAttemptAt ? record : remote;
    merged[id] = { ...latest,
      lastWrongAt: Math.max(record.lastWrongAt, remote.lastWrongAt),
      lastWrongInput: record.lastWrongAt >= remote.lastWrongAt ? record.lastWrongInput : remote.lastWrongInput,
      clearedAt: Math.max(record.clearedAt, remote.clearedAt),
    };
  }
  return merged;
}

export function spellingFeedback(input, target, hadError = false) {
  const complete = target.length > 0 && input.length === target.length;
  const wrongIndices = [...input].flatMap((letter, index) => letter.toLowerCase() !== target[index] ? [index] : []);
  return { input, complete, correct: complete && wrongIndices.length === 0, firstTry: !hadError, wrongIndices };
}
