import { containsTerm } from "../examples.js";

export function targets(words) {
  const unique = new Map();
  for (const word of words) {
    const key = word.term.trim().toLowerCase();
    if (key && key.length <= 60 && !unique.has(key)) unique.set(key,word);
    if (unique.size === 5) break;
  }
  return [...unique.values()];
}

// Keep evidence for the learner's turns only, with exact word boundaries.
export function evidence(words,turns) {
  return words.map(word=>({word,examples:turns.filter((turn,i)=>i%2===1 && containsTerm(turn,word.term.trim()))}));
}

export function fragments(passage,words) {
  const ordered = [...words].sort((a,b)=>b.term.length-a.term.length);
  const fragments = [];
  const pattern = ordered.map(w=>w.term.trim().replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|");
  if (!pattern) return [{text:passage}];
  let offset = 0;
  const match = new RegExp("(?<![A-Za-z])(?:"+pattern+")(?![A-Za-z])","gi");
  for (const item of passage.matchAll(match)) {
    fragments.push({text:passage.slice(offset,item.index)});
    fragments.push({text:item[0],word:ordered.find(w=>w.term.trim().toLowerCase()===item[0].toLowerCase())});
    offset = item.index+item[0].length;
  }
  fragments.push({text:passage.slice(offset)});
  return fragments;
}

export function localActivity({mode,terms,topic,turns}) {
  if (mode==="dialogue") {
    const prompts = [
      "You're preparing a talk on “"+topic+"”. How would you open it?",
      "Can you give your audience a concrete example?",
      "What problem could someone face in that situation?",
      "How would you solve it?",
      "What's the main point you'd like everyone to remember?"
    ];
    return {reply:prompts[turns.length/2]+" Try using “"+terms[turns.length/2%terms.length]+"”."};
  }
  return {
    passage:"On Friday, Lin joined a workshop on “"+topic+"”. The teacher wrote a list on the board: "+
      terms.join(", ")+". Lin copied the list onto cards. Instead of reading the cards again, she asked a partner to hide them. She then tried to tell a story using every word. When she got stuck, her partner showed her just the first letter.",
    question:"What did Lin's partner do when she needed help?",
    choices:["Read the whole list.","Showed a single letter.","Wrote the story for her."],answer:1
  };
}
