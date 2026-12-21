import Hypher from "hypher";
import hyphenationPatterns from "hyphenation.en-us";
import syllableExceptions from "../data/syllable-exceptions.json";
import morphemes from "../data/morphemes.json";

const VOWELS = new Set(["a", "e", "i", "o", "u"]);
const hyphenator = new Hypher(hyphenationPatterns);
const termSegmentCache = new Map();

const MORPH_PREFIXES = morphemes.prefixes.map((p) => [p.m, p.n]).sort((a, b) => b[0].length - a[0].length);
const MORPH_SUFFIXES = morphemes.suffixes.map((s) => [s.m, s.n]).sort((a, b) => b[0].length - a[0].length);

const MORPH_DENY = new Set([
  "interior", "internal", "interim", "internet", "university", "universal", "universe",
]);

const morphCache = new Map();

function hasVowel(s) {
  for (const ch of s) if (VOWELS.has(ch) || ch === "y") return true;
  return false;
}

export function morphologySplit(term) {
  const key = String(term || "").toLowerCase().replace(/[^a-z]/g, "");
  if (!key || key.length < 5) return null;
  if (morphCache.has(key)) return morphCache.get(key);
  if (MORPH_DENY.has(key)) {
    morphCache.set(key, null);
    return null;
  }

  let prefix = "";
  for (const [p] of MORPH_PREFIXES) {
    if (p.length >= 4 && key.startsWith(p) && key.length - p.length >= 3) {
      prefix = p;
      break;
    }
  }
  const stem = key.slice(prefix.length);
  let suffix = "";
  for (const [s] of MORPH_SUFFIXES) {
    if (stem.length - s.length >= 3 && stem.endsWith(s)) {
      const root = stem.slice(0, stem.length - s.length);
      if (hasVowel(root)) {
        suffix = s;
        break;
      }
    }
  }
  const root = stem.slice(0, stem.length - suffix.length);

  if (!prefix && !suffix) {
    morphCache.set(key, null);
    return null;
  }

  const parts = [];
  if (prefix) parts.push(prefix);
  if (root) parts.push(root);
  if (suffix) parts.push(suffix);
  const result = parts.length > 1 ? parts : null;
  morphCache.set(key, result);
  return result;
}

export function splitTerm(word) {
  const term = String(word.term || "");
  const normalizedTerm = term.toLowerCase();
  if (termSegmentCache.has(normalizedTerm)) return termSegmentCache.get(normalizedTerm);

  const segments = term.split(/(\s+|[-/])/).flatMap((part) => {
    if (!part) return [];
    if (!part.trim() || /[\s\-/]/.test(part)) return [part];
    const key = part.toLowerCase();
    if (syllableExceptions[key]) return syllableExceptions[key];
    return hyphenator.hyphenate(part);
  });

  termSegmentCache.set(normalizedTerm, segments);
  return segments;
}

export function spellingPattern(word, separated) {
  const target = String(word.term || "").toLowerCase().replace(/[^a-z]/g, "");
  const groups = [];
  let letterIndex = 0;
  let previousWasLetters = false;

  for (const segment of separated ? splitTerm(word) : [word.term]) {
    const letters = [...segment].filter((character) => /[a-z]/i.test(character));
    if (letters.length > 0) {
      if (previousWasLetters) groups.push({ type: "separator", text: "·" });
      groups.push({
        type: "letters",
        slots: letters.map(() => ({ index: letterIndex++ })),
      });
      previousWasLetters = true;
      continue;
    }

    if (segment) {
      groups.push({ type: "separator", text: segment.trim() ? segment : "／" });
      previousWasLetters = false;
    }
  }

  return { target, groups };
}
