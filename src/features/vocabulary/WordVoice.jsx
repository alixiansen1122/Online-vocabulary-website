import { useEffect, useState } from "react";
import { ChevronDown, Volume2 } from "lucide-react";
import { speakWord } from "../../offlineTts.js";
import { sourceKey, voiceKey, wordSource } from "../../services/leda.js";
import { studio } from "../../services/voiceCorrections.js";
import { phoneticFor } from "../../core/vocabulary.js";

const names = { browser:"浏览器", leda:"Leda", corrected:"校正录音" };
const labels = { us:"美音", uk:"英音" };

export function WordVoice({ word, accent, readerTools, hidden }) {
  const { user, chooseVoice, learning:{stored} } = readerTools;
  const [heard, setHeard] = useState();
  const [open, toggle] = useState(false);
  const [feedback, edit] = useState(null);
  const [status, say] = useState("");
  const [busy, wait] = useState(false);
  const term = word.term;
  useEffect(() => {
    const started = ({ detail }) => {
      if (detail?.text === term) setHeard(detail);
    };
    window.addEventListener("reader-speech-start", started);
    return () => window.removeEventListener("reader-speech-start", started);
  }, [term]);
  const repeat = Math.max(2, stored.wordRepeat);
  const source = wordSource(stored, term, accent);
  const actual = heard?.accent === accent ? heard.source : source;
  const description = heard && [labels[heard.accent],names[heard.source],heard.language].filter(Boolean).join(" · ");
  async function submit() {
    wait(true);
    try {
      await studio(user,{action:"feedback",body:feedback});
      say("已提交发音纠错");
      edit(null);
    } catch (error) { say(error.message); }
    finally { wait(false); }
  }
  return <>
    <div className="voice-inline"><div className="field-pronunciation">
      <button type="button" onClick={() => { readerTools.onStudyWord?.(word.id); speakWord(term, accent); }} title="朗读单词">
        <Volume2 size={17} /><span>{labels[accent][0]}</span>{phoneticFor(word,accent)}
      </button>
      </div>
      <button type="button" className="voice-badge" aria-label="单词发音选项" aria-expanded={open} onClick={()=>toggle(!open)}>
        {names[actual]}{actual==="browser" && source==="leda" ? " · 备用" : ""}<ChevronDown />
      </button>
    </div>
    {open && <div className="voice-panel" onKeyDown={event=>{
      if(event.key==="Escape") {event.stopPropagation();toggle(false);}
    }}>
      <div className="voice-row">
        <button type="button" onClick={()=>speakWord(term,"us",{compare:true})}>英美对比</button>
        <button type="button" onClick={()=>speakWord(term,accent,{once:true,rate:0.7})}>慢速 0.7×</button>
        <button type="button" onClick={()=>speakWord(term,accent,{repeat})}>连读 {repeat} 次</button>
      </div>
      {Object.entries(labels).map(([id,label])=>{
        const key = voiceKey(term,id);
        return <div className="voice-row" key={id}>
          <button type="button" aria-label={"试听"+label} onClick={()=>speakWord(term,id,{once:true})}>
            <Volume2 size={16}/>{label}
          </button>
          <small>{phoneticFor(word,id)}</small>
          <select aria-label={"本词"+label+"来源"} value={stored.wordVoices?.[key] || ""} onChange={event=>{
            setHeard(null);
            chooseVoice(key,event.target.value);
          }}>
            <option value="">默认 · {names[stored[sourceKey(id)]]}</option>
            <option value="browser">浏览器</option>
            <option value="leda">Leda</option>
          </select>
        </div>;
      })}
      <div className="voice-row">
        <small role="status">{status || (heard ? "刚刚播放 · " + description : "音源选择仅影响当前单词")}</small>
        {!hidden && feedback===null && <button type="button" onClick={()=>{
          if (!user?.transport) return say("请登录账号后提交发音纠错");
          edit("发音纠错 · "+term+" · "+(description || labels[accent]+" · "+names[source])+"\n");
          say("");
        }}>发音纠错</button>}
      </div>
      {!hidden && feedback!==null && <>
        <textarea aria-label="发音问题" maxLength={1000} value={feedback} onChange={event=>edit(event.target.value)} />
        <div className="voice-row">
          <button type="button" disabled={busy || !feedback.trim()} onClick={submit}>提交纠错</button>
          <button type="button" disabled={busy} onClick={()=>edit(null)}>取消</button>
        </div>
      </>}
    </div>}
  </>;
}
