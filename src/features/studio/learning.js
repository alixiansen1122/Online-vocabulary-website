import { splitTerm } from "../../core/terms.js";
import { chinaDateKey } from "../../studyStats.js";
import { isDueForReview } from "./schedule.js";

export const levels = ["未学习", "学习中", "模糊", "熟练", "掌握"];
export function levelOf(state, id) {
  const card = state.cards[id], record = state.spellingRecords[id];
  if (card) {
    if (card.rating < 3) return 2;
    if (card.state === 2) return card.scheduled_days >= 21 ? 4 : 3;
    return 1;
  }
  if (record?.lastWrongAt > record?.clearedAt) return 2;
  if (record?.reviewStage >= 4) return 4;
  if (record?.reviewStage >= 2) return 3;
  return state.viewed[id] || record ? 1 : 0;
}

export function dotLevelOf(state, id, now = Date.now()) {
  if (!state.dailyDot) return levels[levelOf(state, id)];
  const viewedAt = state.viewed?.[id];
  if (viewedAt && chinaDateKey(viewedAt) === chinaDateKey(now)) return "今日已看";
  if (isDueForReview(state, id, now)) return "今日待复习";
  return "今日未看";
}
export function shuffle(words) {
  const result = words.slice();
  for (let i = result.length-1; i>0; i--) {
    const j = Math.floor(Math.random() * (i+1));
    [result[i],result[j]] = [result[j],result[i]];
  }
  return result;
}
export function dictionary(words) {
  const map = new Map();
  for (const word of words) {
    const term = word.term.trim().toLowerCase();
    if (!map.has(term)) map.set(term,word);
  }
  return map;
}
export function lookup(map, text) {
  const key = text.trim().toLowerCase().replace(/[’]/g,"'").replace(/\s+/g," ");
  if (map.has(key)) return map.get(key);
  for (const [suffix, end] of [["ies","y"],["ied","y"],["s",""],["es",""],["ed",""],["ed","e"],["ing",""],["ing","e"],["'s",""]]) {
    if (key.endsWith(suffix)) {
      const word = map.get(key.slice(0,-suffix.length)+end);
      if (word) return word;
    }
  }
}
export function passageWords(map, text) {
  return [...new Set((text.match(/[a-z]+(?:['’-][a-z]+)*/gi) || []).map(s=>lookup(map,s)).filter(Boolean))];
}
function close(a,b) {
  if (a === b || Math.abs(a.length-b.length)>1) return false;
  let i=0;
  while(i<a.length && a[i]===b[i]) i++;
  return a.length===b.length ? a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && b[i]===a[i+1] && a.slice(i+2)===b.slice(i+2))
    : a.length>b.length ? a.slice(i+1)===b.slice(i) : b.slice(i+1)===a.slice(i);
}
export function comparison(word, words) {
  const a=word.term.toLowerCase(), near=[], roots=[];
  const stem=a.replace(/(ization|ation|ment|ness|less|able|ible|ity|ism|ing|ed|ive|al|ly|s)$/,"");
  for (const w of words) {
    const b=w.term.toLowerCase();
    if (a===b) continue;
    if (close(a,b)) near.push(w);
    else if (stem.length>=4 && b.includes(stem) || a.length>=7 && a.slice(-6)===b.slice(-6)) roots.push(w);
    if (near.length>=4 && roots.length>=4) break;
  }
  return [near.slice(0,4),roots.slice(0,4)];
}
export function analyzeErrors(records, byId) {
  const letters=new Map(), syllables=new Map(), mistakes=[];
  const bump=(map,s)=>map.set(s,(map.get(s)||0)+1);
  for (const [id,r] of Object.entries(records)) {
    const word=byId.get(id);
    if (!word || !r.errors) continue;
    const target=word.term.toLowerCase().replace(/[^a-z]/g,"");
    const wrong=r.lastWrongInput.toLowerCase().replace(/[^a-z]/g,"");
    let i=0;
    while (i<target.length && target[i]===wrong[i]) i++;
    let index=0;
    if (i<target.length || i<wrong.length) {
      bump(letters,(target[i]||"∅")+" → "+(wrong[i]||"∅"));
      const part=splitTerm(word).find(p=>(index+=p.replace(/[^a-z]/ig,"").length)>i);
      if(part) bump(syllables,part);
    }
    mistakes.push({word,r});
  }
  const top=map=>[...map].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([s,n])=>s+" × "+n).join("　");
  return { letters:top(letters), syllables:top(syllables), mistakes:mistakes.sort((a,b)=>b.r.errors-a.r.errors) };
}