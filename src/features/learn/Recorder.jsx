import {useEffect,useRef,useState} from "react";
import {speakWord,cancelSpeech} from "../../offlineTts.js";
import {staticBilingualExamples} from "../vocabulary/examples.js";

export default function Recorder({learning}){
  const {book,selectedWord,stored}=learning;
  const [index,move]=useState(()=>Math.max(0,book.words.findIndex(w=>w.id===selectedWord?.id)));
  const [sentence,setExample]=useState(false);
  const [busy,set]=useState("");
  const [src,save]=useState("");
  const [notice,say]=useState("");
  const [rate,speed]=useState(1);
  const recorder=useRef(null),player=useRef(null),epoch=useRef(0);
  const w=book.words[index];
  const example=w&&staticBilingualExamples(w)[0]?.en;
  const phrase=sentence&&example?example:w?.term;
  useEffect(()=>()=>{epoch.current++;cancelSpeech();recorder.current?.stream.getTracks().forEach(t=>t.stop());},[]);
  useEffect(()=>()=>{if(src)URL.revokeObjectURL(src);},[src]);
  function reset(){epoch.current++;save("");say("");cancelSpeech();}
  async function record(){
    reset();const id=epoch.current;
    let stream;
    set("等待授权");
    try{
      if(!window.MediaRecorder||!navigator.mediaDevices)throw Error();
      stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(epoch.current!==id){stream.getTracks().forEach(t=>t.stop());return;}
      const rec=new MediaRecorder(stream),parts=[];
      recorder.current=rec;
      rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
      rec.onstop=()=>{
        clearTimeout(timer);stream.getTracks().forEach(t=>t.stop());
        if(id===epoch.current){
          if(parts.length)save(URL.createObjectURL(new Blob(parts,{type:rec.mimeType})));
          else say("没有录到音频，请重试");
          set("");
        }
      };
      const timer=setTimeout(()=>{if(rec.state==="recording")rec.stop();},30000);
      rec.start();set("录音中");
    }catch{stream?.getTracks().forEach(t=>t.stop());set("");say("录音不可用，请检查浏览器支持和麦克风权限。");}
  }
  function play(compare){
    const id=++epoch.current;
    player.current?.pause();
    speakWord(phrase,stored.accent,{once:true,rate,sentence:sentence&&!!example,onDone:()=>{
      if(id===epoch.current&&compare&&player.current){player.current.currentTime=0;player.current.play().catch(()=>say("请点下方播放器手动回听。"));}
    }});
  }
  if(!w)return null;
  return <section><h2>跟读对比</h2><p className="garden-english" lang="en">{phrase}</p>
    <fieldset disabled={!!busy} className="studio-row">
      <button disabled={!index} onClick={()=>{reset();move(index-1);}}>上一个</button>
      <button disabled={index+1>=book.words.length} onClick={()=>{reset();move(index+1);}}>下一个</button>
      <button aria-pressed={sentence} disabled={!example&&!sentence} onClick={()=>{reset();setExample(!sentence);}}>{sentence?"切换单词":"切换例句"}</button>
      <select aria-label="跟读语速" value={rate} onChange={e=>speed(+e.target.value)}>{[0.7,0.85,1,1.2].map(n=><option key={n} value={n}>{n}×</option>)}</select>
      <button onClick={()=>play(false)}>播放原音</button><button onClick={record}>开始录音</button>
    </fieldset>
    {busy&&<button className="primary" disabled={busy!=="录音中"} onClick={()=>recorder.current?.stop()}>{busy==="录音中"?"停止录音":busy}</button>}
    {src&&<div className="studio-row"><audio ref={player} controls src={src}/><button onClick={()=>play(true)}>原音 → 我的录音</button><button onClick={reset}>删除录音</button></div>}
    {import.meta.env.VITE_READER_COACH==="true"&&<button disabled={!!busy} onClick={()=>learning.onChat(true,w.term,"扮演雅思口语考官，围绕 "+w.term+" 用英语一次问一个问题，等我回答后再用中文纠错。")}>口语模拟对话</button>}
    <small>录音最长 30 秒，仅供本页回听，不上传。换词或退出即清除。</small><p role="status">{notice}</p>
  </section>;
}
