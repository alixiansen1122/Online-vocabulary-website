import CloudCopy from "./CloudCopy.jsx";
import {mergeHistory,validTeachers} from "./merge.js";
import {shiftDateKey} from "../../studyStats.js";

export default function Memory({learning,scope,memory,save,library,update,teachers,restoreTeachers,analyse}){
  const {user,book}=learning;
  const report=scope?.summary(7);
  const wrong=scope?.mistakes(7)||[];
  const summary=scope?"本书近七天浏览 "+scope.browsed(shiftDateKey(scope.today,-6)).length+" 词，拼写 "+report.attempts+" 次，错误 "+report.errors+" 次。"+(wrong.length?"高频错词："+wrong.slice(0,12).map(w=>w.term).join(", "):""):"";
  return <div className="talk-stack">
    <h3>本书学习记忆</h3>
    <p>写下目标、易错点或讲解偏好。默认只保存在本机。启用后，每次云端问答前都能检查将发送的内容。</p>
    <textarea maxLength={360} rows={4} aria-label="学习记忆" placeholder="例如，优先讲介词搭配，先让我试答再给解析。" value={memory.text} onChange={e=>save({...memory,text:e.target.value})}/>
    <label><input type="checkbox" checked={memory.enabled} disabled={!memory.text.trim()} onChange={e=>save({...memory,enabled:e.target.checked})}/> 问答时带上记忆</label>
    <button onClick={()=>save({text:"",enabled:false})}>清除本机记忆</button>
    <h3>七天学习分析</h3>
    <p>{summary||"正在读取本机历史，暂时无法分析。"}</p>
    {summary&&<div className="talk-row">
      <button disabled={(summary+memory.text).length>359} onClick={()=>save({...memory,text:[memory.text,summary].filter(Boolean).join("\n")})}>添加到记忆</button>
      <button onClick={()=>analyse(summary)}>让 AI 分析并规划下周</button></div>}
    <h3>换设备继续</h3>
    <small>对话含提问和回答。上传后保存在个人账号，读取时合并到本机，分叉的对话单独保留。老师设置为全账号共用，读取后记忆默认关闭。清空云端不影响本机。</small>
    <CloudCopy rpc={user?.learningRpc} doc={"chat:"+book.id} title="本书对话" value={{threads:library.threads,active:library.active}} allowClear
      describe={d=>(d.threads?.length??0)+" 个对话"} restore={d=>update(mergeHistory(library,d))}/>
    <CloudCopy rpc={user?.learningRpc} doc={"teachers:"+book.id} title="老师与本书记忆" value={{teachers,text:memory.text}} allowClear
      describe={d=>(d.teachers?.list?.length??0)+" 位老师"} restore={d=>{
        if(!validTeachers(d.teachers)||typeof d.text!=="string"||d.text.length>360)throw Error("设置格式不兼容");
        if(!confirm("替换本机的老师设置和本书记忆？"))throw Error("已取消");
        restoreTeachers(d.teachers);save({text:d.text,enabled:false});
      }}/>
  </div>;
}
