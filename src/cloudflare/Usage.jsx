import { useEffect, useState } from "react";

export function Usage() {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    fetch("/api/admin", { cache: "no-store" })
      .then(response => response.ok ? response.json() : null)
      .then(setStats).catch(() => setStats(null));
  }, []);
  if (!stats) return null;
  const ratio = stats.size / 500000000;
  return <section className="mb-4 rounded-lg bg-white p-4 shadow-sm">
    <h2 className="text-lg font-bold">管理员 · 存储与活跃度</h2>
    <p className="my-2 text-sm">注册 {stats.users} 人 · 今日上传学习记录 {stats.active} 人</p>
    <p className="text-sm">已备份 {stats.backups} 个账号 · 历史归档 {stats.archives} 份</p>
    <meter className="mt-3 w-full" min={0} max={1} value={ratio} aria-label="数据库用量" />
    <p className="text-sm">D1 数据库 {(stats.size / 1000000).toFixed(2)} / 500 MB</p>
    {ratio >= 0.7 && <strong role="alert">数据库使用已达到 70%，请检查归档和剩余容量。</strong>}
    <a className="mt-2 inline-block text-sm underline" href="https://dash.cloudflare.com/" target="_blank" rel="noreferrer">查看请求量、读写及 R2 用量</a>
  </section>;
}
