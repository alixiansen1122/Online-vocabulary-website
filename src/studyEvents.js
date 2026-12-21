import { useCallback, useEffect, useRef, useState } from "react";
import { eventBatch } from "./services/studyEvents.ts";

const QUEUE_KEY = "word-memory-study-events-v1";
const BATCH_SIZE = 100;

function readQueue() {
  try {
    const parsed = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function useStudyEventQueue() {
  const queueRef = useRef([]);
  const flushingRef = useRef(false);
  const timerRef = useRef(null);
  const [revision, setRevision] = useState(0);

  const persist = useCallback(() => {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queueRef.current));
  }, []);

  const flush = useCallback(async () => {
    if (flushingRef.current || queueRef.current.length === 0) return;
    flushingRef.current = true;
    try {
      while (queueRef.current.length) {
        const batch = queueRef.current.slice(0, BATCH_SIZE);
        const response = await fetch("/api/stats", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ events: batch }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "学习统计同步失败");
        const sentIds = new Set(batch.map((event) => event.id));
        queueRef.current = queueRef.current.filter((event) => !sentIds.has(event.id));
        persist();
        setRevision((value) => value + 1);
      }
    } catch {
      // Events remain in local storage and retry when the browser comes online.
    } finally {
      flushingRef.current = false;
    }
  }, [persist]);

  const enqueue = useCallback((candidate) => {
    const batch = eventBatch(Array.isArray(candidate) ? candidate : [candidate]);
    if (!batch.length) return;
    const byId = new Map(queueRef.current.map(event => [event.id, event]));
    batch.forEach(event => byId.set(event.id, event));
    queueRef.current = Array.from(byId.values());
    persist();
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(flush, 700);
  }, [flush, persist]);

  useEffect(() => {
    queueRef.current = readQueue();
    flush();
    const retry = () => flush();
    window.addEventListener("online", retry);
    return () => {
      window.removeEventListener("online", retry);
      window.clearTimeout(timerRef.current);
    };
  }, [flush]);

  return { enqueueStudyEvent: enqueue, flushStudyEvents: flush, statsRevision: revision };
}
