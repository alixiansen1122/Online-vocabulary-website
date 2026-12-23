import { VoiceEditor } from "./VoiceEditor.jsx";
import { useEffect, useState } from "react";
import { publicationBook, warning } from "./publications.js";

const kinds={notice:"公告",log:"更新日志",book:"词书"};
const blank=()=>({kind:"notice",id:crypto.randomUUID(),version:0,title:"",body:""});
export function Community({community,area,stored,setStored,selectedWord,user}) {
  const {connected,index,message,busy,call,run,refresh}=community;
  const [view,show]=useState();
  const [draft,edit]=useState(blank);
  const [text,write]=useState("");
  const [stats,report]=useState();
  const admin=area==="admin" && index?.admin;
  useEffect(()=>{
    if(admin) call({action:"stats"}).then(report).catch(()=>report(null));
  },[admin,call]);
  if(!connected) return <section>登录账号后可以访问公告、订阅公共词书和提交反馈。</section>;
  async function publish(live) {
    if(draft.kind==="book") publicationBook(draft);
    if(!draft.title.trim() || !draft.body.trim()) throw Error("请填写标题和内容");
    if(!confirm(live?"发布给本站所有登录用户？":"下架该内容？已添加到个人书架的词书仍保留。"))return;
    await call({...draft,action:"publish",live});
    edit(blank());show(null);await refresh();return live?"已发布":"已下架";
  }
  const list=index?.items.filter(x=>admin||x.live);
  return <fieldset disabled={busy}>
    <p role="status" aria-live="polite">{busy?"正在处理…":message}</p>
    {area==="feedback" ? <section><h2>反馈与纠错</h2><p>只发送你填写的文字，请勿包含密码、验证码或私人信息。</p>
      {selectedWord && <button onClick={()=>write("记忆图纠错 · "+selectedWord.term+" · "+text)}>附上当前词 {selectedWord.term}</button>}
      <textarea aria-label="反馈内容" maxLength={1000} value={text} onChange={e=>write(e.target.value)}/>
      <button className="primary" disabled={!text.trim()} onClick={()=>run(async()=>{await call({action:"feedback",body:text});write("");return "反馈已提交";})}>提交反馈</button>
    </section> : <>
      {admin && <><VoiceEditor {...{user,selectedWord,run}}/><Metrics {...{stats,call,run,report,user}}/>
      <section><h2>{draft.version?"编辑第 "+draft.version+" 版":"新增发布"}</h2>
        <div className="studio-row"><select aria-label="发布类型" disabled={!!draft.version} value={draft.kind} onChange={e=>edit({...draft,kind:e.target.value})}>
          {Object.entries(kinds).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select>
          <input placeholder="标题" maxLength={80} value={draft.title} onChange={e=>edit({...draft,title:e.target.value})}/></div>
        {draft.kind==="book" && <p>每行填写「英文,中文释义」，也支持粘贴两列制表符文本。更新保留旧词和进度。</p>}
        <textarea placeholder="正文" value={draft.body} onChange={e=>edit({...draft,body:e.target.value})}/>
        <div className="studio-row"><button className="primary" onClick={()=>run(()=>publish(true))}>确认发布</button>
          {!!draft.version && <><button onClick={()=>run(()=>publish(false))}>下架</button>
            <button onClick={()=>run(async()=>{const prior=await call({action:"read",id:draft.id,version:draft.version-1});edit({...prior,version:draft.version});return "已载入上一版，确认发布后生效";})} disabled={draft.version<2}>载入上一版</button></>}
          <button onClick={()=>edit(blank())}>新建</button></div>
      </section></>}
      <section><div className="studio-row"><h2>公告与词书</h2><button onClick={()=>run(refresh)}>刷新</button></div>
        {list?.length===0 && <p>暂无发布内容</p>}
        {list?.map(item=><div className="studio-row" key={item.id}><button onClick={()=>run(async()=>show(await call({action:"read",id:item.id,version:item.version})))}>{kinds[item.kind]} · {item.title}</button>
        <small>第 {item.version} 版 · {new Date(item.updated).toLocaleDateString()} {item.live?"":"已下架"}</small>
        {admin && <button onClick={()=>run(async()=>{edit(await call({action:"read",id:item.id,version:item.version}));return "已载入编辑区";})}>编辑</button>}</div>)}
        {view && (view.live || admin) && <article><h3>{view.title}</h3><p className="whitespace-pre-wrap">{view.body.slice(0,4000)}</p>
          {view.kind==="book" && view.live && <button className="primary" onClick={()=>run(async()=>{
            const fresh=await call({action:"read",id:view.id,version:view.version});
            const prior=stored.customBooks.find(b=>b.id==="catalog-"+view.id);
            if(prior?.edition>=fresh.version) return "书架已是当前版本";
            const book=publicationBook(fresh,prior);
            if(!confirm("添加或更新「"+book.title+"」？旧版移除的词会单独保留。"))return;
            setStored(s=>({...s,customBooks:[...s.customBooks.filter(b=>b.id!==book.id),book]}));
            return "已添加到书架，可在设置中切换";
          })}>加入或更新书架</button>}</article>}
      </section>
    </>}
  </fieldset>;
}

function Metrics({stats,run,call,report,user}) {
  const sync=async input=>{if(input)await call(input);report(await call({action:"stats"}));};
  if(!stats) return <section><button onClick={()=>run(()=>sync())}>重新读取运营数据</button></section>;
  return <section><h2>本站概况</h2>
    <p>{user.cloudflare?"注册账号":"有同步记录的账号"} {stats.users} · 今日{user.cloudflare?"学习":"同步"} {stats.active} · 公共配图 {stats.images}</p>
    <p>数据库约 {(stats.size/1e6).toFixed(2)} MB · {stats.backups!=null && "已备份账号 "+stats.backups}</p>
    <button onClick={()=>run(()=>sync())}>刷新数据</button>
    <details><summary>近期同步状态 · 最多 100 人</summary>
      {stats.accounts.map(a=><p key={a.code}>{a.code} · {a.version?"版本 "+a.version+" · "+a.updated:"未同步"} {a.backup && "备份 "+a.backup}</p>)}</details>
    <h3>额度提醒</h3>
    {stats.usage.map(row=>{
      const used=row.metric==="数据库 MB"?stats.size/1e6:row.used;
      return <p key={row.metric}>{row.metric} · {Number(used.toFixed(4))} {row.quota>0 ? <> / {row.quota} · <b>{warning(used,row.quota)}</b></> : " · 未设置上限"} · <small>{row.metric==="数据库 MB"?"本次查询":new Date(row.updated).toLocaleString()}</small></p>;
    })}
    <details><summary>录入控制台用量及上限</summary>
      <p>数据库使用站内统计，其余使用最近导入或录入值。达到 70% 和 90% 时提示。</p>
      <form className="studio-row" onSubmit={e=>{e.preventDefault();const data=new FormData(e.target);
        run(()=>sync({action:"usage",metric:data.get("metric"),used:Number(data.get("used")),quota:Number(data.get("quota"))}));}}>
        <select name="metric" aria-label="项目">{["数据库 MB","对象存储 MB","流量 GB","请求次数","资源点"].map(key=><option key={key}>{key}</option>)}</select>
        <input name="used" required type="number" min="0" step="any" placeholder="已用"/>
        <input name="quota" required type="number" min="0.00001" step="any" placeholder="上限"/><button>保存</button>
      </form></details>
    <h3>反馈处理</h3>{!stats.feedback.length && "暂无反馈"}
    {stats.feedback.map(f=><div key={f.id} className="studio-row">{new Date(f.created).toLocaleDateString()} · {f.body}
      <button onClick={()=>run(()=>sync({action:"resolve",id:f.id,resolved:!f.resolved}))}>{f.resolved?"重新打开":"标为已处理"}</button></div>)}
  </section>;
}