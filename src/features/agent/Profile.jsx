import { useState } from "react";
import { blankProfile, checkedProfile, saveProfile } from "../../agent/profile.js";

export default function Profile({owner,sync,value,update}) {
  const [draft,change] = useState(value);
  const [message,say] = useState("");
  const [busy,wait] = useState(false);
  function field(key,input) {
    change({...draft,[key]:input}); say("");
  }
  function save(next) {
    try {
      saveProfile(owner,next);
      change(next || blankProfile); update(next || blankProfile);
      say(next ? "已保存本机偏好" : "已删除本机偏好");
    } catch { say("保存失败，请检查时长和本机存储权限"); }
  }
  async function remote(action) {
    wait(true);
    try {
      const result = await sync(action, action==="save" ? checkedProfile(draft) : null);
      if (action==="load") {
        if (!result) return say("云端没有偏好");
        change(checkedProfile(result));
        say("已载入草稿，点击保存后在本机使用");
      } else say(action==="save" ? "已上传当前偏好" : "已删除云端偏好");
    } catch { say("云端偏好操作失败，请稍后重试"); }
    finally { wait(false); }
  }
  return <details className="coach-extra">
    <summary>学习偏好 · {value.enabled ? "已启用" : "未启用"}</summary>
    <div className="coach-stack">
      <label><input type="checkbox" checked={draft.enabled} onChange={e=>field("enabled",e.target.checked)}/> 使用保存的目标、每日时长和兴趣</label>
      <div className="coach-row">
        <input aria-label="学习目标" placeholder="目标，如六级" value={draft.goal} maxLength={60} onChange={e=>field("goal",e.target.value)}/>
        <input aria-label="兴趣主题" placeholder="兴趣，如科技" value={draft.interest} maxLength={60} onChange={e=>field("interest",e.target.value)}/>
        <label>每日 <input aria-label="每日分钟" type="number" min="1" max="60" value={draft.minutes || ""} onChange={e=>field("minutes",Number(e.target.value))}/> 分钟</label>
      </div>
      <div className="coach-row"><button onClick={()=>save(draft)}>保存本机偏好</button><button onClick={()=>save(null)}>删除本机偏好</button></div>
      {sync && <div className="coach-row">
        <button disabled={busy} onClick={()=>remote("save")}>上传并覆盖云端偏好</button>
        <button disabled={busy} onClick={()=>remote("load")}>读取云端偏好</button>
        <button disabled={busy} onClick={()=>remote("delete")}>删除云端偏好</button>
      </div>}
      <small>偏好按账号保存。关闭后不会用于规划。对话仅限本轮，切换账号时清空。</small>
      {message && <span role="status">{message}</span>}
    </div>
  </details>;
}
