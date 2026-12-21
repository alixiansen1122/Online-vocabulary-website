import { LearningDB } from "./database.ts";
import { LocalWriter } from "./localWriter.ts";
import { diffState } from "../core/changes.ts";
import { eventBatch } from "./studyEvents.ts";
import { syncState, syncEvents } from "./sync.ts";

export function readerSession({ owner, reader, localOnly = false, status, onStats, onReady }) {
  const db = new LearningDB(owner, undefined, { localOnly });
  const writer = new LocalWriter(db, window.localStorage);
  let started = false, closed = false, busy = false, pull = true, scheduled = false;
  let timer, index = 0, failures = 0;
  const sessionId = crypto.randomUUID();
  const requests = new AbortController();
  const request = (url, init) => fetch(url, { ...init, signal: requests.signal });

  function report(error) {
    if (closed) return;
    if (!localOnly && !navigator.onLine) status("offline", "当前离线，恢复网络后会自动同步");
    else status("error", error.message || (localOnly ? "本机保存失败，请重试" : "同步失败，请重试"));
  }

  function schedule(delay = 900) {
    clearTimeout(timer);
    timer = setTimeout(() => flush(), delay);
  }

  const hydrate = state => {
    if (!closed) reader.hydrate(writer.overlay(state));
  };

  async function flush(refresh = false) {
    if (closed) return;
    pull ||= refresh;
    if (busy) { scheduled = true; return; }
    busy = true;
    try {
      if (!started) {
        const local = await writer.start();
        if (closed) return;
        hydrate({ ...local, meaningsHidden: true });
        started = true;
      }
      await writer.drain();
      if (closed) return;
      if (localOnly) {
        status("saved", "学习数据已保存在本机浏览器");
        return;
      }
      if (!navigator.onLine) throw new Error("当前离线");
      status("syncing", "正在同步到云端…");
      const shouldRead = pull;
      pull = false;
      await syncState(db, shouldRead, hydrate, request);
      if (closed) return;
      const count = await syncEvents(db, request);
      if (count && !closed) onStats();
      failures = 0;
      const conflicts = Object.keys(reader.snapshot().noteConflicts).length;
      status("saved", conflicts ? "已同步，笔记冲突副本保留在导出备份中" : "所有学习数据已保存到云端");
    } catch (error) {
      pull = true;
      report(error);
      if (!closed && !localOnly && navigator.onLine) schedule(Math.min(60_000, 2000 * 2 ** failures++));
    } finally {
      if (started && !closed) onReady();
      busy = false;
      if (scheduled && !closed) { scheduled = false; schedule(0); }
    }
  }

  function write(next, previous, options = {}) {
    const events = eventBatch(options.events || []);
    const changes = diffState(previous, next, options.at);
    if (options.attempt) {
      const change = changes.find(item => item.section === "spellingRecords");
      if (change) change.attempt = options.attempt;
    }
    if (!events.length && !changes.length) return;
    const token = Date.now() + "-" + sessionId + "-" + String(index++).padStart(9, "0");
    const saved = writer.enqueue({ token, changes, events, restore: options.restore });
    saved.catch(report);
    schedule();
    return saved;
  }

  async function migrateViews(createEvents) {
    try {
      if (!started || closed || (await db.header()).viewsImported) return;
      await db.migrateViews(eventBatch(createEvents()));
      schedule(0);
    } catch (error) { report(error); }
  }

  const unsubscribe = reader.subscribeEdits(write);
  const online = () => flush(true);
  const offline = () => report(new Error("当前离线"));
  const visible = () => { if (document.visibilityState === "visible") online(); };
  window.addEventListener("online", online);
  if (!localOnly) window.addEventListener("offline", offline);
  document.addEventListener("visibilitychange", visible);
  flush();
  return {
    retry: online, flush: () => flush(), migrateViews,
    close() {
      closed = true;
      clearTimeout(timer);
      requests.abort();
      unsubscribe();
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visible);
      writer.drain().finally(() => db.close()).catch(() => {});
    },
  };
}
