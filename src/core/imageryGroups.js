import { imageryTermKey } from "../imagery.js";

// Consecutive words share a module. A term always resolves to the same preset even
// in a custom book, a favorites list, or a different sense of the word.
export function imageryGroups(words) {
  const byTerm = new Map();
  words.forEach((word, i) => byTerm.set(imageryTermKey(word.term), Math.floor(i / 256)));
  return {
    count: Math.ceil(words.length / 256) || 1,
    forTerm: term => byTerm.get(imageryTermKey(term)) ?? 0,
  };
}
