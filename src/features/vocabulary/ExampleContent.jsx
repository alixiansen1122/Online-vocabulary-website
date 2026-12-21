import { MAX_EXAMPLES, MIN_EXAMPLES, mergeBilingualExamples } from "../../examples.js";
import { useEffect, useMemo, useState } from "react";
import { Volume2 } from "lucide-react";
import { exampleLookupCache, staticBilingualExamples, loadCorpusExamples } from "./examples.js";

export function HighlightedTerm({ text, term }) {
  const source = String(text || "");
  const target = String(term || "").trim();
  if (!target) return source;

  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = source.split(new RegExp(`(${escaped})`, "gi"));

  return parts.map((part, index) =>
    part.toLowerCase() === target.toLowerCase() ? (
      <strong key={`${part}-${index}`} className="font-extrabold text-orange-600">
        {part}
      </strong>
    ) : (
      part
    ),
  );
}

export function ExampleContent({ word, onPlayExample }) {
  const localExamples = useMemo(() => staticBilingualExamples(word), [word]);
  const [lookup, setLookup] = useState({ term: word.term, loading: true, examples: [] });

  useEffect(() => {
    let active = true;
    const term = word.term;
    const cacheKey = term.trim().toLowerCase();
    const controller = new AbortController();
    let timer;

    const load = () => {
      loadCorpusExamples(term, controller.signal)
        .then((examples) => {
          if (active) setLookup({ term, loading: false, examples });
        })
        .catch(() => {});
    };

    if (exampleLookupCache.has(cacheKey)) load();
    else timer = window.setTimeout(load, 180);

    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
      controller.abort();
    };
  }, [word.term]);

  const loading = lookup.term !== word.term || lookup.loading;
  const examples = useMemo(
    () => mergeBilingualExamples(lookup.term === word.term ? lookup.examples : [], localExamples),
    [lookup, localExamples, word.term],
  );

  if (loading && examples.length === 0) {
    return (
      <div className="space-y-3" aria-label="正在搜索真实双语例句">
        {[1, 2, 3].map((item) => (
          <div key={item} className="animate-pulse rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-3 sm:px-4 sm:py-3.5">
            <div className="h-4 w-4/5 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-2/3 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }

  if (examples.length === 0) {
    return (
      <div className="rounded-xl bg-slate-50 px-4 py-8 text-center">
        <p className="text-sm font-semibold text-slate-500 sm:text-base">暂未找到可靠的中英双语例句</p>
        <p className="mt-2 text-xs leading-5 text-slate-400">为避免重复和生硬句型，这里不再使用通用模板补足数量。</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="px-1 text-xs text-slate-400">双语例句 {examples.length} / {MAX_EXAMPLES}</p>
      {examples.map((example, index) => (
        <div key={`${example.en}-${index}`} className="rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-3 sm:px-4 sm:py-3.5">
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 text-sm leading-7 text-slate-800 sm:text-base">
              <span className="mr-2 text-xs font-bold tabular-nums text-slate-300">{index + 1}</span>
              <HighlightedTerm text={example.en} term={word.term} />
            </p>
            <button
              type="button"
              aria-label={`朗读例句 ${index + 1}`}
              title="朗读例句"
              onClick={() => onPlayExample(word, examples, index)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-white hover:text-orange-500 active:scale-95"
            >
              <Volume2 className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 pl-5 text-sm leading-6 text-slate-500 sm:text-[15px] sm:leading-7">
            {example.zh}
          </p>
          {example.sourceUrl && (
            <a
              href={example.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-block pl-5 text-[10px] font-semibold text-slate-300 transition hover:text-orange-500 sm:text-xs"
            >
              {example.sourceLabel || "例句来源"}{example.sourceLicense ? ` · ${example.sourceLicense}` : ""}
            </a>
          )}
        </div>
      ))}
      {!loading && examples.length < MIN_EXAMPLES && (
        <p className="px-1 text-xs text-slate-400">目前找到 {examples.length} 条不重复的双语例句，后续查询会继续尝试补充。</p>
      )}
      {loading && examples.length < MAX_EXAMPLES && (
        <p className="px-1 text-xs font-semibold text-slate-400">正在继续搜索更多不重复的双语例句…</p>
      )}
    </div>
  );
}
