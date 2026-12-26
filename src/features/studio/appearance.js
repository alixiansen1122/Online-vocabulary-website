import {useCallback,useEffect,useState} from "react";
import Dexie from "dexie";

export const palettes=[
  ["樱花来信","#FFF0F2","#923E60","#BC563E"],
  ["深海来信","#102D3A","#83DEDF","#FFBA78"],
  ["秋日书房","#F6E3C8","#874622","#A93B20"],
  ["午夜星河","#241F3E","#CEBEFF","#FFC181"],
  ["抹茶拿铁","#ECF4DA","#45652C","#8B521C"],
  ["水墨江南","#EDF0EE","#345750","#AD432A"],
  ["咖啡日记","#322725","#F8D6B2","#FFB682"]
];
const landscapes=import.meta.glob("./landscapes/*.webp",{eager:true,import:"default"});
export const scenery=palettes.map((_,i)=>landscapes["./landscapes/"+(i+1)+".webp"]);
export const fonts=["Georgia","Arial","Times New Roman","Verdana","Cambria","Consolas","宋体","微软雅黑"];
let db;
function assets(){
  if(!db){db=new Dexie("reader-display-files");db.version(1).stores({files:"id"});}
  return db.table("files");
}
export function useSupporter(user){
  const owner=user?.userId,transport=user?.transport;
  const [result,set]=useState(null);
  const receive=useCallback(info=>{
    if(typeof info?.member==="boolean")set({owner,pro:!!info.pro,lifetime:info.lifetime??info.member,until:info.until,legacy:!!info.legacy});
  },[owner]);
  useEffect(()=>{
    if(!transport)return;
    let live=true,sequence=0;
    async function check(){
      const n=++sequence;
      try{
        const r=await transport("/api/studio",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({owner,action:"support.info"})});
        const data=await r.json();
        if(live&&n===sequence&&r.ok&&typeof data.member==="boolean")receive(data);
      }catch{/* ignore */}
    }
    check();
    window.addEventListener("focus",check);
    const timer=setInterval(()=>{if(!document.hidden)check();},300000);
    return ()=>{live=false;clearInterval(timer);window.removeEventListener("focus",check);};
  },[owner,transport,receive]);
  const [expired,expire]=useState(null);
  useEffect(()=>{
    if(!result?.pro)return;
    const delay=Date.parse(result.until)-Date.now();
    if(delay>2147483000)return;
    const timer=setTimeout(()=>expire(result.until),Math.max(0,delay+50));
    return ()=>clearTimeout(timer);
  },[result]);
  const current=transport&&result?.owner===owner?result:null;
  const pro=!!current?.pro&&current.until!==expired;
  return {member:!!current?.lifetime||pro,pro,until:current?.until,lifetime:!!current?.lifetime,legacy:!!current?.legacy,receive};
}
export function useAppearance(owner,color,plain,member){
  const [files,set]=useState({});
  const [loadedOwner,setLoadedOwner]=useState(null);
  const ready=loadedOwner===owner;
  useEffect(()=>{
    let live=true;
    assets().get(owner).then(data=>{if(live)set(data||{});}).catch(()=>{/* ignore */}).finally(()=>{if(live)setLoadedOwner(owner);});
    return ()=>{live=false;};
  },[owner]);
  const active=member&&files.id===owner?files:{};
  const [loadedFontFile,setLoadedFontFile]=useState(null);
  const customFont=Boolean(active.file && loadedFontFile===active.file);
  useEffect(()=>{
    if(!active.file)return;
    let live=true;
    const face=new FontFace("ReaderPersonal",active.file);
    face.load().then(()=>{if(live){document.fonts.add(face);setLoadedFontFile(active.file);}}).catch(()=>{/* ignore */});
    return ()=>{live=false;document.fonts.delete(face);};
  },[active.file]);
  const index=member?palettes.findIndex(p=>p[1]===color):-1;
  const palette=palettes[index];
  const mode=active.modes?.[index] === "live" ? "live" : "still";
  const personal=!!active.image && (!palette || active.personal!==false);
  const font=customFont&&active.file?"ReaderPersonal":fonts.includes(active.font)?active.font:"";
  const style={
    ...(palette?{"--pine":palette[2],"--active":palette[2],"--amber":palette[3],"--sun":palette[3]}:{}),
    ...(font?{"--serif":'"'+font+'", Georgia, serif',"--term-font":'"'+font+'", Georgia, serif'}:{"--term-font":plain?"Arial, sans-serif":"var(--face,var(--serif))"}),
    ...(palette&&!personal?{"--vista":'url("'+scenery[index]+'")',"--vista-animation":mode==="live"?"vista-light":"none"}:{}),
    ...(personal?{"--personal-image":'url("'+active.image+'")',"--veil":(active.veil??88)+"%"}:{})
  };
  async function update(values){
    if(!member||!ready)throw Error("Unavailable");
    const next={...active,...values,id:owner};
    await assets().put(next);
    set(next);
  }
  return {active,ready,update,style,mode,personal,skin:palette?index+1:undefined};
}
