import { lazy, Suspense } from "react";
import { Volume2 } from "lucide-react";
import { speakWord } from "../../offlineTts.js";
import WordFamilyView from "../../WordFamilyView.jsx";
import { FAMILY_LOOKUP, SYNONYM_LOOKUP } from "../../core/vocabulary.js";
import { NOTE_TAB, EXAMPLE_TAB, AFFIX_TAB } from "./tabs.js";
import { ExampleContent } from "./ExampleContent.jsx";

const RichNoteEditor = lazy(() => import("../../RichNoteEditor.jsx"));

function derivativeMeaningLines(pos, meaning) {
  return String(meaning || "")
    .split("\n")
    .map((line, index) => {
      const trimmed = line.trim();
      const match = trimmed.match(/^((?:adj|adv|aux|conj|det|int|n|num|phr|pl|prep|pron|v|vi|vt)\.)\s*(.*)$/i);
      if (match) return { pos: match[1], meaning: match[2] };
      return { pos: index === 0 ? pos : "", meaning: trimmed };
    })
    .filter((line) => line.pos || line.meaning);
}

function DerivativeMeaning({ pos, meaning }) {
  const lines = derivativeMeaningLines(pos, meaning);
  return (
    <div className="space-y-1">
      {lines.map((line, index) => (
        <p key={`${line.pos}-${line.meaning}-${index}`} className="text-sm leading-6 text-slate-700 sm:text-base sm:leading-7">
          {line.pos && <strong className="mr-1.5 font-extrabold text-slate-950">{line.pos}</strong>}
          <span>{line.meaning}</span>
        </p>
      ))}
    </div>
  );
}

export function DetailContent({ tab, word, accent, note, onPlayExample, onChangeNote, favorites, onFamilyFavorite }) {
  if (tab === NOTE_TAB) {
    return (
      <Suspense fallback={<div className="min-h-48 animate-pulse rounded-xl border border-slate-200 bg-slate-50" aria-label="正在加载笔记编辑器" />}>
        <RichNoteEditor key={word.id} value={note} onChange={onChangeNote} word={word} />
      </Suspense>
    );
  }

  if (tab === EXAMPLE_TAB) {
    return <ExampleContent word={word} onPlayExample={onPlayExample} />;
  }

  if (tab === "\u6d3e\u751f") {
    return <WordFamilyView mode="derivatives" word={word} rows={FAMILY_LOOKUP.derivatives(word)} favorites={favorites} onFavorite={onFamilyFavorite} onSpeak={(term) => speakWord(term, accent)} />;
  }

  if (tab === AFFIX_TAB) {
    return <WordFamilyView mode="roots" word={word} groups={FAMILY_LOOKUP.rootGroups(word)} favorites={favorites} onFavorite={onFamilyFavorite} onSpeak={(term) => speakWord(term, accent)} />;
  }

  if (tab === "\u8fd1\u4e49") {
    const synonyms = SYNONYM_LOOKUP(word);
    if (!synonyms.length) return <p className="text-sm text-slate-400 sm:text-base">暂无符合当前释义的可靠近义词</p>;
    return (
      <div className="flex flex-col gap-2.5">
        {synonyms.map((item) => (
          <div key={item.term} className="rounded-lg bg-orange-50 px-3 py-2.5 sm:px-4 sm:py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" aria-label={`朗读 ${item.term}`} onClick={() => speakWord(item.term, accent)} className="inline-flex items-center gap-2 rounded text-base font-extrabold text-orange-700 focus-visible:outline-2 focus-visible:outline-orange-500 sm:text-lg">{item.term}<Volume2 aria-hidden="true" className="h-4 w-4" /></button>
              {item.inBook && (
                <span className="rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-700 sm:text-xs">
                  词库
                </span>
              )}
            </div>
            <div className="mt-1.5">
              <DerivativeMeaning pos={item.pos} meaning={item.meaning} />
              <p className="mt-1 text-xs leading-5 text-slate-500">对应义项：{item.sense}。{item.usage}</p>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return null;
}
