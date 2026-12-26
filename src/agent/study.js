export function diagnose(term,typed){
  const clean=s=>(s||"").toLowerCase().replace(/[^a-z]/g,"");
  const a=clean(term),b=clean(typed);
  if(!a||!b||a===b)return "";
  let i=0;
  while(a[i]===b[i])i++;
  const letter=a[i];
  if(a.slice(i+1)===b.slice(i)&&a.length>b.length)return "漏写 "+letter+" · 第 "+(i+1)+" 位";
  if(b.slice(i+1)===a.slice(i)&&a.length<b.length)return "多写 "+b[i]+" · 第 "+(i+1)+" 位";
  if(a[i]===b[i+1]&&b[i]===a[i+1]&&a.slice(i+2)===b.slice(i+2))return "顺序颠倒 · 应写 "+a.slice(i,i+2);
  if(a.length===b.length&&a.slice(i+1)===b.slice(i+1))return "字母替换 · "+b[i]+" 应为 "+letter;
  return "多处差异 · 从第 "+(i+1)+" 位对照";
}

export function dailyWords(due,errors,seen,fresh,count){
  const words=new Map();
  for(const list of [due,errors,seen,fresh]){
    for(const word of list){
      if(!words.has(word.id))words.set(word.id,word);
      if(words.size>=count)return [...words.values()];
    }
  }
  return [...words.values()];
}
export function uniqueTerms(words,limit){
  const result=new Set();
  for(const {term} of words){
    if(term&&term.length<=60&&/[a-z]/i.test(term))result.add(term.trim().toLowerCase());
    if(result.size===limit)break;
  }
  return [...result];
}

export function distinctSynonyms(word,items=[]){
  const terms=new Set([word.toLowerCase()]);
  const meanings=new Set();
  const selected=[];
  for(const item of items){
    const key=item.term.toLowerCase();
    const meaning=item.meaning?.trim();
    if(!meaning||terms.has(key)||meanings.has(meaning)||/另一种拼写|变体拼写|拼写变体|不同拼写|英式拼法|美式拼法/.test(item.usage))continue;
    terms.add(key);meanings.add(meaning);selected.push(item);
    if(selected.length===3)break;
  }
  return selected;
}
