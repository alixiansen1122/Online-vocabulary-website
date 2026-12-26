import { containsTerm } from "../examples.js";

export function coachMessage(error){
  const messages={QUOTA:'今天这类练习的额度已用完，明天再试或先使用本地练习',NO_SESSION:"云函数没有收到登录身份，请重新登录后重试",DENIED:"此账号暂未开通云端教练权限",CONFIG:"模型授权配置异常，请联系管理员",BUSY:"免费模型繁忙或请求过多，请稍后再试",NETWORK:"暂时连不上教练服务，请检查网络",TIMEOUT:"模型响应超时",FORMAT:"模型返回的格式不符合要求"};
  return Object.hasOwn(messages,error?.coachCode)?messages[error.coachCode]:"云端生成未完成，请稍后重试";
}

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
