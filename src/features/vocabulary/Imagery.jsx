import loaders from "reader-imagery:index";
import { imageryGroups } from "../../core/imageryGroups.js";
import { ALL_WORDS } from "../../core/vocabulary.js";
import { resolveWordImagery } from "../../imagery.js";
import { optionalModule } from "../../shared/optionalModule.jsx";
import WordImageryCard from "../../WordImageryCard.jsx";

const modules = loaders.map(load => optionalModule(load));
const groups = imageryGroups(ALL_WORDS);

export function Imagery({ word, imageries, onSave }) {
  const Presets = modules[groups.forTerm(word.term)];
  const card = presets => (
    <WordImageryCard word={word} {...resolveWordImagery(word, imageries, presets)} onSave={onSave} />
  );
  const custom = card({});
  return <Presets fallback={imageries[word.id] ? custom : null} offline={custom}>{card}</Presets>;
}

Imagery.preload = term => modules[groups.forTerm(term)].preload();
