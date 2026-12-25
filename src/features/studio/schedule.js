import { chinaDateKey, chinaDayStart, daysBetweenDateKeys, shiftDateKey } from "../../studyStats.js";

export const EBBINGHAUS_INTERVAL_DAYS = [1, 3, 7, 14, 30];
export const LEGACY_AUTO_WINDOW_DAYS = 7;
export const MASTERED_DAYS = 36500;

export function isMasteredCard(card) {
  return Boolean(card && card.state === 2 && card.scheduled_days >= 365);
}

export function stageOf(card) {
  if (!card || card.state === 0 || card.reps === 0 || card.rating === 1) return 0;
  if (card.learning_steps >= 1 && card.learning_steps <= EBBINGHAUS_INTERVAL_DAYS.length) {
    return card.learning_steps;
  }
  if (card.scheduled_days >= 30) return 5;
  if (card.scheduled_days >= 14) return 4;
  if (card.scheduled_days >= 7) return 3;
  if (card.scheduled_days >= 3) return 2;
  if (card.scheduled_days >= 1) return 1;
  return 0;
}

export function enrollCard(at = Date.now(), { dueToday = false } = {}) {
  const now = Math.floor(Number(at) || Date.now());
  const today = chinaDateKey(now);
  const dueDate = dueToday ? today : shiftDateKey(today, 1);
  return {
    due: chinaDayStart(dueDate),
    last_review: now,
    rating: 3,
    state: 0,
    reps: 0,
    lapses: 0,
    stability: 1,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: EBBINGHAUS_INTERVAL_DAYS[0],
    learning_steps: 0,
  };
}

export function rate(previous, rating, at = Date.now(), options = {}) {
  const safeRating = Math.min(4, Math.max(1, Math.round(Number(rating) || 3)));
  const now = Math.max(Math.floor(Number(at) || Date.now()), (previous?.last_review || 0) + 1);
  const today = chinaDateKey(now);
  const prevStage = stageOf(previous);
  const prevDate = previous?.last_review ? chinaDateKey(previous.last_review) : "";
  const elapsed = prevDate ? Math.max(0, daysBetweenDateKeys(prevDate, today)) : 0;
  const completedInitialWait = Boolean(
    options.legacyDue || (previous && previous.state === 0 && previous.reps === 0 && elapsed >= 1)
  );

  let nextStage;
  let scheduledDays;
  let state;
  let lapses = previous?.lapses || 0;

  if (safeRating === 1) {
    nextStage = 0;
    scheduledDays = EBBINGHAUS_INTERVAL_DAYS[0];
    state = previous && previous.reps > 0 ? 3 : 1;
    lapses += 1;
  } else if (safeRating === 2) {
    nextStage = Math.max(1, prevStage - 1);
    scheduledDays = EBBINGHAUS_INTERVAL_DAYS[nextStage - 1];
    state = 1;
  } else if (safeRating === 3) {
    nextStage = completedInitialWait
      ? Math.min(2, EBBINGHAUS_INTERVAL_DAYS.length)
      : Math.min(prevStage + 1, EBBINGHAUS_INTERVAL_DAYS.length);
    scheduledDays = EBBINGHAUS_INTERVAL_DAYS[nextStage - 1];
    state = 2;
  } else {
    nextStage = EBBINGHAUS_INTERVAL_DAYS.length;
    scheduledDays = MASTERED_DAYS;
    state = 2;
  }

  return {
    due: chinaDayStart(shiftDateKey(today, scheduledDays)),
    last_review: now,
    rating: safeRating,
    state,
    reps: (previous?.reps || 0) + 1,
    lapses,
    stability: Math.max(1, scheduledDays),
    difficulty: safeRating === 1 ? 8 : safeRating === 2 ? 6 : safeRating === 3 ? 4 : 1,
    elapsed_days: elapsed,
    scheduled_days: scheduledDays,
    learning_steps: nextStage,
  };
}

export function effectiveCutoff(state, today) {
  return state?.ebbinghausSince > 0 ? state.ebbinghausSince : chinaDayStart(today);
}

export function isLegacyRecentDue(viewedAt, cutoff, today) {
  const time = Number(viewedAt);
  if (!Number.isFinite(time) || time <= 0 || time >= cutoff) return false;
  const day = chinaDateKey(time);
  return day < today && day >= shiftDateKey(today, -LEGACY_AUTO_WINDOW_DAYS);
}

export function isLegacyOlder(viewedAt, cutoff, today) {
  const time = Number(viewedAt);
  if (!Number.isFinite(time) || time <= 0 || time >= cutoff) return false;
  return chinaDateKey(time) < shiftDateKey(today, -LEGACY_AUTO_WINDOW_DAYS);
}

