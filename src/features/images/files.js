import { readRecording } from "../../services/leda.js";
import JSZip from "jszip";
import { matchName } from "./catalog.js";

export async function unpack(files,terms) {
  const pending=[];
  let bytes=0;
  function add(name,size,read) {
    if(!/\.(webp|png|jpe?g)$/i.test(name)) return;
    if(!Number.isSafeInteger(size)||size>12e6||(bytes+=size)>100e6||pending.length>=50) throw Error("每批最多 50 张，每张 12 MB，解压后合计 100 MB");
    pending.push({name,term:matchName(name,terms),read});
  }
  for(const file of files){
    if(file.size>100e6) throw Error("文件超过 100 MB");
    if(/\.zip$/i.test(file.name)){
      const zip=await JSZip.loadAsync(file);
      for(const entry of Object.values(zip.files)){
        if(!entry.dir) add(entry.name,entry._data.uncompressedSize,()=>new Promise((resolve,reject)=>{
          const chunks=[];let total=0;
          const stream=entry.internalStream("uint8array");
          stream.on("data",chunk=>{
            total+=chunk.length;
            if(total>entry._data.uncompressedSize){stream.pause();reject(Error("压缩包大小异常"));return}
            chunks.push(chunk);
          }).on("error",reject).on("end",()=>resolve(new Blob(chunks))).resume();
        }));
      }
    }else add(file.name,file.size,()=>file);
  }
  if(!pending.length) throw Error("请选取 JPG、PNG、WebP 或包含这些图片的 ZIP");
  return pending;
}

export async function prepare(file) {
  const image=await createImageBitmap(file);
  try {
    if(image.width*image.height>25000000) throw Error("图片像素过大");
    const canvas=document.createElement("canvas");
    const ctx=canvas.getContext("2d");
    canvas.width=9; canvas.height=8;
    ctx.imageSmoothingQuality="high";
    ctx.drawImage(image,0,0,9,8);
    const pixels=ctx.getImageData(0,0,9,8).data;
    const grey=i=>pixels[i]*.3+pixels[i+1]*.59+pixels[i+2]*.11;
    let signature="";
    for(let i=0;i<pixels.length;i+=4) if(i%36!==32) signature+=Number(grey(i)>grey(i+4));
    for(const size of [1200,960,720,480]){
      const scale=Math.min(1,size/Math.max(image.width,image.height));
      canvas.width=Math.max(1,Math.round(image.width*scale));
      canvas.height=Math.max(1,Math.round(image.height*scale));
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const url=canvas.toDataURL("image/webp",.81);
      if(url.startsWith("data:image/webp;") && url.length<180000) return {signature,src:url,data:url.split(",")[1]};
    }
    throw Error("设备无法压缩此图片，请换用新版浏览器");
  } finally {image.close()}
}

export async function downloadChapter(title,entries,load,progress,accent=null,includeLeda=false) {
  const zip=new JSZip();
  const escape=text=>String(text??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const html=['<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title>',
    '<style>body{max-width:780px;margin:auto;padding:20px;background:#fffdf7;color:#1d3833;font:18px/1.6 system-ui}h2{font:36px Georgia;margin:10px 0}article{border-top:1px solid #bbb;padding:18px 0}img{width:min(100%,540px);display:block;border-radius:12px}summary,button{cursor:pointer;color:inherit;padding:10px}</style><h1>'+escape(title)+'</h1>'];
  let n=0;
  for(const {word,row,base} of entries){
    const name="art/"+(++n)+".webp";
    if(row) zip.file(name,(await load(row)).split(",")[1],{base64:true});
    else if(base){
      const response=await fetch(base.src);
      if(!response.ok||!response.headers.get("content-type")?.startsWith("image/")) throw Error("记忆图未下载完成，请重试");
      zip.file(name,await response.blob());
    }
    const recording = includeLeda && await readRecording(word.term,accent);
    const audioPath = recording ? "audio/"+n+".mp3" : "";
    if (recording) zip.file(audioPath,recording);
    const ipa = (accent === "uk" ? word.phoneticUk : word.phoneticUs) || word.phonetic;
    html.push('<article><h2>'+escape(word.term)+'</h2><button data-audio="'+audioPath+'">朗读</button> '+escape(ipa)+'<details><summary>查看释义</summary>'+escape(word.meaning)+(row||base?'<img loading="lazy" src="'+name+'">':'')+'</details></article>');
    progress(n);
  }
  html.push('<script>const player=new Audio();document.onclick=e=>{const b=e.target;if(b.tagName!=="BUTTON")return;player.pause();window.speechSynthesis?.cancel();if(b.dataset.audio){player.src=b.dataset.audio;player.play();return}if(!window.speechSynthesis)return;const u=new SpeechSynthesisUtterance(b.previousElementSibling.textContent);u.lang="'+(accent==="uk"?"en-GB":"en-US")+'";const voices=speechSynthesis.getVoices().filter(v=>v.localService&&/^en[-_]/i.test(v.lang));const voice=voices.find(v=>v.lang===u.lang)||voices[0];if(voice){u.voice=voice;u.lang=voice.lang}speechSynthesis.speak(u)}</script>');
  zip.file("index.html",html.join(""));
  const link=document.createElement("a");
  link.href=URL.createObjectURL(await zip.generateAsync({type:"blob"}));
  link.download="词书-"+title.replace(/[^\p{L}\p{N}]/gu,"-")+".zip";link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
