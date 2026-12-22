import { createEmptyCard, fsrs } from "ts-fsrs";

const scheduler = fsrs({enable_fuzz:false});
export function rate(previous, rating, at=Date.now()) {
  const now=new Date(Math.max(at,(previous?.last_review || 0)+1));
  const card=previous ? {...previous, due:new Date(previous.due), last_review:new Date(previous.last_review)} : createEmptyCard(now);
  const result=scheduler.next(card, now, rating).card;
  return {...result, due:+result.due, last_review:+now, rating};
}
export function queue(words, state, now=Date.now()) {
  const due=[], seen=[], fresh=[];
  for (const w of words) {
    const card=state.cards[w.id];
    if (card) { if(card.due<=now) due.push(w); }
    else if (state.viewed[w.id]) seen.push(w);
    else fresh.push(w);
  }
  due.sort((a,b)=>state.cards[a.id].due-state.cards[b.id].due);
  return {due,seen,fresh};
}