import { useState } from "react";
import { Plus, Star } from "lucide-react";
import { destination } from "../vocabulary/notebooks.js";

export function NotebookSettings({books,preferences,onPreference,onCreate,onOpen,mistakeCount,onReview}) {
  const [adding,show]=useState(false);
  const [name,write]=useState("");
  const [error,say]=useState("");
  const main=destination(books,"favorites");
  function create(event) {
    event.preventDefault();
    const title=name.trim();
    if(!title) return say("请输入生词本名称");
    if(books.some(b=>b.title.trim().toLowerCase()===title.toLowerCase()))return say("已有同名词书，请换一个名称");
    onCreate(title);
    write("");say("");show(false);
  }
  return <div className="notebook-settings mb-4 rounded-lg bg-white p-4 shadow-sm">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={()=>onOpen(main.id)} className="flex min-h-11 items-center gap-2 font-bold text-orange-600">
        <Star className="h-5 w-5"/> 生词本 · {main.total}
      </button>
      <button type="button" className="notebook-add" aria-label="新建生词本" title="新建生词本"
        aria-expanded={adding} onClick={()=>{show(!adding);say("");}}><Plus size={19}/></button>
      <button type="button" onClick={onReview} className="ml-auto min-h-11 rounded-md bg-slate-100 px-3 text-sm font-bold text-slate-700">只练错词 · {mistakeCount}</button>
    </div>
    {adding && <form onSubmit={create}>
      <input autoFocus aria-label="生词本名称" maxLength={40} placeholder="例如：阅读生词" value={name}
        onChange={e=>{write(e.target.value);say("");}} onKeyDown={e=>{if(e.key==="Escape")show(false);}}/>
      <button type="submit">创建</button><button type="button" onClick={()=>show(false)}>取消</button>
      {error && <small role="alert">{error}</small>}
    </form>}
    <div className="notebook-list">{books.filter(b=>b.notebook).map(b=>
      <button type="button" key={b.id} onClick={()=>onOpen(b.id)}>{b.title} · {b.total}</button>)}</div>
    {[["exampleBookId","例句生词默认加入"],["favoriteBookId","单词列表收藏默认加入"]].map(([key,label])=>
      <label key={key}>{label}
        <select value={destination(books,preferences[key]).id} onChange={e=>onPreference(key,e.target.value)}>
          {books.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
      </label>)}
    <small>切换默认词书只影响今后的收藏。选普通词书时，书中已有的词会标星，其他词放入「收藏补充」。</small>
  </div>;
}