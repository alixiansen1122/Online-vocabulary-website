import { useEffect, useRef, useState } from "react";
import type { Chapter } from "../../core/model.ts";
import { emptyResults, searchPage, type SearchPageResult } from "./searchEngine.ts";

// Small books are faster in-process. For large imports keep one index in a worker,
// send only searchable fields once and return at most one screen of results.
const WORKER_THRESHOLD = 10_000;
type Response = { query: string; page: SearchPageResult };
type Answer = Response & { chapters: Chapter[] };

export function useSearchResults(chapters: Chapter[], wordCount: number, query: string) {
  const worker = useRef<Worker | null>(null);
  const [failed, setFailed] = useState<Chapter[] | null>(null);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const enabled = wordCount >= WORKER_THRESHOLD && typeof Worker !== "undefined" && failed !== chapters;
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    function fallback() {
      if (active) setFailed(chapters);
    }
    try {
      const instance = new Worker(new URL("./search.worker.ts", import.meta.url), { type: "module" });
      worker.current = instance;
      instance.onmessage = ({ data }: MessageEvent<Response>) => {
        if (active) setAnswer({ chapters, ...data });
      };
      instance.onerror = instance.onmessageerror = fallback;
      instance.postMessage({ chapters: chapters.map(({ id, title, declaredCount, words }) => ({
        id, title, declaredCount,
        words: words.map(({ id, term, pos, meaning, rawMeaning, phonetic, phoneticUs, phoneticUk }) => ({
          id, term, pos, meaning, rawMeaning, phonetic, phoneticUs, phoneticUk,
        })),
      })) });
    } catch { fallback(); }
    return () => {
      active = false;
      worker.current?.terminate();
      worker.current = null;
    };
  }, [enabled, chapters]);

  useEffect(() => {
    if (enabled && query) worker.current?.postMessage({ query });
  }, [enabled, chapters, query]);

  if (!enabled) return searchPage(chapters, query);
  if (!query) return emptyResults;
  return answer?.chapters === chapters && answer.query === query ? answer.page : null;
}
