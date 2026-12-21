import { useDeferredValue, useMemo } from "react";
import { ArrowLeft, Clock, Search, Trash2, X } from "lucide-react";
import { IconButton } from "../../shared/IconButton.jsx";
import { HighlightedTerm } from "../vocabulary/ExampleContent.jsx";
import { buildSearchIndex, searchWords } from "./searchEngine.ts";

const MAX_VISIBLE_SEARCH_RESULTS = 200;

export function SearchPage({ book, query, onQueryChange, onBack, onSelectResult, searchHistory, onSelectHistory, onRemoveHistory, onClearHistory }) {
  const deferredQuery = useDeferredValue(query);
  const normalizedQuery = deferredQuery.trim().toLowerCase();
  const highlightTerm = normalizedQuery.replace(/^[/[\]]+|[/[\]]+$/g, "");

  const indexedWords = useMemo(() => buildSearchIndex(book.chapters), [book.chapters]);
  const results = useMemo(() => searchWords(indexedWords, normalizedQuery), [indexedWords, normalizedQuery]);

  const visibleResults = useMemo(() => results.slice(0, MAX_VISIBLE_SEARCH_RESULTS), [results]);

  const handleSelectResult = (id) => {
    if (query.trim()) onSelectHistory(query.trim());
    onSelectResult(id);
  };

  return (
    <main className="min-h-screen bg-white text-slate-950 lg:h-screen lg:min-h-0 lg:overflow-y-auto">
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2 px-3 sm:h-16 sm:px-4">
          <IconButton label="返回词汇" onClick={onBack}>
            <ArrowLeft className="h-5 w-5 sm:h-6 sm:w-6" />
          </IconButton>
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 border-b border-slate-200 text-slate-500">
            <Search className="h-5 w-5 shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="搜索单词、释义或音标"
              className="h-full min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400"
            />
          </label>
          {query && (
            <IconButton label="清空搜索" onClick={() => onQueryChange("")}>
              <X className="h-5 w-5 sm:h-6 sm:w-6" />
            </IconButton>
          )}
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-4 py-4 sm:px-5">
        <div className="mb-3 flex items-center justify-between text-sm font-semibold text-slate-400">
          <span>{book.title}</span>
          {normalizedQuery && <span>{results.length} 个结果</span>}
        </div>

        {!normalizedQuery && searchHistory.length > 0 && (
          <div className="mb-6">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-500">
                <Clock className="h-4 w-4" />
                搜索历史
              </div>
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 transition hover:text-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                清空
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {searchHistory.map((item) => (
                <div
                  key={item}
                  className="group inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1.5 pl-3 pr-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200"
                >
                  <button
                    type="button"
                    onClick={() => onQueryChange(item)}
                    className="shrink-0"
                  >
                    {item}
                  </button>
                  <button
                    type="button"
                    aria-label="删除"
                    title="删除"
                    onClick={() => onRemoveHistory(item)}
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-red-100 hover:text-red-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {!normalizedQuery && searchHistory.length === 0 && (
          <div className="py-16 text-center text-sm text-slate-400 sm:text-base">输入关键词开始搜索</div>
        )}

        {normalizedQuery && results.length === 0 && (
          <div className="py-16 text-center text-sm text-slate-400 sm:text-base">没有找到匹配的单词</div>
        )}

        <div className="divide-y divide-slate-100">
          {visibleResults.map((word) => {
            const displayPhonetic = word.phoneticUs || word.phoneticUk || word.phonetic;
            return (
              <button
                key={word.id}
                type="button"
                onClick={() => handleSelectResult(word.id)}
                className="flex w-full items-start justify-between gap-4 py-4 text-left transition hover:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-bold text-slate-950 sm:text-xl">
                      <HighlightedTerm text={word.term} term={highlightTerm} />
                    </span>
                    {displayPhonetic && (
                      <span className="text-sm font-semibold text-slate-400">
                        <HighlightedTerm text={displayPhonetic} term={highlightTerm} />
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-sm leading-6 text-slate-700 sm:text-base">
                    <span className="font-semibold">{word.pos}</span>{" "}
                    <HighlightedTerm text={word.meaning} term={highlightTerm} />
                  </div>
                  <div className="mt-2 text-xs font-semibold text-orange-600 sm:text-sm">{word.chapterTitle}</div>
                </div>
                <ArrowLeft className="mt-1 h-5 w-5 rotate-180 text-slate-300" />
              </button>
            );
          })}
        </div>
        {results.length > visibleResults.length && (
          <div className="py-6 text-center text-xs font-semibold text-slate-400 sm:text-sm">
            已显示前 {visibleResults.length} 条最相关结果，继续输入可进一步精确筛选
          </div>
        )}
      </section>
    </main>
  );
}
