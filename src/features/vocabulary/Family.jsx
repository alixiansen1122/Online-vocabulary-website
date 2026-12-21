import WordFamilyView from "../../WordFamilyView.jsx";
import { speakWord } from "../../offlineTts.js";
import { ALL_WORDS } from "../../core/vocabulary.js";
import { createFamilyLookup } from "../../wordFamilies.js";
import wordFamilies from "../../data/word-families.json";

const lookup = createFamilyLookup(ALL_WORDS, wordFamilies);

export default function Family({ word, accent, favorites, onFamilyFavorite, roots }) {
  const props = roots
    ? { mode: "roots", groups: lookup.rootGroups(word) }
    : { mode: "derivatives", rows: lookup.derivatives(word) };
  return <WordFamilyView {...props} word={word} favorites={favorites} onFavorite={onFamilyFavorite} onSpeak={term => speakWord(term, accent)} />;
}
