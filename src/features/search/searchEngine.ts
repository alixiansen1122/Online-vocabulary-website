import { chapterLabel } from "../../core/chapterLabel.ts";

import type { Chapter } from "../../core/model.ts";

const IPA_CHAR_RE = /[ˈˌːæɑɒɔəɜɪʊʌθðʃʒŋɡɛ]/i;

function stripPhoneticDelimiters(value: string) {
  return String(value || "")
    .toLowerCase()
    .replace(/[/[\]ˈˌ'.,\s()-]+/g, "");
}

function rankWordMatch(entry: SearchEntry, rawQuery: string, cleanPhoneticQuery: string, allowPhoneticCleanMatch: boolean) {
  const { termLower, termParts, meaningLower, meaningSegments, phoneticLower, phoneticClean } = entry;
  if (termLower === rawQuery) return 0;
  if (termLower.startsWith(rawQuery)) return 1;
  if (termParts.some((part) => part.startsWith(rawQuery))) return 2;
  if (termLower.includes(rawQuery)) return 3;
  if (meaningSegments.some((segment) => segment === rawQuery)) return 4;
  if (meaningSegments.some((segment) => segment.startsWith(rawQuery))) return 5;
  if (meaningLower.includes(rawQuery)) return 6;
  if (phoneticLower && phoneticLower.includes(rawQuery)) return 7;
  if (allowPhoneticCleanMatch && cleanPhoneticQuery && phoneticClean.includes(cleanPhoneticQuery)) return 8;
  return -1;
}

export function buildSearchIndex(chapters: Chapter[]) {
  return chapters.flatMap((chapter, chapterIndex) =>
    chapter.words.map((word, wordIndex) => {
      const termLower = String(word.term || "").toLowerCase();
      const meaningSource = `${word.meaning || ""} ${word.rawMeaning || ""}`
        .replace(/^(?:(?:abbr|adj|adv|aux|conj|det|int|n|num|phr|pl|prep|pron|v|vi|vt)\.\s*)+/gi, "")
        .toLowerCase();
      const phoneticLower = [word.phoneticUs, word.phoneticUk, word.phonetic]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return {
        ...word,
        chapterTitle: chapterLabel(chapter, chapterIndex),
        indexOrder: chapterIndex * 10000 + wordIndex,
        termLower,
        termParts: termLower.split(/[\s\-/]+/).filter(Boolean),
        meaningLower: meaningSource,
        meaningSegments: meaningSource.split(/[；;，,、（）()【】\n]+/).map((item) => item.trim()).filter(Boolean),
        phoneticLower,
        phoneticClean: stripPhoneticDelimiters(phoneticLower),
      };
    })
  );
}

type SearchEntry = ReturnType<typeof buildSearchIndex>[number];

export function searchWords(indexedWords: SearchEntry[], query: string) {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];
  const hasPhoneticDelimiters = /^[/[]|[/\]]$/.test(normalizedQuery);
  const cleanPhoneticQuery = stripPhoneticDelimiters(normalizedQuery);
  const allowPhoneticCleanMatch =
    (hasPhoneticDelimiters && cleanPhoneticQuery.length >= 2) || IPA_CHAR_RE.test(normalizedQuery);

  const matched = [];
  for (const entry of indexedWords) {
    const rank = rankWordMatch(entry, normalizedQuery, cleanPhoneticQuery, allowPhoneticCleanMatch);
    if (rank >= 0) matched.push({ entry, rank });
  }

  matched.sort((left, right) => {
    if (left.rank !== right.rank) return left.rank - right.rank;
    if (left.rank <= 3 && left.entry.termLower.length !== right.entry.termLower.length) {
      return left.entry.termLower.length - right.entry.termLower.length;
    }
    return left.entry.indexOrder - right.entry.indexOrder;
  });

  return matched.map((item) => item.entry);
}
