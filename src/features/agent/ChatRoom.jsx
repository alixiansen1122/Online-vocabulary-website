import Memory from "../learn/Memory.jsx";
import {keyFor} from "../learn/progress.js";
import {useSaved} from "../learn/useSaved.js";
import {useEffect,useRef,useState} from "react";
import {ArrowUp,BookOpen,Check,ChevronLeft,Copy,History,Leaf,Maximize2,Minimize2,PenLine,Plus,RefreshCw,Settings2,Sparkles,Square,Star,Trash2,X} from "lucide-react";
import {chatCategory} from "../../../cloudfunctions/reader-agent/chat.js";
import {chatTransport} from "../../agent/chatTransport.js";
import {chatScope,interpret,articleWords} from "../../agent/chatTasks.js";
import {chatKey,teacherKey,loadChat,loadTeachers,teacherText,saveLocal,recentPairs} from "../../agent/chatLibrary.js";
import {coachMessage} from "../../agent/activities.js";
import ChatMarkdown from "./ChatMarkdown.jsx";
import {Teachers,Materials} from "./ChatPanels.jsx";
import {Task,NoteAction,Practice} from "./ChatActions.jsx";
import Usage from "./Usage.jsx";
import "./chat.css";

const empty={words:[],extra:""};
const titles={memory:"记忆与同步",teachers:"老师设置",materials:"添加学习资料",task:"学习操作",history:"历史对话",note:"追加到笔记",practice:"专项练习",confirm:"确认发送"};
const modes=["自动","自由问答","本机操作"];
const starters=[
  ["错词复习","筛选近 7 天错词，练习拼写"],
  ["释义抽查","从已浏览单词随机抽取 20 个，只复习释义"],
  ["情景对话","扮演雅思考官，每轮只问一个问题，等我回答后再纠正语法。"],
  ["词汇故事","用第一章的单词写一篇科幻故事，标出目标词。"]
];
const wordStarters=term=>[
  ["辨析用法","用表格对比 "+term+" 和两个近义词，各举一个例子。"],
  ["语境练习","用 "+term+" 给我出一道填空题，先别告诉我答案。"],
  ["情景对话","和我做一轮英文对话，引导我用上 "+term+"，答完后帮我纠错。"],
  ["记忆线索","给我两个记住 "+term+" 的小技巧，标明哪些是联想。"]
];
const category=q=>["","通用","阅读","作文"][chatCategory(q)];
const summary=t=>t.turns[0]?.question.slice(0,42)||"新对话";
function HistoryList({library,change,start,update}){
  const [only,filter]=useState(false);
  return <div className="talk-history">
    <button className="talk-main" onClick={()=>start("")}><Plus size={17}/>新建对话</button>
    <div className="talk-row"><b>本书对话</b><button aria-pressed={only} onClick={()=>filter(!only)}><Star size={14}/>收藏</button></div>
    {library.threads.filter(t=>!only||t.star).map(t=><div key={t.id} className="talk-item" data-current={library.active===t.id}>
      <button title={summary(t)} onClick={()=>start(t.id)}><span>{summary(t)}</span></button>
      <button aria-label={t.star?"取消收藏对话":"收藏对话"} aria-pressed={!!t.star} onClick={()=>change({...t,star:!t.star})}><Star size={15} fill={t.star?"currentColor":"none"}/></button>
      <button aria-label="删除对话" onClick={()=>{
        if(window.confirm("删除这条本机对话？已加入的笔记和生词不受影响。")){
          update({...library,threads:library.threads.filter(x=>x.id!==t.id),active:library.active===t.id?"":library.active});
        }
      }}><Trash2 size={15}/></button>
    </div>)}
    {!library.threads.some(t=>!only||t.star)&&<small>{only?"还没有收藏对话":"从下面的问题开始吧"}</small>}
    <small>按账号和词书存于当前浏览器，共用设备请及时删除敏感对话。</small>
  </div>;
}
export default function ChatRoom({learning,initialWide,close,prompt,excerpt}){
  const {book,owner,local,user,selectedWord}=learning;
  const key=chatKey(owner,book.id);
  const tKey=teacherKey(owner);
  const [library,setLibrary]=useState(()=>({...loadChat(key),...(prompt?{active:""}:{})}));
  const [memory,saveMemory,memoryError]=useSaved(keyFor(owner,"memory",book.id),{text:"",enabled:false});
  const [teachers,setTeachers]=useState(()=>loadTeachers(tKey));
  const teacher=teachers.list[teachers.active];
  const [wide,expand]=useState(initialWide);
  const [panel,view]=useState("");
  const [notice,say]=useState("");
  const [warning,warn]=useState("");
  const [question,write]=useState(prompt||"");
  const [mode,setMode]=useState(prompt?1:0);
  const [materials,choose]=useState(()=>excerpt?{...empty,extra:excerpt.slice(0,2600)}:!initialWide&&selectedWord?{...empty,words:[selectedWord],implicit:true}:empty);
  const [history,remember]=useState(null);
  const [context,include]=useState(true);
  const [draft,show]=useState(null);
  const [task,preview]=useState(null);
  const [note,append]=useState("");
  const [run,practice]=useState(null);
  const [request,prepare]=useState(null);
  const [consent,allow]=useState(false);
  const [copied,copy]=useState("");
  const controller=useRef(null);
  const modal=useRef(null);
  const body=useRef(null);
  const entry=useRef(null);
  const pending=useRef(null);
  const active=library.threads.find(t=>t.id===library.active);
  const turns=active?.turns||[];
  const last=turns.at(-1)?.reply||"";
  const [editing,revise]=useState(null);
  const pairs=context?recentPairs(editing===null?turns:turns.slice(0,editing)):[];
  const scope=history&&history.owner===owner?chatScope(learning,history):null;
  useEffect(()=>{
    const el=modal.current;
    el.showModal();
    return ()=>{controller.current?.abort();el.close();};
  },[]);
  useEffect(()=>{
    let alive=true;
    local.coachHistory().then(data=>{if(alive)remember(data);}).catch(()=>{if(alive)remember(false);});
    return ()=>{alive=false;};
  },[local,run]);
  useEffect(()=>{
    const el=body.current;
    if(el)el.scrollTop=panel||!turns.length&&!draft?0:el.scrollHeight;
  },[panel,library.active,turns.length,draft,notice]);
  function update(next){
    setLibrary(next);
    warn(saveLocal(key,next)?"":"浏览器存储不可用，本次修改仅在当前窗口有效。请复制重要内容。");
  }
  function change(t){
    update({...library,threads:library.threads.map(v=>v.id===t.id?t:v)});
  }
  function finish(message=""){view("");say(message);}
  function start(id){
    if(controller.current)return;
    allow(false);update({...library,active:id});
    write("");choose(empty);include(true);setMode(0);revise(null);finish();
  }
  function edit(text,routing=1,index=null){
    revise(index);
    write(text);setMode(routing);finish();
    requestAnimationFrame(()=>entry.current?.focus());
  }
  function record(item){
    const t=editing===null?{...active,id:active?.id||crypto.randomUUID(),turns:[...turns,item]}:
      {id:crypto.randomUUID(),turns:[...turns.slice(0,editing),item]};
    revise(null);
    update({...library,active:t.id,threads:[t,...library.threads.filter(v=>v.id!==t.id)]});
  }
  function stop(){
    controller.current?.abort();controller.current=null;
    const item=pending.current;
    if(item?.reply)record({...item,stopped:true});
    pending.current=null;
    show(null);finish("已停止。已发出的请求可能计入额度。");
  }
  async function send(input){
    if(controller.current)return;
    allow(true);prepare(null);finish();
    const c=new AbortController();
    controller.current=c;
    const item={id:crypto.randomUUID(),question:input.question,reply:"",teacher:teacher.name};
    pending.current=item;show(item);
    try{
      const result=await chatTransport(user,input,text=>{
        if(c.signal.aborted)return;
        pending.current={...item,reply:text};show(pending.current);
      },c.signal);
      if(c.signal.aborted)return;
      record({...item,reply:result.text,truncated:result.truncated});
      choose(empty);write("");copy("");
    }catch(e){
      if(!c.signal.aborted)say(coachMessage(e)+"。问题和所选资料已保留。");
    }finally{
      if(!c.signal.aborted){controller.current=null;pending.current=null;show(null);}
    }
  }
  function openTask(input){preview(input);view("task");say("");}
  function submit(text=question,routing=mode){
    const q=text.trim();
    if(!q||controller.current)return;
    if(routing!==1){
      if(!scope)return say(history===null?"学习记录读取中，请稍后再试。":"无法读取本机记录，可切换为自由问答。");
      try{
        const selected=materials.implicit&&!/这个词|该词|所选|这些词/.test(q)?[]:materials.words;
        const result=interpret(q,learning,scope,selected,last);
        if(result){openTask(result);return;}
      }catch(e){say(e.message);return;}
      if(routing===2)return say("未识别本机操作。试试「练习本书名词」「最近 7 天错词」「查看学习统计」。");
    }
    if(!user?.agent)return say("自由问答需要登录。可继续使用本机复习和生词本。");
    const textMaterials=[materials.words.map(w=>w.term).join(" · "),materials.extra,memory.enabled&&memory.text.trim()&&"学习记忆："+memory.text].filter(Boolean).join("\n");
    if(textMaterials.length>5500)return say("学习资料太长，请移除一些词或文字。");
    const input={mode:"chat",teacher:teacherText(teacher),question:q,history:pairs,materials:textMaterials};
    if(!consent||textMaterials||chatCategory(q)!==1){
      prepare(input);view("confirm");return;
    }
    send(input);
  }
  function saveDaily(text){update({...library,daily:text});finish(text?"已保存到本机，点击每日任务可重新筛选并开始。":"已移除每日任务");}
  const historyList=<HistoryList {...{library,change,start,update}}/>;
  const messages=draft?[...(editing===null?turns:turns.slice(0,editing)),draft]:turns;
  const busy=!!draft;
  const word=selectedWord?.term;
  return <dialog ref={modal} aria-label="AI 自习室" className="talk" data-wide={wide}
    onCancel={e=>{e.preventDefault();if(panel)finish();else close();}} onKeyDown={e=>e.stopPropagation()}>
    <div className="talk-frame">
      <header className="talk-row talk-header">
        {panel?<button aria-label="返回对话" onClick={()=>finish()}><ChevronLeft size={21}/></button>:<button disabled={busy} aria-label="历史对话" onClick={()=>view("history")}><History size={19}/></button>}
        <h2>{titles[panel]||"AI 自习室"}</h2>
        <button disabled={busy} aria-label="新建会话" onClick={()=>start("")}><Plus size={19}/></button>
        <button className="talk-expand" aria-label={wide?"切换侧栏":"展开自习室"} onClick={()=>expand(!wide)}>{wide?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</button>
        <button aria-label="关闭自习室" onClick={close}><X size={21}/></button>
      </header>
      <div className="talk-columns">
        {wide&&!panel&&<aside inert={busy}>{historyList}
          <button disabled={busy} onClick={()=>view("teachers")}><Settings2 size={16}/>老师设置</button>
          <button onClick={()=>{close();learning.onStudio("coach");}}><BookOpen size={16}/>原版 AI 教练</button>
        </aside>}
        <div className="talk-maincol">
          <div ref={body} className="talk-body">
            <div className="talk-content">
              {panel==="history"&&historyList}
              {panel==="memory"&&<><Memory {...{learning,scope,memory,teachers,library}} save={v=>{allow(false);saveMemory(v);}}
                analyse={s=>{start("");choose({...empty,extra:s});edit("根据附带的学习摘要，分析薄弱点，并制定下周七天的可执行计划。");}}
                update={v=>{if(!saveLocal(key,v))throw Error("本机空间不足，已取消合并");setLibrary(v);allow(false);}}
                restoreTeachers={v=>{if(!saveLocal(tKey,v))throw Error("本机空间不足");setTeachers(v);allow(false);}}/>{memoryError}</>}
              {panel==="teachers"&&<Teachers value={teachers} save={next=>{
                allow(false);setTeachers(next);finish(saveLocal(tKey,next)?"已切换至 "+next.list[next.active].name:"存储失败，仅本次使用");
              }}/>}
              {panel==="materials"&&<Materials value={materials} learning={learning} scope={scope} save={next=>{choose(next);finish();}}/>}
              {panel==="task"&&<Task {...{task,learning,saveDaily}} begin={next=>{practice(next);view("practice");}} done={finish}
                attach={(words,prompt)=>{choose({...materials,words});edit(prompt);}} cancel={()=>finish()}/>}
              {panel==="practice"&&<Practice task={run} {...{learning,close}} leave={()=>{practice(null);finish();}}/>}
              {panel==="note"&&<NoteAction text={note} learning={learning} done={finish}/>}
              {panel==="confirm"&&<div className="talk-stack">
                <h3>向智谱发送 · {category(request.question)}额度 1 次</h3>
                {editing!==null&&<small>将创建新对话，原记录会保留。此前附加的资料需返回重新选择。</small>}
                <p>{request.question}</p>
                <small>老师偏好 · {request.teacher}</small>
                {request.materials&&<p className="talk-quote">{request.materials}</p>}
                {request.history.length>0&&<details><summary>包含最近 {request.history.length} 轮问答</summary>{request.history.map((v,i)=><p key={i}>{v.question}<br/>{v.reply}</p>)}</details>}
                <small>请核对所选内容，避免发送隐私信息。之后普通问答将按下方上下文设置发送。回答仅供练习。</small>
                <div className="talk-row"><button className="talk-main" onClick={()=>send(request)}>确认发送</button><button onClick={()=>finish()}>返回修改</button></div>
              </div>}
              {!panel&&<>
                {!messages.length&&<div className="talk-intro">
                  <Leaf size={32}/><h1>{word&&!wide?"聊聊 "+word:"今天想怎么学？"}</h1>
                  <p>{book.title} · {teacher.name} 陪你练英语</p>
                  <div className="talk-samples">{(word&&!wide?wordStarters(word):starters).map(([title,s],i)=><button key={title} onClick={()=>edit(s,word&&!wide||i===2?1:0)}>
                    <strong>{title}</strong><span>{s}</span></button>)}</div>
                </div>}
                {messages.map((item,i)=><article className="talk-turn" key={item.id}>
                  <p className="talk-question">{item.question}</p>
                  <b className="talk-by"><Sparkles size={15}/> {item.teacher}</b>
                  {item.reply?<ChatMarkdown text={item.reply}/>:<span role="status">正在思考…</span>}
                  {item.stopped&&<small>已停止</small>}{item.truncated&&<small>回答达到长度上限，可以继续追问。</small>}
                  {!busy&&<div className="talk-row talk-tools">
                    <button onClick={()=>edit(item.question,1,i)}><PenLine size={14}/>编辑</button>
                    <button onClick={()=>{edit(item.question,1,i);prepare({
                      mode:"chat",teacher:teacherText(teacher),question:item.question,
                      history:context?recentPairs(turns.slice(0,i)):[],materials:""
                    });view("confirm");}}><RefreshCw size={14}/>重新生成</button>
                    <button onClick={async()=>{try{await navigator.clipboard.writeText(item.reply);copy(item.id);}catch{say("请手动选中回答进行复制。");}}}>{copied===item.id?<Check size={14}/>:<Copy size={14}/>}复制</button>
                    <button onClick={()=>{append(item.reply);view("note");}}>记笔记</button>
                    <button onClick={()=>{
                      const list=articleWords(item.reply,[...learning.wordById.values()]);
                      openTask({kind:"save",words:list.slice(0,100),total:list.length,label:"回答中的词库单词",prompt:"收藏"});
                    }}>存生词</button>
                  </div>}
                </article>)}
              </>}
            </div>
          </div>
          {warning&&<small role="alert">{warning}</small>}
          {!panel&&<footer className="talk-content">
            {notice&&<p role="status">{notice}</p>}
            {!busy&&editing!==null&&<small>从这里开始新对话，原记录会保留。<button onClick={()=>edit("")}>取消编辑</button></small>}
            {library.daily&&<div className="talk-row"><button disabled={busy} onClick={()=>submit(library.daily,2)}>每日任务 · {library.daily.slice(0,26)}</button>
              <button disabled={busy} aria-label="移除每日任务" onClick={()=>saveDaily("")}><X size={14}/></button></div>}
            <form onSubmit={e=>{e.preventDefault();submit();}}>
              <div className="talk-row">
                <button disabled={busy} type="button" onClick={()=>view("materials")}><Plus size={15}/>资料{materials.words.length?" "+materials.words.length+" 词":""}{materials.extra?" · 文字":""}</button>
                <button type="button" disabled={busy} onClick={()=>view("memory")}>记忆与同步{memory.enabled&&memory.text?" · 已启用":""}</button>
                <button type="button" disabled={busy} onClick={()=>view("teachers")} title="老师设置"><Settings2 size={15}/>{teacher.name.slice(0,9)}</button>
                <select disabled={busy} aria-label="提问方式" value={mode} onChange={e=>setMode(Number(e.target.value))}>{modes.map((m,i)=><option key={m} value={i}>{m}</option>)}</select>
              </div>
              <textarea ref={entry} rows={2} value={question} disabled={busy} maxLength={2600} aria-label="提问或输入学习指令" placeholder="聊英语，或告诉我你想复习哪些词…"
                onChange={e=>write(e.target.value)} onKeyDown={e=>{
                  if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia("(pointer:fine)").matches){e.preventDefault();submit();}
                }}/>
              <div className="talk-row">
                <label><input type="checkbox" checked={context} disabled={busy} onChange={e=>include(e.target.checked)}/>带上文{pairs.length?" · "+pairs.length+" 轮":""}</label>
                {busy?<button type="button" className="talk-main" onClick={e=>{e.preventDefault();stop();}}><Square size={15}/>停止</button>:
                  <button className="talk-main" disabled={!question.trim()}><ArrowUp size={17}/>发送</button>}
              </div>
            </form>
            {user?.agent?<div className="talk-meter"><Usage invoke={user.agent}/></div>:<small>访客可使用本机操作。{user?.showLogin&&<button onClick={()=>{close();user.showLogin();}}>登录后自由问答</button>}</small>}
          </footer>}
        </div>
      </div>
    </div>
  </dialog>;
}
