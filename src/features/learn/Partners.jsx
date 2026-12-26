import {useEffect,useState} from "react";
import SaveWords from "../agent/SaveWords.jsx";

export default function Partners({learning,learned}){
  const {owner,user,lexicon,book,stored,setStored,wordById,wordBooks}=learning;
  const rpc=user?.learningRpc;
  const [pair,set]=useState(null);
  const [code,type]=useState("");
  const [target,goal]=useState(20);
  const [share,choose]=useState("");
  const [busy,lock]=useState(false);
  const [msg,say]=useState("");
  useEffect(()=>{
    let ok=true;
    rpc?.({op:"pair"}).then(p=>{if(ok)set(p);}).catch(e=>{if(ok)say(e.message);});
    return ()=>{ok=false;};
  },[rpc]);
  async function call(op){
    lock(true);say("");
    try{
      const p=await rpc({op,code:code.trim(),target,data:op==="share"?{words,count:learned}:undefined});
      set(p);type("");choose("");
      if(op==="share")say("已更新分享");
    }catch(e){say(e.message);}finally{lock(false);}
  }
  const source=wordBooks.find(b=>b.id===share);
  const words=[...new Set((source?.words||[]).map(w=>w.term).filter(w=>w.length<=70))].slice(0,100);
  const shared=pair?.partner?.words||[];
  const known=shared.map(w=>lexicon.get(w.trim().toLowerCase())).filter(Boolean);
  return <section><h2>学习搭子</h2>
    <p>两人约定每日浏览目标。只有手动分享时对方才能看到日期、词数和选中的词条，不分享账号、笔记或 AI 对话。</p>
    {!rpc?<p>登录腾讯账号后可以创建或加入邀请。</p>:<fieldset disabled={busy}>
      {pair&&!pair.joined&&!pair.code&&<>
        <div className="studio-row"><label>每日目标 <input type="number" min="1" max="500" value={target} onChange={e=>goal(+e.target.value)}/> 词</label>
          <button className="primary" disabled={!Number.isInteger(target)||target<1||target>500} onClick={()=>call("invite")}>创建邀请</button></div>
        <div className="studio-row"><input placeholder="粘贴搭子邀请码" value={code} onChange={e=>type(e.target.value)}/>
          <button disabled={!/^[a-f0-9-]{36}$/i.test(code.trim())} onClick={()=>call("join")}>加入搭子</button></div></>}
      {pair?.code&&<><p>把邀请码私发给一位朋友 · 有效至 {new Date(pair.expires).toLocaleString()}</p><code>{pair.code}</code>
        <button onClick={async()=>{try{await navigator.clipboard.writeText(pair.code);say("已复制");}catch{say("请手动复制邀请码");}}}>复制邀请码</button></>}
      {pair?.joined&&<>
        <h3>共同目标 · 每人每天 {pair.target} 词</h3>
        {["mine","partner"].map(k=><div key={k}><p>{k==="mine"?"我":"搭子"} · {pair[k]?pair[k].date+" · "+pair[k].count+" 词":"尚未分享"}</p>
          <progress value={pair[k]?.count||0} max={pair.target}/></div>)}
        <div className="studio-row"><select aria-label="选择共享词书" value={share} onChange={e=>choose(e.target.value)}><option value="">只分享今日词数</option>
          {wordBooks.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select>
          <button className="primary" onClick={()=>call("share")}>分享今日 {learned} 词{words.length?"及以下词条":""}</button></div>
        <small>每次分享替换上一份内容。最多 100 个词条，每个不超过 70 个字符。对方保存到自己的生词本后可继续保留。</small>
        <p>{words.join(" · ")}</p>
        {!!shared.length&&<><h3>搭子词书 · 本机匹配 {known.length} / {shared.length}</h3><p>{shared.join(" · ")}</p>
          {!!known.length&&<SaveWords key={JSON.stringify(shared)} owner={owner} book={{...book,words:[...wordById.values()]}} books={wordBooks} words={known} edit={setStored} state={stored} request="加入生词本"/>}</>}
      </>}
      <div className="studio-row"><button onClick={()=>call("pair")}>刷新搭子状态</button>
        {(pair?.code||pair?.joined)&&<button onClick={()=>{if(confirm("解除邀请或结对并清除双方共享内容？"))call("leave");}}>取消邀请或解除结对</button>}</div>
    </fieldset>}
    <p role="status">{msg}</p>
  </section>;
}
