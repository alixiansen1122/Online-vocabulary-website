import {useCustomArt} from "../images/useGallery.js";
import {useMemoryImage} from "../vocabulary/useMemoryImage.js";
import {staticBilingualExamples} from "../vocabulary/examples.js";
import MemoryImageCard from "../../MemoryImageCard.jsx";

export function Correction({word,gallery}){
  const art=useCustomArt(gallery,word);
  const image=useMemoryImage(word,false,[true,()=>{}],art);
  const example=staticBilingualExamples(word)[0];
  return <div className="ux-correction">
    {example&&<p>{example.en}<br/><small>{example.zh}</small></p>}
    <MemoryImageCard {...{word,image}}/>
  </div>;
}
