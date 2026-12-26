import {chinaDateKey,shiftDateKey} from "../../studyStats.js";
import {shuffle} from "../studio/learning.js";
import {staticBilingualExamples} from "../vocabulary/examples.js";

export const names={meaning:"英译中",reverse:"中译英",listen:"听音辨义",spell:"听写",usage:"例句填空"};
export const keyFor=(owner,type,book="")=>"garden:"+JSON.stringify([owner,type,book]);
export function read(key,base){
  try{return JSON.parse(localStorage.getItem(key))??base;}catch{return base;}
}
export function write(key,data){
  try{
    if(data==null)localStorage.removeItem(key);
    else localStorage.setItem(key,JSON.stringify(data));
    return true;
  }catch{return false;}
}
export function calendar(history,owner,stored){
  if(history?.owner!==owner)throw Error("账号已切换");
  const days=new Map(),done=new Set();
  function add(id,at,kind){
    if(!id||!(at>0)||at>Date.now())return;
    const date=chinaDateKey(at);
    if(!days.has(date))days.set(date,{ids:new Set(),attempts:0,errors:0});
    const row=days.get(date);
    row.ids.add(id);
    if(kind!==undefined){row.attempts++;if(!kind)row.errors++;}
  }
  for(const e of history.events){
    if(done.has(e.id))continue;
    done.add(e.id);
    add(e.wordId,e.occurredAt,e.type==="spelling_attempt"?e.correct:undefined);
  }
  for(const [id,at] of Object.entries(stored.viewed))add(id,at);
  return days;
}
export function recentErrors(history,owner,days,now){
  const from=shiftDateKey(chinaDateKey(now),1-days);
  const errors=new Map(),seen=new Set();
  if(history?.owner!==owner)return errors;
  for(const e of history.events){
    if(e.type!=="spelling_attempt"||e.correct||seen.has(e.id)||e.occurredAt>now||chinaDateKey(e.occurredAt)<from)continue;
    seen.add(e.id);errors.set(e.wordId,(errors.get(e.wordId)||0)+1);
  }
  return errors;
}
export function cloze(w){
  const escape=w.term.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  const re=new RegExp("(?<![a-z])"+escape+"(?![a-z])","ig");
  for(const row of staticBilingualExamples(w)){
    const masked=row.en.replace(re,"_____");
    if(masked!==row.en)return masked;
  }
  return "";
}
export function makeRound(words,mode,count,skills){
  const seen=new Set(),items=[];
  for(const word of words){
    const key=word.term.trim().toLowerCase();
    if(!key||!word.meaning||seen.has(key))continue;
    seen.add(key);
    const kinds=mode==="mixed"?shuffle(Object.keys(names)).sort((a,b)=>{
      const score=k=>{const x=skills[word.id]?.[k];return x?(x.ok+1)/(x.n+2):0.45;};
      return score(a)-score(b);
    }):[mode];
    const kind=kinds.find(k=>k!=="usage"||cloze(word));
    if(!kind)continue;
    items.push({id:word.id,term:word.term,kind});
    if(items.length>=count)break;
  }
  return {items,index:0,answers:[],started:Date.now()};
}
export function validRound(run,byId){
  return Array.isArray(run?.items)&&run.items.length>0&&run.items.length<=100&&Number.isInteger(run.index)
    &&run.index>=0&&run.index<=run.items.length&&Array.isArray(run.answers)&&run.answers.length===run.index
    &&run.answers.every(x=>typeof x==="boolean")&&run.items.every(item=>item&&byId.get(item.id)?.term===item.term&&Object.hasOwn(names,item.kind));
}
export function scoreRound(state,expected,correct){
  const {run,skills}=state;
  if(!run||run.index!==expected||expected>=run.items.length)return state;
  const {id,kind}=run.items[expected],old=skills[id]?.[kind]||{n:0,ok:0};
  return {skills:{...skills,[id]:{...skills[id],[kind]:{n:old.n+1,ok:old.ok+Number(correct)}}},
    run:{...run,index:expected+1,answers:[...run.answers,correct]}};
}
export function groupWords(words,config,stored,errors){
  const seen=new Set();
  return words.filter(w=>{
    if(config.tag&&!config.tags[w.id]?.includes(config.tag))return false;
    if(config.pos&&!String(w.pos||"").toLowerCase().split(/[^a-z]+/).some(p=>p===config.pos||config.pos==="v"&&["vi","vt"].includes(p)))return false;
    if(config.fresh&&stored.cards[w.id]?.scheduled_days>=21)return false;
    if(config.min&&(errors.get(w.id)||0)<config.min)return false;
    const k=w.term.trim().toLowerCase();
    if(config.unique&&seen.has(k))return false;
    seen.add(k);
    return true;
  });
}

export function orderPractice(words,order,skills,records){
  if(order==="sequence")return words;
  const list=shuffle(words);
  if(order!=="weak")return list;
  const rank=w=>{
    const ratings=Object.values(skills[w.id]||{});
    const errors=ratings.reduce((n,v)=>n+v.n-v.ok,0)+(records[w.id]?.errors||0);
    const tries=ratings.reduce((n,v)=>n+v.n,0);
    return errors/(1+tries)+1/(4+tries);
  };
  return list.sort((a,b)=>rank(b)-rank(a));
}

export function undoPractice(state){
  const {run,skills}=state;
  if(!run?.index)return state;
  const index=run.index-1;
  const {id,kind}=run.items[index],prev=skills[id]?.[kind];
  if(!prev?.n)return state;
  const row={...skills[id]};
  if(prev.n===1)delete row[kind];
  else row[kind]={n:prev.n-1,ok:prev.ok-Number(run.answers[index])};
  const next={...skills,[id]:row};
  if(!Object.keys(row).length)delete next[id];
  return {skills:next,run:{...run,index,answers:run.answers.slice(0,index),details:run.details?.slice(0,index)}};
}
