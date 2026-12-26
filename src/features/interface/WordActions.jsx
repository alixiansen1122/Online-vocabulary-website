import {useRef,useState,useEffect} from "react";
import {ChevronDown,Sparkles} from "lucide-react";

export default function WordActions({word,tools,tutor}){
  const [menu,show]=useState("");
  const root=useRef(null);
  useEffect(()=>{
    if(!menu)return;
    const close=e=>{if(e.key==="Escape"||!root.current?.contains(e.target))show("");};
    document.addEventListener("pointerdown",close);
    document.addEventListener("keydown",close);
    return ()=>{document.removeEventListener("pointerdown",close);document.removeEventListener("keydown",close);};
  },[menu]);
  const ai=import.meta.env.VITE_READER_COACH==="true";
  function chat(prompt){show("");tools.learning.onChat(false,word.id,prompt);}
  return <div className="ux-actions" ref={root}>
    {ai&&<button type="button" aria-expanded={menu==="ai"} className="tutor-trigger" data-reader-action="tutor" onClick={()=>show(menu==="ai"?"":"ai")}><Sparkles size={14}/>AI 助手<ChevronDown size={13}/></button>}
    {menu&&<div className="ux-pop">
        <button type="button" onClick={()=>{show("");tutor();}}>单词精讲</button>
        <button type="button" onClick={()=>chat()}>自由对话</button>
        <button type="button" onClick={()=>chat("用 "+word.term+" 写三个生活场景的双语例句。")}>场景例句</button>
        <button type="button" onClick={()=>chat("帮我区分 "+word.term+" 和它的易混词，最后给一道自测题。")}>易混词辨析</button>
        <button type="button" onClick={()=>{show("");tools.learning.onChat(true);}}>打开 AI 自习室</button>
        <button type="button" onClick={()=>{show("");tools.learning.onStudio("coach");}}>学习教练</button>
    </div>}
  </div>;
}
