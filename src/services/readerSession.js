import { upgradeWordVoices } from "./voiceUpgrade.js";
import { archiveDaily, archive } from "./vault.js";
import { defaultState, downloadBackup, readBackupBundle, validateBackup } from "./backup.js";
import { localStats } from "./localStats.ts";
import { chinaDateKey } from "../studyStats.js";
import { LearningDB } from "./database.ts";
import { LocalWriter } from "./localWriter.ts";
import { diffState } from "../core/changes.ts";
import { eventBatch } from "./studyEvents.ts";
import { syncState, syncEvents, pullHistory } from "./sync.ts";

export function readerSession({ owner, reader, localOnly = false, status, onStats, onReady, transport = fetch, email }) {
  const db = new LearningDB(owner, undefined, { localOnly, acceptUnowned: localOnly });
  let channel;
  if (typeof BroadcastChannel !== "undefined") {
    try { channel = new BroadcastChannel(db.name + ":changes"); } catch { /* reload on visibility instead */ }
  }
  let reloadTimer, snapshotDay = "", snapshotWarning = "";
  function reload() {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => flush(true), 60);
  }
  if (channel) channel.onmessage = reload;
  const writer = new LocalWriter(db, window.localStorage, refresh => {
    if (closed || !localOnly) return;
    channel?.postMessage("committed");
    if (refresh) reload();
  });
  let connected = false, started = false, closed = false, busy = false, pull = true, scheduled = false;
  let timer, index = 0, failures = 0;
  const sessionId = crypto.randomUUID();
  const requests = new AbortController();
  const request = (url, init) => transport(url, {
    ...init, signal: requests.signal,
    keepalive: document.visibilityState === "hidden" && Boolean(init?.body) && init.body.length < 16000,
  });

  function report(error) {
    if (closed) return;
    if (!localOnly && !navigator.onLine) status("offline", "当前离线，恢复网络后会自动同步");
    else status("error", error.message || (localOnly ? "本机保存失败，请重试" : "同步失败，请重试"));
  }

  let oldest = 0;
  function schedule(delay = 900) {
    clearTimeout(timer);
    if (!localOnly && delay === 900) {
      oldest ||= Date.now();
      delay = Math.max(0, Math.min(3500, oldest + 12000 - Date.now()));
    }
    timer = setTimeout(() => { oldest = 0; flush(); }, delay);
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
        hydrate((/^(cf|cloudbase):/.test(owner)) ? local : { ...local, meaningsHidden: true });
        started = true;
        if (localOnly) pull = false;
      }
      await writer.drain();
      if (closed) return;
      const today = chinaDateKey();
      if (snapshotDay !== today) {
        try {
          if (await db.dailySnapshot(today)) {
            await archiveDaily(owner, today, () => db.loadPoint('daily:' + today));
            snapshotDay = today;
          }
          snapshotWarning = "";
        } catch {
          snapshotWarning = "自动快照失败，请导出备份";
        }
      }
      if (localOnly) {
        if (pull) {
          pull = false;
          const state = await db.snapshot();
          hydrate({ ...state, meaningsHidden: reader.snapshot().meaningsHidden });
          if (!closed) onStats();
        }
        const conflicts = Object.keys(reader.snapshot().noteConflicts).length;
        if (!closed) status(snapshotWarning ? "error" : "saved", snapshotWarning ||
          (conflicts ? "笔记冲突副本已保留，可导出备份查看" : "学习数据已保存在本机浏览器"));
        return;
      }
      if (!navigator.onLine) throw new Error("当前离线");
      status("syncing", "正在同步到云端…");
      const shouldRead = pull;
      pull = false;
      await syncState(db, shouldRead, hydrate, request);
      if (closed) return;
      if (shouldRead && owner.startsWith("cloudbase:") && !reader.snapshot().ledaNotice) {
        reader.update(upgradeWordVoices);
      }
      connected = true;
      onReady();
      const count = await syncEvents(db, request);
      if (count || !shouldRead) channel?.postMessage("synced");
      const downloaded = shouldRead ? await pullHistory(db, request) : 0;
      if (closed) return;
      if (count || downloaded || shouldRead) onStats();
      failures = 0;
      const conflicts = Object.keys(reader.snapshot().noteConflicts).length;
      if (await db.syncQueue.count() || await db.studyEvents.count()) {
        schedule(0);
        return;
      }
      if (closed) return;
      status(snapshotWarning ? "error" : "saved", snapshotWarning || (conflicts ? "已同步，笔记冲突副本保留在导出备份中" : "所有学习数据已保存到云端"));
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
    if (localOnly) {
      for (const change of changes) {
        if (change.section === "imageries") change.before = previous.imageries[change.key] ?? null;
      }
    }
    if (options.attempt) {
      const change = changes.find(item => item.section === "spellingRecords");
      if (change) change.attempt = options.attempt;
    }
    if (!events.length && !changes.length) return;
    const token = Date.now() + "-" + sessionId + "-" + String(index++).padStart(9, "0");
    const saved = writer.enqueue({ token, changes, events, restore: options.restore });
    saved.catch(report);
    if (!localOnly && started) status(navigator.onLine ? "syncing" : "offline", navigator.onLine ? "变更等待同步…" : "离线学习中，联网后自动同步");
    schedule(next.ledaNotice !== previous.ledaNotice ? 0 : undefined);
    return saved;
  }

  async function migrateViews(createEvents) {
    try {
      if (!started || closed || (await db.header()).viewsImported) return;
      await db.migrateViews(eventBatch(createEvents()));
      if (localOnly && !closed) { onStats(); channel?.postMessage("events"); }
      schedule(0);
    } catch (error) { report(error); }
  }

  async function ready() {
    if (!started || closed) throw new Error("本机数据尚未就绪，请稍后重试");
    await writer.drain();
  }

  function guestFlags(snapshot) {
    const read = key => window.localStorage.getItem("reader:display:" + key);
    snapshot.data.expandMemoryImages = read("memory-image-default-expanded") !== "0";
    snapshot.data.hideShortcutHints = read("hide-shortcuts") === "1";
    return snapshot;
  }

  const local = {
    async finish() {
      await ready();
      while (busy && !closed) await new Promise(resolve => setTimeout(resolve, 50));
      if (closed) return false;
      clearTimeout(timer);
      await flush();
      return !closed && connected && !(await db.syncQueue.count()) && !(await db.studyEvents.count());
    },
    async coachHistory() {
      await ready();
      const events = await db.allEvents();
      if (closed) throw Error("学习会话已结束");
      return { owner, events };
    },
    async stats(year) {
      await ready();
      return localStats(await db.allEvents(), reader.snapshot().viewed, year);
    },
    async snapshot() {
      await ready();
      if (!localOnly) {
        if (connected && navigator.onLine) await pullHistory(db, request);
        else if (!window.confirm("云端暂不可用，本次只导出此设备已保存的记录，可能缺少其他设备的更新。继续导出？")) {
          throw new Error("已取消导出");
        }
      }
      const snapshot = await db.completeSnapshot();
      if (localOnly) guestFlags(snapshot);
      return snapshot;
    },
    async exportBackup() {
      const snapshot = await local.snapshot();
      downloadBackup(snapshot.data, snapshot.studyEvents);
    },
    archive: day => archive(owner, day),
    async points() {
      await ready();
      return db.restorePoints();
    },
    async restore(source) {
      await ready();
      const revision = (await db.header()).revision ?? 0;
      const current = await db.snapshot();
      if (!localOnly && source === "portable") {
        const portable = new LearningDB("portable", undefined, { localOnly: true });
        try {
          const guest = new LocalWriter(portable, window.localStorage);
          await guest.start();
          const snapshot = guestFlags(await portable.completeSnapshot());
          if (!snapshot.studyEvents.length && !diffState(defaultState(), snapshot.data).length) {
            throw new Error("当前网址没有本机记录。跨网址请在旧站导出备份后选择「合并备份」。");
          }
          source = { text: async () => JSON.stringify(snapshot) };
        } finally { portable.close(); }
      }
      const bundle = typeof source === "string"
        ? validateBackup(await db.loadPoint(source), current)
        : await readBackupBundle(source, current);
      if (!localOnly) {
        if (!connected) throw new Error("请等待账号首次同步成功后再合并");
        if (!window.confirm("将备份合并到 " + (email || owner) + "？已有记录和导入原件会保留在本机恢复点。")) return null;
        await ready();
        const merged = await db.mergeBackup(bundle, revision);
        hydrate(merged);
        onStats();
        status("syncing", "正在同步合并的记录…");
        pull = true;
        schedule(0);
        return merged;
      }
      const logMessage = bundle.studyEvents ? "含 " + bundle.studyEvents.length + " 条学习事件。" : "旧版备份将保留本机学习事件。";
      if (!window.confirm("恢复后将替换当前进度、笔记和词书。" + logMessage + "恢复前会保留本机快照。是否继续？")) return null;
      await ready();
      const restored = await db.restoreLocal(bundle, revision);
      hydrate(restored);
      channel?.postMessage("restored");
      onStats();
      schedule();
      return restored;
    },
  };

  const unsubscribe = reader.subscribeEdits(write);
  const online = () => flush(true);
  const offline = () => report(new Error("当前离线"));
  const visible = () => { if (document.visibilityState === "visible") online(); else if (!localOnly) { clearTimeout(timer); flush(); } };
  window.addEventListener("online", online);
  if (!localOnly) window.addEventListener("offline", offline);
  document.addEventListener("visibilitychange", visible);
  flush();
  return {
    local, retry: online, flush: () => flush(), migrateViews,
    close() {
      closed = true;
      clearTimeout(timer);
      clearTimeout(reloadTimer);
      channel?.close();
      requests.abort();
      unsubscribe();
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      document.removeEventListener("visibilitychange", visible);
      writer.drain().finally(() => db.close()).catch(() => {});
    },
  };
}