export function isDueForReview(state, wordId, now = Date.now()) {
  const card = state?.cards?.[wordId];
  if (card) return card.due <= now;
  const today = chinaDateKey(now);
  return isLegacyRecentDue(state?.viewed?.[wordId], effectiveCutoff(state, today), today);
}

export function dueSourceLabel(state, wordId, now = Date.now()) {
  const today = chinaDateKey(now);
  const card = state?.cards?.[wordId];
  if (card) {
    if (card.reps === 0) {
      const days = daysBetweenDateKeys(chinaDateKey(card.last_review), today);
      if (days <= 1) return "昨日新看";
      return `${days} 天前新看`;
    }
    if (card.rating === 1) return "忘记重学";
    if (card.rating === 2) return "模糊巩固";
    const stage = stageOf(card);
    return `第 ${Math.min(stage + 1, EBBINGHAUS_INTERVAL_DAYS.length)}/${EBBINGHAUS_INTERVAL_DAYS.length} 轮`;
  }
  const viewedAt = Number(state?.viewed?.[wordId] || 0);
  if (viewedAt > 0) {
    const days = daysBetweenDateKeys(chinaDateKey(viewedAt), today);
    if (days === 1) return "昨日新看";
    return `近7天 · ${days}天前`;
  }
  return "待复习";
}

export function formatDueLabel(card, now = Date.now()) {
  if (!card) return "未排期";
  if (isMasteredCard(card)) return "已掌握";
  if (card.due <= now) return "今日到期";
  const days = daysBetweenDateKeys(chinaDateKey(now), chinaDateKey(card.due));
  if (days <= 0) return "今日到期";
  if (days === 1) return "明天复习";
  return `${days} 天后复习`;
}

export function formatNextInterval(previous, rating, at = Date.now(), options = {}) {
  const next = rate(previous, rating, at, options);
  if (isMasteredCard(next)) return "已掌握";
  return next.scheduled_days === 1 ? "明天" : `${next.scheduled_days} 天后`;
}

export function queue(words, state, now = Date.now()) {
  const today = chinaDateKey(now);
  const cutoff = effectiveCutoff(state, today);
  const due = [];
  const seen = [];
  const fresh = [];
  const scheduled = [];
  const todayEnrolled = [];
  const todayViewed = [];
  const legacyOlder = [];
  const legacyRecentIds = new Set();

  for (const w of words) {
    const card = state.cards?.[w.id];
    const viewedAt = Number(state.viewed?.[w.id] || 0);
    if (viewedAt > 0 && chinaDateKey(viewedAt) === today) {
      todayViewed.push(w);
    }
    if (card) {
      if (card.due <= now) {
        due.push(w);
      } else if (card.reps === 0 && chinaDateKey(card.last_review) === today) {
        todayEnrolled.push(w);
        scheduled.push(w);
      } else {
        scheduled.push(w);
      }
    } else if (viewedAt > 0) {
      if (isLegacyRecentDue(viewedAt, cutoff, today)) {
        due.push(w);
        legacyRecentIds.add(w.id);
      } else if (isLegacyOlder(viewedAt, cutoff, today)) {
        legacyOlder.push(w);
        seen.push(w);
      } else {
        seen.push(w);
      }
    } else {
      fresh.push(w);
    }
  }

  const dueKey = (w) => {
    const card = state.cards?.[w.id];
    return card ? card.due : Number(state.viewed?.[w.id] || 0);
  };
  due.sort((a, b) => dueKey(a) - dueKey(b));
  scheduled.sort((a, b) => state.cards[a.id].due - state.cards[b.id].due);
  return { due, seen, fresh, scheduled, todayEnrolled, todayViewed, legacyOlder, legacyRecentIds };
}

export function forecast(words, state, days = 7, now = Date.now()) {
  const today = chinaDateKey(now);
  const { due, scheduled } = queue(words, state, now);
  const buckets = new Map();
  for (let i = 0; i < days; i += 1) {
    const date = shiftDateKey(today, i);
    buckets.set(date, {
      date,
      label: i === 0 ? "今天" : i === 1 ? "明天" : date.slice(5),
      count: i === 0 ? due.length : 0,
    });
  }
  for (const w of scheduled) {
    const card = state.cards?.[w.id];
    if (!card || isMasteredCard(card)) continue;
    const date = chinaDateKey(card.due);
    const bucket = buckets.get(date);
    if (bucket) bucket.count += 1;
  }
  return [...buckets.values()];
}
