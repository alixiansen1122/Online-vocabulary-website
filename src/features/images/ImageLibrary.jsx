import { slotKey, missingText } from "./audit.js";
import { download } from "../studio/bundle.js";
import { useContext, useEffect, useMemo, useState } from "react";
import { termKey } from "../../wordFamilies.js";
import { GalleryContext } from "./useGallery.js";
import { imageKey, original, similar } from "./catalog.js";
import { downloadChapter, prepare, unpack } from "./files.js";
import signatures from "../../data/art-index.json";

function Thumbnail({ row, base }) {
  const {load}=useContext(GalleryContext);
  const [value,setValue]=useState(null);
  useEffect(()=>{
    if(!row) return;
    let active=true;
    load(row).then(src=>{if(active)setValue({src,id:row.revision})}).catch(()=>{});
    return ()=>{active=false};
  },[row,load]);
  const src=row ? value?.id===row.revision && value.src : base?.src;
  return src ? <img loading="lazy" alt="" src={src}/> : <small>{row?"读取中":"缺图"}</small>;
}

export default function ImageLibrary({ book, accent }) {
  const [includeAudio, setIncludeAudio] = useState(false);
  const gallery=useContext(GalleryContext);
  const [chapter,select]=useState(0);
  const [query,setQuery]=useState("");
  const [filter,filterBy]=useState("全部");
  const [limit,show]=useState(10);
  const [publicMode,setPublic]=useState(false);
  const shared=gallery.publisher && publicMode;
  const [slot,choose]=useState(1);
  const key=term=>slotKey(term,slot);
  const layer=shared ? gallery.common : gallery.personal;
  const [busy,setBusy]=useState(false);
  const [message,report]=useState("");
  const [batch,stage]=useState([]);
  const section=book.chapters[chapter];
  const { common, current: lookup }=gallery;
  const entries=useMemo(()=>book.words.map(word=>{
    const term=imageKey(word.term);
    const row=shared ? common.get(slotKey(term,slot)) : lookup(slotKey(term,slot));
    return {term,word,row,base:slot===1 && original(word),signature:row?.signature||(slot===1 && (signatures[termKey(word.term)]||signatures[word.id]))};
  }),[book.words,shared,common,lookup,slot]);
  const selected=useMemo(()=>{
    const ids=new Set(section?.words.map(w=>w.id));
    return section?entries.filter(x=>ids.has(x.word.id)):entries;
  },[entries,section]);
  const terms=useMemo(()=>new Set(entries.map(x=>x.term)),[entries]);
  const [duplicates,setDuplicates]=useState(null);
  const matches=duplicates?.shared===shared?duplicates.matches:new Map();
  const missing=selected.filter(x=>!x.row&&!x.base).length;
  const visible=selected.filter(x=>x.term.includes(imageKey(query)) && (filter==="全部"||
    (filter==="缺图"&&!x.row&&!x.base)||(filter==="自定义"&&layer.has(key(x.term)))||(filter==="疑似重复"&&matches.has(x.term))));
  const used=batch.map(x=>x.term);
  const valid=batch.length>0 && new Set(used).size===used.length && used.every(t=>terms.has(t));
  async function run(fn){
    setBusy(true);report("");
    try{await fn()}catch(e){report(e.message || "操作失败，请重试")}finally{setBusy(false)}
  }
  function scan(){
    const found=new Map();
    const pool=entries.filter(x=>x.signature);
    for(const [i,a] of pool.entries()) for(let j=0;j<i;j++){
      const b=pool[j];
      if(a.term!==b.term && similar(a.signature,b.signature)){
        found.set(a.term,b.term);found.set(b.term,a.term);
      }
    }
    setDuplicates({shared,matches:found});select(-1);filterBy("疑似重复");setQuery("");show(10);
    report("全书 "+found.size+" 个词的配图相似，请人工核对。不会自动删除。");
  }
  async function preview(files,term){
    const list=await unpack(files,terms);
    const next=[];
    for(const item of list){
      report("正在处理 "+(next.length+1)+" / "+list.length);
      const image=await prepare(await item.read());
      const duplicate=next.find(x=>similar(image.signature,x.signature)) || entries.find(x=>similar(image.signature,x.signature));
      next.push({...image,name:item.name,term:term||item.term,duplicate:duplicate?.term||duplicate?.name});
    }
    report("请核对每张图片对应的单词。空白或重复词条不能提交。");
    stage(next);
  }
  async function update(action,term,item){
    const revision=layer.get(key(term))?.revision??null;
    const result=await gallery.call({action,shared,term:key(term),revision,data:item?.data,signature:item?.signature});
    if(!result?.saved) throw Error("未确认保存，请刷新");
  }
  async function submit(){
    if(!valid||!gallery.ready || (publicMode && !shared))return;
    if(!window.confirm((shared?"发布到所有登录账号的公共图库":"仅同步到我的账号")+"，共 "+batch.length+" 张，替换 "+used.filter(t=>layer.has(key(t))).length+" 张。确认继续？"))return;
    try {
      for(const [i,item] of batch.entries()){
        report("正在同步 "+(i+1)+" / "+batch.length);
        await update("save",item.term,item);
        stage(batch.slice(i+1));
      }
      report("图片已同步");
    }finally{await gallery.refresh()}
  }
  const available=gallery.ready && !busy;
  function action(name,term){
    if(window.confirm((shared?"所有账号的公共图":"个人配图")+" · "+term+"，"+(name==="undo"?"切换到上一版？":"移除当前覆盖及历史版本，恢复默认图？")))
      run(async()=>{await update(name,term);await gallery.refresh();report("图册已更新")});
  }
  return <div className="image-library">
    <p>{book.title} · {entries.filter(x=>x.row||x.base).length} / {entries.length} 词有图</p>
    {gallery.signedIn ? <p>{shared?"公共发布 · 不覆盖个人配图":"我的图册 · 个人图优先，最多 120 张，可保留上一版。"}</p>:<p>登录后可以上传个人配图并跨设备同步。</p>}
    {gallery.error && <p className="warning">{gallery.error}</p>}
    <fieldset disabled={busy}>
      <div className="image-actions">
        <select value={slot} aria-label="图片位置" disabled={!!batch.length} onChange={e=>{choose(Number(e.target.value));setDuplicates(null);}}>{[1,2,3].map(n=><option key={n} value={n}>配图 {n}</option>)}</select>
        <small>同一层有多张图时随机展示，个人图优先。</small>
        {gallery.publisher && <button type="button" disabled={!!batch.length} onClick={()=>setPublic(!shared)}>{shared?"返回我的图册":"管理公共图库"}</button>}
        {gallery.signedIn&&<button type="button" onClick={gallery.refresh}>刷新图册</button>}
        <button type="button" onClick={scan}>全书查重</button>
      </div>
      <p>按单词命名 JPG、PNG、WebP，可选 ZIP。每批最多 50 张，压缩后保存。</p>
      <input type="file" multiple aria-label="批量导入图片" disabled={!available||!!batch.length} accept=".png,.jpg,.jpeg,.webp,.zip" onChange={e=>{
        const files=Array.from(e.target.files);e.target.value="";
        if(files.length)run(()=>preview(files));
      }}/>
      <p role="status">{message}</p>
      <div className="image-actions">{[false,true].map(prompt=><button type="button" key={String(prompt)} disabled={!missing} onClick={()=>download(new Blob([missingText(selected,prompt)],{type:"text/plain;charset=utf-8"}),prompt?"Flow-缺图提示词.txt":"缺图.csv")}>{prompt?"Flow 提示词":"缺图 CSV"}</button>)}</div>
      {batch.length>0 && <>
        <button type="button" onClick={()=>run(async()=>{
          report("正在加载本地识别模型…");
          const {recognize}=await import("./recognize.js");
          await recognize(batch,entries,(i,result)=>{stage(prev=>prev.map((v,j)=>i===j?{...v,result}:v));report("核对 "+(i+1)+" / "+batch.length);});
          report("文字识别完成，请人工确认。识别结果仅供参考。");
        })}>OCR 核对英文与释义</button>
        <ul>{batch.map((item,i)=><li key={i} className="image-actions">
          <img alt="待上传" src={item.src}/><small>{item.name}</small>
          <input aria-label={"匹配单词 "+(i+1)} placeholder="输入本词书中的单词" value={item.term} onChange={e=>stage(batch.map((v,j)=>i===j?{...v,result:null,term:e.target.value.toLowerCase()}:v))}/>
          {(!terms.has(item.term)||used.indexOf(item.term)!==i)&&<small className="warning">未匹配或重复</small>}
          {item.result && <small>{item.result}</small>}
          {item.duplicate && <small className="warning">疑似相同 · {item.duplicate}</small>}
          <button type="button" onClick={()=>stage(batch.filter(v=>v!==item))}>移除</button>
        </li>)}</ul>
        <div className="image-actions"><button type="button" className="primary" disabled={!available||!valid} onClick={()=>run(submit)}>{shared?"确认公共发布":"保存我的图片"}</button>
          <button type="button" onClick={()=>{stage([]);report("")}}>取消导入</button></div>
      </>}
      <div className="image-actions">
        <select aria-label="图册章节" value={chapter} onChange={e=>{select(Number(e.target.value));show(10)}}>
          <option value={-1}>全书</option>
          {book.chapters.map((c,i)=><option key={c.id} value={i}>{c.title||"第 "+(i+1)+" 章"}</option>)}
        </select>
        <select aria-label="图片筛选" value={filter} onChange={e=>{filterBy(e.target.value);show(10)}}>
          {["全部","缺图","自定义","疑似重复"].map(k=><option key={k}>{k}</option>)}
        </select>
        <input type="search" placeholder="查找单词" value={query} onChange={e=>setQuery(e.target.value)} />
      </div>
      <p>当前范围有图 {selected.length-missing} · 缺图 {missing} · 匹配 {visible.length}</p>
      {section && <><div className="image-actions">
        <label><input type="checkbox" checked={includeAudio} onChange={e=>setIncludeAudio(e.target.checked)}/>附带{accent === "uk" ? "英音 Emma" : "美音 Heart"} 录音</label>
        <button type="button" disabled={!selected.length||selected.length>350} onClick={()=>run(async()=>{
          await downloadChapter(section.title||book.title,selected,gallery.load,n=>report("正在打包 "+n+" / "+selected.length),includeAudio ? accent : null);
          report("下载已开始，解压后打开 index.html");
        })}>下载本章离线包</button>
      </div><p>每章最多 350 词。含释义和当前配图。未附带录音或词库外的词使用系统语音。离线阅读不会写入学习进度。</p></>}
      <ul>{visible.slice(0,limit).map(({word,term,row,base})=><li key={word.id}>
        <Thumbnail row={row} base={base}/><strong>{word.term}</strong>
        <small>{row?(row.shared?"公共":"个人"):base?"原图":""}</small>
        {matches.has(term)&&<small>相似 · {matches.get(term)}</small>}
        {gallery.signedIn && <div className="image-actions">
          <label>{row||base?"替换":"添加"}<input className="sr-only" type="file" accept=".jpg,.jpeg,.png,.webp" disabled={!available||!!batch.length}
            onChange={e=>{const file=e.target.files[0];e.target.value="";if(file)run(()=>preview([file],term))}} /></label>
          {!!layer.get(key(term))?.undo&&<button type="button" disabled={!available} onClick={()=>action("undo",term)}>上一版</button>}
          {layer.has(key(term))&&<button type="button" disabled={!available} onClick={()=>action("reset",term)}>恢复默认</button>}
        </div>}
      </li>)}</ul>
      {visible.length>limit&&<div className="image-actions"><button type="button" onClick={()=>show(limit+20)}>显示更多</button></div>}
    </fieldset>
  </div>;
}
