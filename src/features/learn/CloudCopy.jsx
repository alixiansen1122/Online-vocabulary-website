import {useState} from "react";

// Upload and pull are separate user actions. Never overwrite a newer remote version.
export default function CloudCopy({rpc,doc,title,value,restore,describe,allowClear=false}){
  const [remote,set]=useState(null);
  const [busy,lock]=useState(false);
  const [msg,say]=useState("");
  if(!rpc)return <small>登录后可跨设备接续。</small>;
  async function run(op){
    lock(true);say("");
    try{
      if(op==="restore"){
        await restore(remote.data);
        say("已读取到本机");return;
      }
      const current=op==="read"?null:remote;
      if(op!=="read"&&!window.confirm(op==="clear"?"清空这份云端副本？本机内容保留。":"上传"+title+"到本人腾讯账号？将替换此项云端副本。"))return;
      const result=await rpc(op==="read"?{op,doc}:{op:"write",doc,version:current.version,data:op==="clear"?{}:value});
      set(result);say(op==="read"?"已核对版本":op==="clear"?"已清空云端副本":"已上传");
    }catch(e){say(e.message);if(op!=="restore")set(null);}
    finally{lock(false);}
  }
  const has=remote?.data&&Object.keys(remote.data).length>0;
  return <details className="garden-cloud"><summary>跨设备同步 · {title}</summary>
    <small>手动同步。先查看云端版本，在当前设备上传，在另一台设备读取。</small>
    <div className="studio-row">
      <button type="button" disabled={busy} onClick={()=>run("read")}>查看云端版本</button>
      {remote&&<button type="button" disabled={busy||!value} onClick={()=>run("write")}>上传本机版本</button>}
      {has&&<button type="button" disabled={busy} onClick={()=>run("restore")}>读取云端版本</button>}
      {has&&allowClear&&<button type="button" disabled={busy} onClick={()=>run("clear")}>清空云端副本</button>}
    </div>
    {remote&&<small>{has?new Date(remote.changed).toLocaleString()+" · "+describe(remote.data):"暂无云端副本"}</small>}
    <small role="status">{busy?"同步中…":msg}</small>
  </details>;
}
