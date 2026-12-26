import { check, shape, line } from "./protocol.js";

export const lessons=["单词精讲","近义辨析","联想记忆","例句解析","自由提问"];
export const types=["选择题","判断题","填空题","段落匹配"];
export const levels=["基础","雅思 5.5","雅思 6.5","雅思 7.5"];
const safe=(text,n)=>{line(text,n);check(!/[<>]/.test(text));};
export function workshop(input){
  if(input.mode==="tutor"){
    shape(input,["mode","term","task","question","context","previous"]);
    line(input.term,60);check(lessons.includes(input.task));
    for(const [k,n] of [["question",500],["context",1600],["previous",1200]])check(typeof input[k]==="string"&&input[k].length<=n);
    if(input.task==="自由提问"||input.task==="例句解析")line(input.question,500);
    return "Tutor an IELTS learner in Simplified Chinese. Answer task and question about term. Ground meanings in context; if uncertain say so. Keep it concise. 单词精讲: explain roots if known, collocations, common errors and IELTS use. 近义辨析: contrast two alternatives, include a mini contrast quiz with answer. 联想记忆: mnemonic, sound association, short story; label mnemonics as imaginary. 例句解析: clauses, grammar, collocations and translation. Return JSON only {title:string,body:string,example:string,translation:string}. body under 500 Chinese characters, example an English sentence and translation in Chinese.";
  }
  if(input.mode==="brief"){
    shape(input,["mode","today","week","mistakes","due","minutes"]);
    for(const k of ["today","week","mistakes","due","minutes"])check(Number.isSafeInteger(input[k])&&input[k]>=0&&input[k]<=10000000);
    return "In under 120 Chinese characters give a practical daily English routine based only on today's word views, weekly spelling attempts (week), weekly errors (mistakes), due cards and time budget. No invented statistics. JSON only {advice:string}.";
  }
  if(input.mode==="essay"){
    shape(input,["mode","essay","terms","level"]);
    line(input.essay,4500);check(levels.includes(input.level));
    terms(input.terms,0);
    return "Give constructive English writing feedback in Simplified Chinese at level. Check target terms, organization and grammar. No official score. Return JSON only {feedback:string, corrections:[{before:string,after:string,why:string}],revision:string}. At most 4 corrections. before must be an exact excerpt. If no errors use []. Give a polished English revision under 550 words.";
  }
  if(input.mode==="article"){
    shape(input,["mode","terms","topic","level","length","type"]);
    terms(input.terms,1);line(input.topic,60);
    check(types.includes(input.type)&&levels.includes(input.level)&&[100,300,500,800].includes(input.length));
    return "Write an English IELTS passage about topic near length words, difficulty level. Include ALL terms unchanged. Provide an accurate Simplified Chinese translation. Create 2 comprehension questions of type, each with 3 unique options, zero-based answer and a Chinese evidence-based explanation. 判断题 options True, False, Not Given. 填空题 uses a blank and choices; 段落匹配 label paragraphs and use paragraph labels as choices. JSON only {passage:string,translation:string,questions:[{question:string,choices:[string,string,string],answer:number,explanation:string}]}";
  }
  return null;
}
function terms(items,min){
  check(Array.isArray(items)&&items.length>=min&&items.length<=20);
  items.forEach(x=>line(x,60));
}
export function checkedWorkshop(input,data){
  if(input.mode==="tutor"){
    shape(data,["title","body","example","translation"]);
    safe(data.title,140);safe(data.body,2000);safe(data.example,600);safe(data.translation,600);
  }else if(input.mode==="brief"){
    shape(data,["advice"]);safe(data.advice,600);
  }else if(input.mode==="essay"){
    shape(data,["feedback","corrections","revision"]);
    safe(data.feedback,1600);safe(data.revision,6500);
    check(Array.isArray(data.corrections)&&data.corrections.length<=4);
    data.corrections.forEach(row=>{
      shape(row,["before","after","why"]);safe(row.before,600);safe(row.after,700);safe(row.why,500);
      check(input.essay.includes(row.before));
    });
  }else{
    check(input.mode==="article");
    shape(data,["passage","translation","questions"]);
    safe(data.passage,10000);safe(data.translation,6000);
    check(Array.isArray(data.questions)&&data.questions.length>=1&&data.questions.length<=4);
    data.questions.forEach(q=>{
      shape(q,["question","choices","answer","explanation"]);
      safe(q.question,600);safe(q.explanation,700);
      check(Array.isArray(q.choices)&&q.choices.length===3&&new Set(q.choices).size===3);
      q.choices.forEach(c=>safe(c,300));check([0,1,2].includes(q.answer));
    });
  }
  return data;
}
