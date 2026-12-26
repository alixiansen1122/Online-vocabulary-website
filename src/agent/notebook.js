import { changeMark, includesWord } from "../features/vocabulary/notebooks.js";

export function previewNotebook({owner,book,books,words,title,target="",state}) {
  const destination = books.find(b=>b.id===target && (b.notebook || b.id==="favorites"));
  if (target && !destination) throw Error("目标生词本已变化");
  const name = destination?.title || title.trim();
  if (!name || name.length>40) throw Error("生词本名称需要 1–40 个字");
  if (!target && books.some(b=>b.title.trim().toLowerCase()===name.toLowerCase())) throw Error("已存在同名词书，请选择已有生词本");
  const ids = [...new Set(words.map(w=>w.id))].filter(id=>!target || !includesWord(state,target,id));
  if (!ids.length) throw Error("所选单词已全部在该生词本中");
  return {owner,source:book.id,target,name,ids,id:target || "notebook-"+crypto.randomUUID(),
    operation:crypto.randomUUID(),terms:words.filter(w=>ids.includes(w.id)).map(w=>w.term)};
}

// One functional edit for all memberships and the optional new notebook.
export function applyNotebook(state,preview,{owner,book,books}) {
  const {id,source,target,ids,terms,name} = preview;
  const byId = new Map(book.words.map(w=>[w.id,w.term]));
  if (owner !== preview.owner || source !== book.id || ids.some((v,i)=>byId.get(v)!==terms[i])) {
    throw Error("账号或词书已变更，请重新预览");
  }
  if (!target && state.notebooks[id]===name && ids.every(key=>includesWord(state,id,key))) return state;
  if (target && !books.some(b=>b.id===target && b.title===name && (b.notebook || b.id==="favorites"))) {
    throw Error("目标生词本已变化");
  }
  if (!target && (Object.values(state.notebooks).includes(name) || books.some(b=>b.title===name))) {
    throw Error("已存在同名词书");
  }
  const base = target ? state : {...state,notebooks:{...state.notebooks,[id]:name}};
  return ids.reduce((current,key)=>includesWord(current,id,key) ? current : changeMark(current,id,key,true),base);
}
