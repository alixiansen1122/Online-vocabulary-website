import {queue} from "../studio/schedule.js";
import {orderPractice,makeRound,validRound,keyFor,write} from "../learn/progress.js";

export function recommend(book,stored,skills,due){
  const missed=book.words.filter(w=>stored.spellingRecords[w.id]?.errors>0||
    Object.values(skills[w.id]||{}).some(row=>row.n>row.ok));
  const recent=book.words.filter(w=>stored.viewed[w.id]).sort((a,b)=>stored.viewed[b.id]-stored.viewed[a.id]);
  const ordered=[...due,...orderPractice(missed,"weak",skills,stored.spellingRecords),...recent];
  return makeRound(ordered,"mixed",20,skills);
}
export function prepareSmart(owner,book,stored){
  const key=keyFor(owner,"mix",book.id);
  let saved;
  try{
    const raw=localStorage.getItem(key);
    saved=raw===null?{run:null,skills:{}}:JSON.parse(raw);
  }catch{return "无法读取专项进度，请先检查本机存储。";}
  if(!saved?.skills||typeof saved.skills!=="object"||saved.run&&!validRound(saved.run,new Map(book.words.map(w=>[w.id,w])))){
    return "原练习与当前词书不匹配，请先到混合复习检查断点。";
  }
  if(saved.run?.items[saved.run.index])return "";
  const {due}=queue(book.words,stored,Date.now());
  const run=recommend(book,stored,saved.skills,due);
  if(!run.items.length)return "本书还没有可复习的词，先去背几个词吧。";
  if(!write(key,{...saved,run}))return "本机空间不足，无法保存新练习。";
  return "";
}
