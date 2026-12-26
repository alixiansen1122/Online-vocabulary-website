import { lazy, Suspense } from "react";
import { optionalModule } from "../../shared/optionalModule.jsx";
import { NOTE_TAB, EXAMPLE_TAB, AFFIX_TAB } from "./tabs.js";
import { ExampleContent } from "./ExampleContent.jsx";

const RichNoteEditor = lazy(() => import("../../RichNoteEditor.jsx"));
const FamilyModule = optionalModule(() => import("./Family.jsx"));
const SynonymModule = optionalModule(() => import("./Synonyms.jsx"));

export function DetailContent({ onExplain, learning, tab, word, accent, note, onPlayExample, onChangeNote, favorites, onFamilyFavorite }) {
  if (tab === NOTE_TAB) {
    return (
      <Suspense fallback={<div className="min-h-48 animate-pulse rounded-xl border border-slate-200 bg-slate-50" aria-label="正在加载笔记编辑器" />}>
        <RichNoteEditor key={word.id} value={note} onChange={onChangeNote} word={word} />
      </Suspense>
    );
  }

  if (tab === EXAMPLE_TAB) {
    return <ExampleContent onExplain={onExplain} learning={learning} word={word} onPlayExample={onPlayExample} />;
  }

  if (tab === "派生" || tab === AFFIX_TAB) {
    return (
      <FamilyModule>
        {Family => <Family word={word} roots={tab === AFFIX_TAB} accent={accent} favorites={favorites} onFamilyFavorite={onFamilyFavorite} />}
      </FamilyModule>
    );
  }
  if (tab === "近义") {
    return <SynonymModule>{Synonyms => <Synonyms word={word} accent={accent} />}</SynonymModule>;
  }
  return null;
}

DetailContent.preload = tab => {
  if (tab === "派生" || tab === AFFIX_TAB) FamilyModule.preload();
  if (tab === "近义") SynonymModule.preload();
};
