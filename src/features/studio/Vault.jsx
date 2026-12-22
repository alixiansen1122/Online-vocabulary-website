import JSZip from "jszip";
import { useEffect, useState } from "react";
import { createRichNote } from "../../notes.js";
import { backupPayload, validateBackup } from "../../services/backup.js";
import { download, readBundle } from "./bundle.js";

export function Vault({community,local,gallery,stored,setStored,wordById}) {
  const [versions,show]=useState(null);
  const [days,list]=useState([]);
  const [message,say]=useState("");
  const [busy,wait]=useState(false);
  const [pending,stage]=useState();
  useEffect(()=>{local.archive().then(list).catch(()=>say("无法打开独立备份库，请手动导出"));},[local]);
  async function run(fn) {
    wait(true); say("");
    try { await fn(); } catch(e) {say(e.message || "操作失败，请重试");} finally{ wait(false); }
  }
  async function save() {
    if(local.cloud && !gallery.ready) throw Error("个人图册尚未连接，稍后再试");
    const data=await local.snapshot();
    validateBackup(data);
    const zip=new JSZip();
    zip.file("learning.json",JSON.stringify(data));
    const rows=[];
    for(const row of gallery.personal.values()) {
      say("正在打包个人图片 "+(rows.length+1)+" / "+gallery.personal.size);
      const src=await gallery.load(row);
      zip.file("images/"+rows.length+".webp",src.split(",")[1],{base64:true});
      rows.push({term:row.term,signature:row.signature});
    }
    zip.file("images.json",JSON.stringify(rows));
    download(await zip.generateAsync({type:"blob"}),"学习备份-"+data.exportedAt.slice(0,10)+".zip");
    say("已生成跨站备份，含 "+rows.length+" 张个人图片，请妥善保管。");
  }
  async function restore() {
    const {file,images}=pending;
    if(images.length && !gallery.ready) throw Error("请先登录并连接图册，以便导入个人图片。");
    if(file && !await local.restore(file)) return;
    let saved=0,skipped=0;
    stage({images});
    try {
      const current=images.length ? new Set((await gallery.call({action:"index"})).rows.filter(r=>!r.shared).map(r=>r.term)) : new Set();
      for(const [i,row] of images.entries()) {
        if(current.has(row.term)) skipped++;
        else {
          const result=await gallery.call({...row,action:"save",revision:null,shared:false});
          if(!result?.saved) throw Error("图片写入未确认");
          saved++;
        }
        stage({images:images.slice(i+1)});
      }
      say("学习记录已导入。新增个人图 "+saved+" 张，保留同名原图 "+skipped+" 张。");
      stage(null);
    } catch(e) { say("学习记录已导入，剩余图片可继续。"+e.message); }
    finally {if(images.length) await gallery.refresh();}
  }
  return <fieldset disabled={busy}>
    <section><h2>跨站迁移</h2>
      <p>ZIP 包含学习记录、词书、设置、笔记和当前个人配图。账号凭证和公共图片不在包内。</p>
      <div className="studio-row"><button className="primary" onClick={()=>run(save)}>导出完整 ZIP</button>
        <label>选择 ZIP <input type="file" accept=".zip" onChange={e=>{const file=e.target.files[0];e.target.value="";stage(null);if(file)run(async()=>stage(await readBundle(file)));}}/></label>
      </div>
      {pending && <><p>{pending.file?"核验通过。":"进度已导入。"}还需处理 {pending.images.length} 张个人图片。同名图保留当前版本。</p>
        <button onClick={()=>run(restore)}>{pending.file?"导入已核验备份":"继续同步图片"}</button></>}
      <p role="status">{message}</p>
    </section>
    {community.connected && <section><h3>账号云端版本</h3>
      <p>仅本人能查看，合并会保留当前数据。学习事件按账号单独同步，个人图片在图册中管理。</p>
      <button onClick={()=>run(async()=>show((await community.call({action:"versions"})).versions))}>查询历史版本</button>
      {versions?.length===0 && <p>暂时没有云端快照</p>}
      {versions?.map(id=><div className="studio-row" key={id}>{id}<button onClick={()=>run(async()=>{
        const {data}=await community.call({action:"retrieve",id});
        const file=new Blob([JSON.stringify(backupPayload(data,[]))]);
        if(await local.restore(file))say("已合并云端版本 "+id);
      })}>合并此版</button></div>)}
    </section>}
    <section><h3>本机独立备份</h3><p>有记录的使用日自动保留最近 7 份学习快照，个人图库请另存 ZIP。清除网站数据将移除本机副本。</p>
      {!days.length && "暂无快照"}{days.map(day=><div className="studio-row" key={day}>{day}
        <button onClick={()=>run(async()=>download(new Blob([JSON.stringify(await local.archive(day))]),day+".json"))}>下载 JSON</button>
        <button onClick={()=>run(async()=>{const file=new Blob([JSON.stringify(await local.archive(day))]);if(await local.restore(file)) say("快照已导入");})}>{local.cloud?"合并":"恢复"}</button>
      </div>)}
    </section>
    <section><h3>笔记冲突副本</h3>
      {!Object.keys(stored.noteConflicts).length && "暂无冲突"}
      {Object.entries(stored.noteConflicts).map(([id,copies])=><details key={id}><summary>{wordById.get(id)?.term||id}</summary>
        <p>当前 · {stored.notes[id]?.plainText}</p>
        {copies.map((c,i)=><div key={i}><p>{new Date(c.updatedAt).toLocaleString()} · {c.plainText}</p>
          <button onClick={()=>{if(confirm("采用这份笔记并保留当前版本？"))setStored(s=>({...s,notes:{...s.notes,[id]:createRichNote(c.content)},
            noteConflicts:{...s.noteConflicts,[id]:s.notes[id]?[...s.noteConflicts[id],s.notes[id]]:s.noteConflicts[id]}}));}}>采用此版</button></div>)}</details>)}
    </section>
  </fieldset>;
}