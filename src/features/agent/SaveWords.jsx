import { useRef, useState } from "react";
import { applyNotebook, previewNotebook } from "../../agent/notebook.js";

export default function SaveWords({owner,book,books,words,edit,state,request}) {
  const [target,select] = useState("");
  const [title,write] = useState(request.match(/[「『《“](.{1,40}?)[」』》”]/)?.[1] || "");
  const [preview,show] = useState(null);
  const [message,say] = useState("");
  const used = useRef(null);
  function prepare() {
    say("");
    try { show(previewNotebook({owner,book,books,words,title,target,state})); }
    catch (e) {say(e.message);}
  }
  function confirm() {
    if (used.current === preview.operation) return;
    used.current = preview.operation;
    try {
      edit(current=>applyNotebook(current,preview,{owner,book,books}));
      say("已加入「"+preview.name+"」");
    } catch (e) { say(e.message); }
    show(null);
  }
  return <details open={/词本|词书.*收藏/.test(request)}>
    <summary>保存到生词本</summary>
    {preview ? <div className="coach-stack">
      <p>{target ? "加入" : "新建并加入"}「{preview.name}」· 新增 {preview.ids.length} 词</p>
      <p>{preview.terms.join(" · ")}</p>
      <div className="coach-row"><button onClick={confirm} className="coach-primary">确认保存</button>
        <button onClick={()=>show(null)}>取消保存</button></div>
    </div> : <div className="coach-row">
      <select aria-label="目标生词本" value={target} onChange={e=>{select(e.target.value);say("");}}>
        <option value="">新建生词本</option>
        {books.filter(b=>b.notebook || b.id==="favorites").map(b=><option key={b.id} value={b.id}>{b.title}</option>)}
      </select>
      {!target && <input maxLength={40} aria-label="教练生词本名称" placeholder="输入新名称" value={title} onChange={e=>write(e.target.value)}/>}
      <button onClick={prepare}>预览改动</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </details>;
}
