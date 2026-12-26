import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "zustand";
import { createReaderStore } from "../stores/readerStore.ts";
import { blankState } from "./database.ts";
import { readerSession } from "./readerSession.js";

export function useReaderState(accountUser) {
  const [reader] = useState(() => createReaderStore(blankState()));
  const slices = useStore(reader.store);
  const stored = useMemo(() => ({ ...slices.settings, ...slices.learning }), [slices]);
  const [cloudReady, setReady] = useState(false);
  const [statsRevision, setRevision] = useState(0);
  const localOnly = accountUser?.localOnly === true;
  const [sync, setSync] = useState({ syncStatus: "loading", syncMessage: localOnly ? "正在读取本机数据…" : "正在读取云端数据…" });
  const session = useRef(null);
  const owner = accountUser?.userId || "portable";

  const transport = accountUser?.transport;
  const email = accountUser?.email || accountUser?.displayName;
  useEffect(() => {
    session.current = readerSession({
      owner, reader, localOnly, transport, email,
      status: (syncStatus, syncMessage) => setSync({ syncStatus, syncMessage }),
      onStats: () => setRevision(value => value + 1),
      onReady: () => setReady(true),
    });
    return () => session.current.close();
  }, [reader, owner, localOnly, transport, email]);

  const invoke = useCallback(async (name, ...args) => {
    const api = session.current?.local;
    if (!api) throw new Error("本机数据尚未就绪");
    return api[name](...args);
  }, []);
  const local = useMemo(() => ({
    cloud: !localOnly,
    finish: () => invoke("finish"),
    coachHistory: () => invoke("coachHistory"),
    stats: year => invoke("stats", year),
    archive: day => invoke('archive', day),
    points: () => invoke("points"),
    restore: source => invoke("restore", source),
    snapshot: () => invoke("snapshot"),
    exportBackup: () => invoke("exportBackup"),
  }), [invoke, localOnly]);
  const flushCloudState = useCallback(() => session.current?.retry(), []);
  const flushStudyEvents = useCallback(() => session.current?.flush(), []);
  const migrateViews = useCallback(createEvents => session.current?.migrateViews(createEvents), []);
  return {
    local, stored, setStored: reader.update, accountUser, cloudReady, ...sync, flushCloudState,
    statsRevision, flushStudyEvents, migrateViews,
  };
}
