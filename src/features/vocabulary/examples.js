import { MIN_EXAMPLES, mergeBilingualExamples } from "../../examples.js";
import exampleTranslations from "../../data/example-translations.json" with {type:"json"};
import exampleAdditions from "../../data/example-additions.json" with {type:"json"};

export const exampleLookupCache = new Map();

export function staticBilingualExamples(word) {
  const translated = (word.examples || [])
    .map((example) => ({
      en: typeof example === "string" ? example : example.en,
      zh: typeof example === "string" ? exampleTranslations[example] : example.zh,
      source: "local",
    }))
    .filter((example) => example.en && example.zh);
  const seen = new Set(translated.map((example) => example.en.toLowerCase()));
  const combined = [...translated];

  for (const example of exampleAdditions[word.term.toLowerCase()] || []) {
    if (seen.has(example.en.toLowerCase())) continue;
    seen.add(example.en.toLowerCase());
    combined.push({ ...example, source: "local" });
  }

  return combined;
}

export function loadCorpusExamples(term, signal) {
  const key = String(term || "").trim().toLowerCase();
  if (!key) return Promise.resolve([]);
  const cached = exampleLookupCache.get(key);
  if (cached && cached.expires > Date.now()) return Promise.resolve(cached.examples);
  exampleLookupCache.delete(key);

  const endpoint = import.meta.env?.VITE_EXAMPLES_URL || "/api/examples";
  return fetch(`${endpoint}?word=${encodeURIComponent(term)}`, { signal })
    .then(async (response) => {
      if (!response.ok) throw new Error("例句查询失败");
      const payload = await response.json();
      const examples = Array.isArray(payload.examples) ? payload.examples : [];
      if (exampleLookupCache.size >= 200) exampleLookupCache.delete(exampleLookupCache.keys().next().value);
      exampleLookupCache.set(key, { examples, expires: Date.now() + (examples.length < MIN_EXAMPLES ? 60000 : 3600000) });
      return examples;
    })
    .catch((error) => {
      if (error?.name === "AbortError") throw error;
      return [];
    });
}

export async function examplesForPlayback(word) {
  const localExamples = staticBilingualExamples(word);
  const remoteExamples = await loadCorpusExamples(word.term);
  return mergeBilingualExamples(remoteExamples || [], localExamples);
}
