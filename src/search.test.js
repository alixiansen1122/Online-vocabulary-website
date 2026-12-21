import test from "node:test";
import assert from "node:assert/strict";
import { ALL_WORDS, buildWordBooks } from "./core/vocabulary.js";
import { buildSearchIndex, searchWords } from "./features/search/searchEngine.ts";

test("grouped book preserves all IDs, ordering and family favorites", () => {
  const extra = { id: "family-kitten", term: "kitten" };
  const [book, favorites] = buildWordBooks([ALL_WORDS[0].id, extra.id], [], [extra]);
  assert.equal(book.chapters.length, 22);
  assert.equal(new Set(book.words.map(w => w.id)).size, 3673);
  assert.equal(book.words[0].term, "atmosphere");
  assert.deepEqual(favorites.words, [ALL_WORDS[0], extra]);
});

test("search ranks exact term, prefix, phrase, substring, Chinese and IPA matches", () => {
  const idx = buildSearchIndex([{ id: "one", words: [
    { term: "party" }, { term: "art", meaning: "n. 艺术", phoneticUs: "/ˈɑːrt/" },
    { term: "fine art" }, { term: "artist" }, { term: "painting", meaning: "art" },
  ] }]);
  const find = (q) => searchWords(idx, q).map(w => w.term);
  assert.deepEqual(find(" ART "), ["art", "artist", "fine art", "party", "painting"]);
  assert.deepEqual(find("艺术"), ["art"]);
  assert.deepEqual(find("/ɑːrt/"), ["art"]);
  assert.deepEqual(find(" "), []);
});
