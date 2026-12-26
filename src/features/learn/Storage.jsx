import {useState} from "react";

function download(data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download="reader-library-"+Date.now()+".json";a.click();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export default function Storage({learning,area}){
  const {owner,user}=learning;
  const [result,say]=useState("");
  const [busy,lock]=useState(false);
  async function run(action){
    lock(true);
    try{say(await action());}catch(e){say("操作失败 · "+e.message);}finally{lock(false);}
  }
  if(area==="admin")return <section><h3>学习服务用量</h3>
    <button disabled={busy} onClick={()=>run(async()=>{
      const v=await user.learningRpc({op:"overview"});
      return "有云端副本 "+v.people+" 人 · 内容 "+(v.bytes/1048576).toFixed(2)+" MB · 搭子 "+v.pairs+" 组";
    })}>查询汇总</button><p role="status">{result}</p></section>;
  return <section><h3>图书馆备份与空间检查</h3>
    <small>单独备份本机书架正文、页码和笔记，不含回收站。文件为明文，请妥善保管。导入会新建副本，原有内容保留。</small>
    <fieldset disabled={busy} className="studio-row">
      <button onClick={()=>run(async()=>{
        const {quota,usage}=await navigator.storage.estimate();
        return "本站已用约 "+(usage/1048576).toFixed(1)+" MB，浏览器估计额度 "+Math.floor(quota/1048576)+" MB";
      })}>检查本机空间</button>
      <button onClick={()=>run(async()=>{
        const {listBooks,openBook}=await import("./books.js");
        const books=[];
        for(const d of await listBooks(owner)){
          if(d.trash)continue;
          const {title,text,notes,page}=await openBook(owner,d.id);
          books.push({title,text,notes,page});
        }
        if(!books.length)return "书架为空";
        download({format:"reader-library-1",books});return "已导出 "+books.length+" 篇";
      })}>导出图书馆</button>
      <label>导入图书馆 <input type="file" accept=".json" onChange={e=>{
        const file=e.target.files[0];e.target.value="";
        if(file)run(async()=>{
          const data=JSON.parse(await file.text());
          if(data?.format!=="reader-library-1"||!Array.isArray(data.books)||!data.books.every(b=>typeof b.text==="string"&&b.text.trim()&&b.text.length<=1500000&&typeof b.title==="string"))throw Error("备份格式有误");
          if(!confirm("添加 "+data.books.length+" 篇文章到当前账号的本机书架？"))return "已取消";
          const {addBook}=await import("./books.js");
          let n=0;
          try{for(const d of data.books){await addBook(owner,d.title,d.text,d);n++;}}catch{throw Error("已添加 "+n+" 篇，请检查可用空间。");}
          return "已导入 "+n+" 篇";
        });
      }}/></label>
    </fieldset><p role="status">{busy?"处理中…":result}</p></section>;
}
