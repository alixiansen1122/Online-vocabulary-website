import test from "node:test";
import assert from "node:assert/strict";
import { queryHistory, getLearningStats, getWrongWords, getDueReviews } from "./agent/queries.ts";

const now = Date.parse("2026-01-03T12:00:00+08:00");
function event(id, wordId, date, extra = {}) {
  return { id, wordId, bookId: "book", occurredAt: Date.parse(date + "+08:00"),
    type: "spelling_attempt", correct: false, ...extra };
}
const events = [
  event("1", "a", "2025-12-27T23:59"),
  ...Array(2).fill(event("2", "a", "2025-12-28T00:00")),
  event("3", "b", "2026-01-01T09:00"),
  event("4", "b", "2026-01-02T10:00"),
  event("5", "b", "2026-01-02T10:01", { correct: true }),
  event("6", "c", "2026-01-03T09:00", { type: "word_viewed" }),
  event("7", "d", "2026-01-03T09:30"),
  event("8", "a", "2026-01-03T12:01"),
  event("9", "c", "2026-01-03T09:30", { bookId: "other" }),
];
const context = { owner: "test", history: { owner: "test", events }, now,
  book: { id: "book", words: ["a","b","c"].map(id => ({ id, term: id })) },
  records: { b: { nextReviewAt: now }, d: { nextReviewAt: 1 } } };
test("近七个北京时间自然日：跨年、去重、删除、词本隔离和重试", () => {
  const data = queryHistory(context);
  assert.deepEqual(getLearningStats(data), { attempts: 4, errors: 3, firstTryCorrect: 0 });
  assert.deepEqual(getWrongWords(data).map(w => [w.id,w.errors]), [["a",1],["b",2]]);
  assert.deepEqual(getDueReviews(data), ["b"]);
  assert.equal(data.from, "2025-12-28");
  assert.equal(queryHistory(context, 1).attempts, 0);
});
test("无历史不使用累计错误数；账号切换拒绝旧结果", () => {
  const empty = queryHistory({ ...context, history: { owner: "test", events: [] } });
  assert.deepEqual(getWrongWords(empty), []);
  assert.equal(empty.earliest, null);
  assert.throws(() => queryHistory({ ...context, owner: "another" }));
});
test("首答全对和时间上界", () => {
  const data = queryHistory({ ...context, history: {owner:"test",events:[
    event("10","a","2026-01-03T12:00",{correct:true, firstTry:true})
  ]}});
  assert.deepEqual(getLearningStats(data), { attempts: 1, errors: 0, firstTryCorrect: 1 });
  assert.equal(data.earliest,"2026-01-03");
});
