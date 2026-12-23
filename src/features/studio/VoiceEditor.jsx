import { useEffect, useState } from "react";
import { voiceKey } from "../../services/leda.js";
import { publishVoice, studio } from "../../services/voiceCorrections.js";

export function VoiceEditor({user,selectedWord,run}) {
  const [term, type] = useState(selectedWord?.term || "");
  const [accent, choose] = useState("us");
  const [items, list] = useState(null);
  const [audio, setAudio] = useState(null);
  const [ready, setReady] = useState(false);
  const [error, say] = useState("");
  const key = voiceKey(term,accent);
  const previous = items?.find(item=>item.title===key);
  useEffect(()=>{
    let active = true;
    studio(user,{action:"voices"}).then(data=>{if(active)list(data.items);})
      .catch(()=>{if(active)say("无法读取校正录音，请稍后重试");});
    return ()=>{active=false;};
  },[user]);
  function reset() {setAudio(null);setReady(false);say("");}
  async function select(file) {
    reset();
    if (!file) return;
    if (!/\.mp3$/i.test(file.name) || file.size>192000 || !file.size) return say("请选择小于 192 KB 的 MP3");
    const data = new Uint8Array(await file.arrayBuffer());
    if (!(data[0]===0xff && (data[1]&0xe0)===0xe0) && String.fromCharCode(...data.slice(0,3))!=="ID3") return say("请选择有效的 MP3");
    let raw="";
    for (const byte of data) raw+=String.fromCharCode(byte);
    setAudio(btoa(raw));
  }
  function update(body) {
    if (!confirm((body?"发布":"撤回")+"「"+term.trim()+"」的"+(accent==="uk"?"英音":"美音")+"校正录音？此操作影响本站使用该录音的登录用户。")) return;
    run(async()=>{
      await publishVoice(user,key,body,previous);
      reset();
      list((await studio(user,{action:"voices"})).items);
      return body ? "校正录音已发布" : "已恢复内置录音";
    });
  }
  return <section>
    <h2>单词录音校正</h2>
    <p>替换本站登录用户的 Leda 录音。浏览器朗读与离线词表保持原样。</p>
    <div className="studio-row">
      <input aria-label="校正单词" maxLength={77} value={term} onChange={e=>{reset();type(e.target.value);}} />
      <select aria-label="校正口音" value={accent} onChange={e=>{reset();choose(e.target.value);}}>
        <option value="us">美音</option><option value="uk">英音</option>
      </select>
      <input aria-label="选择校正录音" type="file" accept="audio/mpeg,.mp3" onChange={e=>{select(e.target.files?.[0]);e.target.value="";}} />
    </div>
    {audio && <audio controls preload="metadata" style={{maxWidth:"100%"}} src={"data:audio/mpeg;base64,"+audio}
      onLoadedMetadata={e=>{const ok = e.currentTarget.duration>0 && e.currentTarget.duration<=12;
        setReady(ok); if (!ok) say("录音应在 12 秒以内");}} onError={()=>{setReady(false);say("无法播放这段录音");}} />}
    {error && <p role="alert">{error}</p>}
    <div className="studio-row">
      <button disabled={!items || !term.trim() || !ready} onClick={()=>update(audio)}>发布校正录音</button>
      {previous?.live && <button onClick={()=>update(null)}>恢复内置录音</button>}
    </div>
  </section>;
}
