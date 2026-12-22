import JSZip from "jszip";
import { validateBackup } from "../../services/backup.js";

export function download(blob,name) {
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

async function limited(entry,max) {
  if(!entry || entry._data.uncompressedSize>max) throw Error("备份内容缺失或超出上限");
  return new Promise((resolve,reject)=>{
    const chunks=[];let size=0;
    const stream=entry.internalStream("uint8array");
    stream.on("data",part=>{
      if((size+=part.length)>max) {stream.pause();reject(Error("解压数据超出上限"));return;}
      chunks.push(part);
    }).on("error",reject).on("end",()=>resolve(new Blob(chunks))).resume();
  });
}
export async function readBundle(file) {
  if(file.size>128e6) throw Error("备份过大，请分开导入");
  const zip=await JSZip.loadAsync(file);
  const learning=await limited(zip.file("learning.json"),96e6);
  validateBackup(JSON.parse(await learning.text()));
  const rows=JSON.parse(await (await limited(zip.file("images.json"),150000)).text());
  if(!Array.isArray(rows)||rows.length>120) throw Error("图册目录无效");
  const images=[], seen=new Set();
  for(const [i,row] of rows.entries()) {
    const {term,signature}=row;
    if(typeof term!=="string"||!term.trim()||term.length>180||seen.has(term)||!/^[01]{64}$/.test(signature)) throw Error("图册条目无效");
    const bytes=new Uint8Array(await (await limited(zip.file("images/"+i+".webp"),135000)).arrayBuffer());
    if(String.fromCharCode(...bytes.slice(0,4))!=="RIFF"||String.fromCharCode(...bytes.slice(8,12))!=="WEBP") throw Error("图片损坏");
    let raw="";
    for(let offset=0;offset<bytes.length;offset+=8192)raw+=String.fromCharCode(...bytes.slice(offset,offset+8192));
    images.push({term,signature,data:btoa(raw)});seen.add(term);
  }
  return {file:learning,images};
}