export function publicationBook(item, previous) {
  if(!/^[a-z0-9-]{1,64}$/.test(item.id)) throw Error("词书编号无效");
  const id="catalog-"+item.id;
  const terms=new Map();
  for(const row of item.body.split(/\r?\n/)) {
    if(!row.trim()) continue;
    const parts=row.split(/\t|，|,/);
    const term=parts.shift().trim(), meaning=parts.join("，").trim();
    const key=term.toLowerCase();
    if(!term||!meaning||term.length>120||meaning.length>1000||terms.has(key)) throw Error("词条缺少释义、过长或重复 · "+term.slice(0,40));
    terms.set(key,{id:id+"-"+key,term,meaning,rawMeaning:meaning});
  }
  if(!terms.size) throw Error("词书不能为空");
  // Keep removed entries and their original IDs so notes, progress and favorites stay reachable.
  const retained=[];
  for(const chapter of previous?.chapters || []) for(const w of chapter.words) {
    const entry=terms.get(w.term.toLowerCase());
    if(entry) entry.id=w.id; else retained.push(w);
  }
  const chapters=[{id:id+"-main",title:item.title,words:[...terms.values()]}];
  if(retained.length) chapters.push({id:id+"-saved",title:"旧版保留词",words:retained});
  return {id,title:item.title,edition:item.version,chapters};
}
export const warning = (used, quota) => used>=quota*.9 ? "接近上限" : used>=quota*.7 ? "留意用量" : "";
