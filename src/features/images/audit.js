export const slotKey=(term,slot)=>slot===1 ? term : "@"+slot+":"+term;
export function candidates(gallery,term) {
  for (const map of [gallery.personal,gallery.common]) {
    const matches=[1,2,3].map(n=>map.get(slotKey(term,n))).filter(Boolean);
    if(matches.length) return matches;
  }
  return [];
}
export function checkText(text, word) {
  const en=text.toLowerCase().match(/[a-z]+/g)?.join(" ") || "";
  const wanted=word.term.toLowerCase().match(/[a-z]+/g)?.join(" ");
  const zh=text.replace(/[^\u4e00-\u9fff]/g,"");
  const meanings=word.meaning?.match(/[\u4e00-\u9fff]{2,}/g) || [];
  const exact=!!wanted && (" "+en+" ").includes(" "+wanted+" ");
  return (exact?"英文匹配":"未读到完整英文")+" · "+(meanings.some(m=>zh.includes(m))?"释义匹配":"释义待核对");
}
export function missingText(entries,prompt) {
  const csv=value=>'"'+String(value||"").replace(/^[\s]*[=+\-@]/,"'$&").replaceAll('"','""')+'"';
  const missing=entries.filter(x=>!x.row&&!x.base);
  return prompt ? missing.map(({word:w})=>"绘制一张横版自然手记风格的英语联想记忆图。准确标注英文“"+w.term+"”及中文释义“"+(w.meaning||"")+"”，用一个清晰场景呈现词义，画面简洁，文字可读。").join("\n\n") :
    "\uFEFF英文,释义\r\n"+missing.map(({word:w})=>csv(w.term)+","+csv(w.meaning)).join("\r\n");
}