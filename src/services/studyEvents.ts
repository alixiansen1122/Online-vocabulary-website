import { chinaDateKey } from "../studyStats.js";
import type { StudyEvent } from "../core/model.ts";

export type EventInput = Pick<StudyEvent, "type" | "wordId"> & Partial<StudyEvent>;

export function makeEvent(input: EventInput): StudyEvent {
  const occurredAt = Number(input.occurredAt) || Date.now();
  const id = input.id || (input.type === "word_viewed"
    ? `word_viewed:${chinaDateKey(occurredAt)}:${input.wordId.slice(0, 180)}`
    : crypto.randomUUID());
  return {
    id, type: input.type, occurredAt, wordId: input.wordId, wordTerm: input.wordTerm || "",
    bookId: input.bookId || "", bookTitle: input.bookTitle || "",
    correct: input.correct === true, firstTry: input.firstTry === true, review: input.review === true,
  };
}

export function eventBatch(inputs: EventInput[]): StudyEvent[] {
  const events = new Map<string, StudyEvent>();
  for (const input of inputs) {
    const event = makeEvent(input);
    events.set(event.id, event);
  }
  return [...events.values()];
}
