import {chinaDateKey,shiftDateKey} from "../studyStats.js";
import {queryHistory} from "./queries.ts";
import {digits,examDays} from "./intent.ts";
import {comparison,shuffle} from "../features/studio/learning.js";
import {isDueForReview} from "../features/studio/schedule.js";
import {containsTerm} from "../examples.js";

const posNames={名词:"n",动词:"v",形容词:"adj",副词:"adv",介词:"prep"};
export const distinct=words=>[...new Map(words.map(w=>[w.id,w])).values()];
export function articleWords(text,words){
  const terms=new Set(text.toLowerCase().match(/[a-z]+(?:[-'][a-z]+)*/g)||[]);
  return words.filter(w=>terms.has(w.term.toLowerCase())||(/[\s'-]/.test(w.term)&&containsTerm(text,w.term)));
}
export function chatScope(learning,history,now=Date.now()){
  const {book,owner,stored}=learning;
  if(!history||history.owner!==owner)throw Error("未读取到此账号的学习记录");
  const today=chinaDateKey(now);
  const summary=days=>queryHistory({book,owner,history,records:stored.spellingRecords,now},days);
  function browsed(from,to=today){
    const time=new Map();
    function add(id,t){
      if(!t||t>now)return;
      const d=chinaDateKey(t);
      if(d>=from&&d<=to&&(!time.has(id)||time.get(id)<t))time.set(id,t);
    }
    for(const w of book.words)add(w.id,stored.viewed[w.id]);
    for(const e of history.events)if(e.type==="word_viewed"&&e.bookId===book.id)add(e.wordId,e.occurredAt);
    return book.words.filter(w=>time.has(w.id)).sort((a,b)=>time.get(b.id)-time.get(a.id));
  }
  function mistakes(days=7,min=1,yesterday=false){
    const scores=yesterday?queryHistory({book,owner,history,records:stored.spellingRecords,now:Date.parse(today+"T00:00:00+08:00")-1},1).rows:
      days?summary(days).rows:book.words.map(w=>({id:w.id,...stored.spellingRecords[w.id]}));
    const map=new Map(book.words.map(w=>[w.id,w]));
    return scores.filter(w=>w.errors>=min).sort((a,b)=>b.errors-a.errors||b.lastWrongAt-a.lastWrongAt).map(r=>map.get(r.id));
  }
  return {today,summary,browsed,mistakes,now};
}

export function interpret(raw,{book,stored,selectedWord},scope,selection=[],last=""){
  const text=raw.normalize("NFKC").trim().replace(/\s+/g,"");
  const deadline=examDays(text);
  const time=digits(text.match(/([\d一二两三四五六七八九十]+)分钟/)?.[1]||"0")||
    60*digits(text.match(/([\d一二两三四五六七八九十]+)小时/)?.[1]||"0");
  if(deadline){
    const fresh=book.words.filter(w=>!stored.viewed[w.id]).length;
    const minutes=time||30;
    const count=Math.ceil(fresh/deadline);
    return {kind:"goal",date:shiftDateKey(scope.today,deadline),minutes,count,
      label:"备考计划 · "+deadline+" 天",
      detail:"本书还剩 "+fresh+" 个未浏览词，每天新学 "+count+" 个。每天 "+minutes+" 分钟，建议先复习再学新词。"+
        (count>minutes*2?"按每词 30 秒估算，时间偏紧，建议缩小范围。":"")};
  }
  const save=/建.*词本|收藏|加入.*词本|放.*词本|整理.*词本/.test(text);
  const generate=/故事|小说|短文|阅读|造句|写篇|编一|对话|生成.*文章/.test(text)&&!save;
  const compare=/易混|混淆|形近|近义词练习/.test(text);
  const stats=/学习统计|学习情况|学了多少|背了多少|正确率/.test(text);
  const wrong=/错|拼错/.test(text);
  const dated=/昨天|昨日|今天|今日|最近|近一周|近\d+天/.test(text);
  const chapter=text.match(/第([\d一二两三四五六七八九十]+)章/);
  const pos=Object.keys(posNames).find(name=>text.includes(name));
  const explicit=/复习|抽取|随机抽|练习|默写|听写|测验|测一测|筛选|考考我|哪些词|背了哪些|只想练|背过的词|错词|到期词|已浏览/.test(text);
  if(!save&&!generate&&!compare&&!stats&&!explicit)return null;
  if(/删除|清空|别人的|其他账号/.test(text))return null;
  const window=digits(text.match(/(?:最近|近|过去)([\d一二两三四五六七八九十]+)天/)?.[1]||"0")||(/今天|今日/.test(text)?1:7);
  const yesterday=/昨天|昨日/.test(text);
  if(window>30)throw Error("近期统计支持 1–30 天，请缩小范围。");
  const yesterdayKey=shiftDateKey(scope.today,-1);
  const from=yesterday?yesterdayKey:shiftDateKey(scope.today,1-window);
  const to=yesterday?yesterdayKey:scope.today;
  if(stats&&!save&&!generate){
    const s=scope.summary(window);
    if(yesterday)return {kind:"stats",label:"昨日浏览",detail:"本书昨天浏览 "+scope.browsed(from,to).length+" 词。"};
    return {kind:"stats",label:"本书近 "+window+" 天 · 本机",detail:"浏览 "+scope.browsed(from).length+" 词，拼写 "+s.attempts+" 次，错 "+s.errors+" 次。"+(s.attempts?"正确率 "+Math.round((s.attempts-s.errors)*100/s.attempts)+"%。":"")};
  }
  const number=text.match(/([\d一二两三四五六七八九十]+)(?:个(?:单词|词)?|张|单词|词)/);
  const count=number?digits(number[1]):time?time*2:generate?10:save?100:20;
  if(!(count>0))throw Error("请指定有效的练习数量");
  let words=selection.length?selection:book.words;
  const labels=[selection.length?"所选资料":book.title];
  const filter=(list,label)=>{
    const ids=new Set(words.map(w=>w.id));
    words=list.filter(w=>ids.has(w.id));
    labels.push(label);
  };
  if(chapter){
    const c=book.chapters[digits(chapter[1])-1];
    if(!c)throw Error("当前词书没有该章节");
    filter(c.words,c.title);
  }else if(/本章|当前章节/.test(text)){
    const c=book.chapters.find(c=>c.words.some(w=>w.id===selectedWord?.id));
    if(!c)throw Error("请先选择章节");
    filter(c.words,c.title);
  }
  if(/刚才|上面|上一篇|上次回答/.test(text)&&save){
    if(!last)throw Error("请先在本次对话中生成文章");
    words=articleWords(last,words);
    labels.push("上条回答中词库已收录的词");
    if(/生词|陌生|不认识/.test(text)){words=words.filter(w=>!stored.viewed[w.id]);labels.push("以未浏览为准");}
  }else if(wrong){
    const m=text.match(/([\d一二两三四五六七八九十]+)次/);
    const min=(m?digits(m[1]):1)+(/超过/.test(text)?1:0);
    const days=!dated&&(m||/累计/.test(text))?0:window;
    filter(scope.mistakes(days,min,yesterday),(yesterday?"昨天":days?"近 "+days+" 天":"累计")+"错拼 ≥ "+min+" 次");
  }else if(/到期/.test(text)){
    words=words.filter(w=>isDueForReview(stored,w.id,scope.now));labels.push("到期");
  }else if(/已浏览|背过|学过|浏览过|看过|昨天|昨日|今日|今天背|今天学|背了哪些|最近背|最近学/.test(text)){
    filter(scope.browsed(dated?from:"",to),dated?from+(from!==to?" 至 "+to:""):"已浏览");
  }else if(compare&&!selection.length&&!chapter){
    const recent=scope.mistakes(window);
    filter(recent.length?recent:scope.browsed(from),"近期错词或浏览词的形近候选");
  }else if(generate&&!selection.length&&!chapter&&!/本书|本章|当前章节|这些词/.test(text))return null;
  if(pos){
    const match=new RegExp("(^|[^a-z])"+(pos==="动词"?"v[ti]?":posNames[pos])+"([^a-z]|$)","i");
    words=words.filter(w=>match.test(w.pos||"")||(w.pos||"").includes(pos));labels.push(pos);
  }
  if(compare){
    const pairs=words.slice(0,20).flatMap(w=>[w,...comparison(w,book.words)[0]].slice(0,3));
    words=distinct(pairs);labels.push("形近词对照");
  }
  if(/随机|打乱/.test(text)){words=shuffle(words);labels.push("随机");}
  const limit=Math.min(count,generate?40:100);
  const kind=generate?"compose":save?"save":/拼写|听写|默写/.test(text)&&!/不要拼写|不想拼写/.test(text)?"spell":"review";
  return {kind,words:words.slice(0,limit),label:labels.join(" · "),total:words.length,count,
    daily:/每日|每天/.test(text)&&["review","spell"].includes(kind),prompt:raw,compare};
}
