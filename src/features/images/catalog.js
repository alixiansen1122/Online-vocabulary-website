import images from "../../data/memory-images.json" with { type: "json" };
import { termKey } from "../../wordFamilies.js";

export const imageKey = term => String(term).normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
export const original = word => images[termKey(word.term)] || images[word.id];
export function catalog(rows) {
  const personal = new Map(), common = new Map();
  for (const row of rows) (row.shared ? common : personal).set(row.term, row);
  return { personal, common, current: term => personal.get(term) || common.get(term) };
}
export function matchName(name, terms) {
  const key = imageKey(name.split("/").pop().replace(/\.[^.]+$/, ""));
  if (terms.has(key)) return key;
  const normalized = key.replace(/^\d+[._ -]+/,"").replace(/-[a-f0-9]{12}$/,"").replace(/_/g," ");
  return terms.has(normalized) ? normalized : "";
}
export function similar(a,b) {
  if (!a || !b || a.length !== b.length) return false;
  let count = 0;
  for(let i=0;i<a.length;i++) if(a[i] !== b[i] && ++count > 4) return false;
  return true;
}
