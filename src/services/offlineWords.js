import { ALL_WORDS } from "../core/vocabulary.js";

const CACHE = "reader-offline-words-v1";
const KEY = "/offline-words.json";
let dictionary;

// Only store canonical public words. Never expose a private phrase or user metadata on the signed-out page.
export function publicTerms(words) {
  dictionary ??= new Map(ALL_WORDS.map(w => [w.term.trim().toLowerCase(), w.term]));
  return [...new Set(words.map(w => dictionary.get(w.term.trim().toLowerCase())).filter(Boolean))];
}

export async function savedTerms() {
  if (!window.caches || !navigator.serviceWorker) throw Error("当前浏览器无法使用离线缓存。");
  const response = await (await caches.open(CACHE)).match(KEY);
  return response ? await response.json() : [];
}

export async function saveTerms(words) {
  const terms = [...new Set([...(await savedTerms()), ...publicTerms(words)])];
  const shell = await caches.match("/offline.html", {cacheName:"ielts-offline-v5"});
  if (!shell || !navigator.serviceWorker.controller) throw Error("离线页面尚未准备好，请联网刷新后重试。");
  await (await caches.open(CACHE)).put(KEY, Response.json(terms));
  return terms;
}

export async function clearTerms() {
  await caches.delete(CACHE);
}
