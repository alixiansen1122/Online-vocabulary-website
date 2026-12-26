import {useCustomArt} from "../images/useGallery.js";
import {useMemoryImage} from "../vocabulary/useMemoryImage.js";
import {useEffect,useState} from "react";
import {loadCorpusExamples,staticBilingualExamples} from "../vocabulary/examples.js";
import MemoryImageCard from "../../MemoryImageCard.jsx";

export function Correction({word,gallery}){
  const art=useCustomArt(gallery,word);
  const image=useMemoryImage(word,false,[true,()=>{}],art);
  const local=staticBilingualExamples(word)[0];
  const [corpus,show]=useState(null);
  const needsExample=!local;
  useEffect(()=>{
    if(!needsExample||!String(word.id).startsWith("bbdc-"))return;
    const controller=new AbortController();
    loadCorpusExamples(word.term,controller.signal).then(rows=>{
      const row=rows.find(item=>typeof item?.en==="string"&&typeof item.zh==="string"&&item.en&&item.zh);
      if(row&&!controller.signal.aborted)show({term:word.term,row});
    }).catch(()=>{});
    return ()=>controller.abort();
  },[word.id,word.term,needsExample]);
  const example=local||(corpus?.term===word.term?corpus.row:null);
  return <div className="ux-correction">
    {example&&<p>{example.en}<br/><small>{example.zh}</small></p>}
    <MemoryImageCard {...{word,image}}/>
  </div>;
}
