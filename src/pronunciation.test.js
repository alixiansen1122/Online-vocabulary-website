import test from "node:test";
import assert from "node:assert/strict";
import { ALL_WORDS, phoneticFor } from "./core/vocabulary.js";
import { buildSearchIndex, searchWords } from "./features/search/searchEngine.ts";

test("both accent fields are complete learner IPA and match the reader", () => {
  assert.equal(ALL_WORDS.length, 3673);
  assert.equal(new Set(ALL_WORDS.map(w => w.id)).size, 3673);
  for (const word of ALL_WORDS) {
    for (const accent of ["us", "uk"]) {
      const ipa = accent === "us" ? word.phoneticUs : word.phoneticUk;
      const label = word.id + " " + accent;
      assert.match(ipa, /^\/[ abdefghijklmnoprstuvwzæðŋɑɒɔəɚɜɝɪʃʊʌʒˈˌːθ]+\/$/u, label);
      assert.match(ipa, /[aeiouæɑɒɔəɚɜɝɪʊʌ]/u, label);
      assert.doesNotMatch(ipa, /[ˌˈ][ˌːˈ]|ːː|ˈ.*ˈ|[ˈˌ ]\/$/u, label);
      assert.doesNotMatch(ipa, accent === "us" ? /ɒ|əʊ/ : /ɚ|ɝ|oʊ/, label);
      assert.equal(phoneticFor(word, accent), ipa, label);
    }
    assert.equal(word.phonetic, word.phoneticUs, word.id);
  }
});

test("primary readings follow the first sense, including repeat entries and phrases", () => {
  for (const [term, us, uk = us] of [
    ["lead", "liːd"], ["bow", "baʊ"], ["desert", "ˈdezɚt", "ˈdezət"],
    ["refuse", "rɪˈfjuːz"], ["wound", "wuːnd"], ["minute", "ˈmɪnɪt"],
    ["permit", "pɚˈmɪt", "pəˈmɪt"], ["record", "ˈrekɚd", "ˈrekɔːd"],
    ["lithosphere", "ˈlɪθəsfɪr", "ˈlɪθəsfɪə"],
    ["hydrosphere", "ˈhaɪdroʊsfɪr", "ˈhaɪdrəʊsfɪə"],
    ["El Niño", "el ˈniːnjoʊ", "el ˈniːnjəʊ"],
    ["resume", "rɪˈzuːm", "rɪˈzjuːm"], ["résumé", "ˈrezəmeɪ", "ˈrezjuːmeɪ"],
  ]) {
    const matches = ALL_WORDS.filter(w => w.term === term);
    assert.equal(matches.length, ["bow", "permit"].includes(term) ? 2 : 1, term);
    for (const w of matches) {
      assert.deepEqual([w.phoneticUs,w.phoneticUk], ["/"+us+"/","/"+uk+"/"], w.id);
    }
  }
  const index = buildSearchIndex([{ id: "all", words: ALL_WORDS }]);
  assert.ok(searchWords(index,"pɚmɪt").some(w => w.term === "permit"));
});
