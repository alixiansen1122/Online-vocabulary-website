import Dexie from "dexie";
import {extractDocxText,extractPdfText} from "../../importWordBook.js";
const db=new Dexie("reader-private-library-v1");
db.version(1).stores({books:"[owner+id],owner",content:"[owner+id]"});
export async function listBooks(owner){
  return (await db.books.where("owner").equals(owner).toArray()).sort((a,b)=>b.updated-a.updated);
}
export async function openBook(owner,id){
  const doc=await db.books.get([owner,id]);
  const content=await db.content.get([owner,id]);
  if(!content||!doc)throw Error("未能打开这篇文章");
  return {...doc,text:content.text};
}
export async function addBook(owner,title,body,original={}){
  if(typeof body!=="string"||typeof title!=="string"||!body.trim()||body.length>1500000)throw Error("请使用含可复制文字的文件，最多 150 万字符。");
  const text=body.trim(),id=crypto.randomUUID();
  const notes=Object.fromEntries(Object.entries(original.notes||{}).filter(([k,v])=>/^\d+$/.test(k)&&typeof v==="string"));
  const page=Number.isInteger(original.page)?Math.max(0,original.page):0;
  const doc={owner,id,title:title.trim().slice(0,90)||text.slice(0,25),updated:Date.now(),page,notes,count:text.length,trash:false};
  await db.transaction("rw",db.books,db.content,async()=>{
    await db.content.add({owner,id,text});await db.books.add(doc);
  });
  return {...doc,text};
}
export async function changeBook(owner,id,patch){
  if(!await db.books.update([owner,id],{...patch,updated:Date.now()}))throw Error("文章已移除");
}
export function removeBook(owner,id){
  return db.transaction("rw",db.books,db.content,async()=>{
    await db.books.delete([owner,id]);await db.content.delete([owner,id]);
  });
}
export function pages(text){
  const out=[];
  while(text.length>1500){
    const near=text.slice(900,1500).search(/[.!?。！？]\s|\n/);
    const cut=near>=0?902+near:1500;
    out.push(text.slice(0,cut));text=text.slice(cut);
  }
  if(text)out.push(text);
  return out;
}
async function epub(file){
  const {default:Zip}=await import("jszip");
  const zip=await Zip.loadAsync(file);
  let size=0;
  async function xml(path){
    const part=zip.file(path);
    if(!part||(size+=part._data?.uncompressedSize||0)>16000000)throw Error("EPUB 目录损坏或解压后文件过大");
    const text=await part.async("string");
    if(/<!ENTITY/i.test(text))throw Error("不支持此 EPUB 类型");
    return new DOMParser().parseFromString(text,"application/xml");
  }
  const path=(await xml("META-INF/container.xml")).querySelector("rootfile")?.getAttribute("full-path");
  const manifest=await xml(path);
  const files=new Map(Array.from(manifest.querySelectorAll("item"),it=>[it.id,it.getAttribute("href")]));
  const parts=[];
  for(const ref of manifest.querySelectorAll("itemref")){
    const href=files.get(ref.getAttribute("idref"));
    if(!href||!href.match(/\.x?html?($|#)/i))continue;
    const doc=await xml(decodeURIComponent(new URL(href,"https://book.local/"+path).pathname.slice(1)));
    doc.querySelectorAll("script,style").forEach(el=>el.remove());
    parts.push(Array.from(doc.querySelectorAll("h1,h2,h3,p,li"),el=>el.textContent).join("\n"));
  }
  return parts.join("\n\n");
}
export async function extract(file){
  if(file.size>12000000)throw Error("文件超过 12 MB，请分章导入。");
  const type=file.name.split(".").pop().toLowerCase();
  if(type==="epub")return epub(file);
  if(type==="txt")return file.text();
  if(type==="pdf")return extractPdfText(file,true);
  if(type==="docx")return extractDocxText(file);
  throw Error("支持 TXT、PDF、DOCX、EPUB");
}
