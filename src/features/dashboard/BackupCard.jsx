import { useEffect, useState } from "react";
import { Download, Upload } from "lucide-react";

function pointLabel(key) {
  if (key.startsWith("import:")) return "导入原件 · " + new Date(Number(key.split(":")[1].split("-")[0])).toLocaleString("zh-CN");
  if (key === "legacy") return "首次迁移前";
  if (key.startsWith("daily:")) return "自动快照 · " + key.slice(6);
  const timestamp = Number(key.split(":")[1]?.split("-")[0]);
  const time = timestamp ? new Date(timestamp).toLocaleString("zh-CN", { hour12: false }) : "";
  return (key.startsWith("conflict:") ? "同时编辑前" : "恢复前") + " · " + time;
}

export default function BackupCard({ local, onExportData, onImportData }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [points, setPoints] = useState([]);
  const [selected, setSelected] = useState("");
  const [persisted, setPersisted] = useState(false);
  useEffect(() => {
    if (!local || !navigator.storage?.persisted) return;
    navigator.storage.persisted().then(setPersisted).catch(() => {});
  }, [local]);

  async function run(action) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      setMessage(await action());
    } catch (error) {
      setMessage(error.message || "操作失败，请重试");
    } finally {
      setBusy(false);
    }
  }

  async function listPoints() {
    const keys = await local.points();
    setPoints(keys);
    setSelected(keys[0] ?? "");
  }

  function restore(source) {
    run(async () => {
      if (!(await onImportData(source))) return "已取消恢复";
      if (local) await listPoints();
      return local.cloud ? "已合并到本机，请等待云端同步完成" : "备份已恢复";
    });
  }

  return (
    <section className="my-4 rounded-lg bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-bold">数据迁移与备份</h2>
      <p className="mt-1 text-sm leading-6 text-slate-500">
        {!local.cloud ? "进度、笔记、词书和学习记录保存在本机。换设备或清理网站数据前，请导出备份。" : "从旧站导出的 JSON 可合并到当前账号。保留已有记录，合并前自动创建本机恢复点。"}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => run(async () => { await onExportData(); return "备份已导出"; })}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-slate-950 px-3 text-sm font-bold text-white">
          <Download className="h-4 w-4" />导出备份
        </button>
        {local.cloud && <button type="button" disabled={busy} onClick={() => restore("portable")}
          className="min-h-11 rounded-md bg-slate-100 px-3 py-2 text-sm font-bold">合并本机记录</button>}
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md bg-orange-50 px-3 text-sm font-bold text-orange-700 focus-within:ring-2">
          <Upload className="h-4 w-4" />{local.cloud ? "合并备份" : "导入备份"}
          <input type="file" accept=".json,application/json" className="sr-only" disabled={busy}
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) restore(file);
            }} />
        </label>
      </div>
      {local && <details className="mt-3 border-t border-slate-100 pt-3"
        onToggle={event => { if (event.currentTarget.open) listPoints().catch(error => setMessage(error.message)); }}>
        <summary className="cursor-pointer text-sm font-bold text-slate-700">本机恢复点与存储保护</summary>
        <p className="mt-2 text-sm leading-6 text-slate-500">每天首次读取非空记录时保存一份快照，保留最近三天的快照。恢复备份前另存一份。清除网站数据也会删除本机快照。</p>
        {points.length ? <div className="mt-2 flex flex-wrap items-center gap-2">
          <select aria-label="本机恢复点" className="min-h-11 max-w-full flex-1 rounded-md border border-slate-200 bg-white p-2 text-sm"
            value={selected} onChange={event => setSelected(event.target.value)}>
            {points.map(key => <option key={key} value={key}>{pointLabel(key)}</option>)}
          </select>
          <button type="button" disabled={busy || !selected} onClick={() => restore(selected)}
            className="min-h-11 rounded-md bg-orange-50 px-3 text-sm font-bold text-orange-700">{local.cloud ? "合并此快照" : "恢复此快照"}</button>
        </div> : <p className="mt-2 text-sm text-slate-500">暂无恢复点</p>}
        {persisted ? <p className="mt-3 text-sm text-slate-600">浏览器已启用持久存储</p> :
          <button type="button" disabled={busy} className="min-h-11 text-sm font-bold text-orange-700" onClick={() => run(async () => {
            if (!navigator.storage?.persist) return "浏览器不支持申请持久存储，请定期导出备份。";
            const ok = await navigator.storage.persist();
            setPersisted(ok);
            return ok ? "已启用持久存储，仍建议定期导出备份。" : "浏览器未授予持久存储权限，请定期导出备份。";
          })}>申请浏览器持久存储</button>}
      </details>}
      {(busy || message) && <p role="status" className="mt-3 break-words text-sm text-slate-600">{busy ? "正在处理…" : message}</p>}
    </section>
  );
}
