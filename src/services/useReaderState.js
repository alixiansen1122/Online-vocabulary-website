import { createReaderStore } from "../stores/readerStore.ts";
import { useStore } from "zustand";
import { useCallback, useMemo, useEffect, useRef, useState } from "react";
import { STORAGE_KEY, CLOUD_DIRTY_KEY, loadState, normalizeBackupState, mergeStoredStates } from "./backup.js";

const CLOUD_SYNC_DELAY = 900;

export function useReaderState(initialCurrentUser) {

  const [reader] = useState(() => createReaderStore(loadState()));
  const slices = useStore(reader.store);
  const setStored = reader.update;
  const stored = useMemo(() => ({ ...slices.settings, ...slices.learning }), [slices]);
  const [accountUser, setAccountUser] = useState(initialCurrentUser);
  const [cloudReady, setCloudReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState("loading");
  const [syncMessage, setSyncMessage] = useState("正在读取云端数据…");
  const storedRef = useRef(stored);
  const cloudReadyRef = useRef(false);
  const syncInFlightRef = useRef(false);
  const syncDirtyRef = useRef(false);
  const syncTimerRef = useRef(null);
  const cloudVersionRef = useRef(0);
  const cloudBooksSnapshotRef = useRef("");

  useEffect(() => {
    storedRef.current = stored;
  }, [stored]);

  const flushCloudState = useCallback(async () => {
    if (!cloudReadyRef.current || syncInFlightRef.current || !syncDirtyRef.current) return;
    syncInFlightRef.current = true;
    try {
      while (syncDirtyRef.current) {
        syncDirtyRef.current = false;
        setSyncStatus("syncing");
        setSyncMessage("正在同步到云端…");
        const snapshot = storedRef.current;
        const customBooks = Array.isArray(snapshot.customBooks) ? snapshot.customBooks : [];
        const booksSnapshot = JSON.stringify(customBooks);
        const syncBooks = booksSnapshot !== cloudBooksSnapshotRef.current;
        const stateWithoutBooks = { ...snapshot };
        delete stateWithoutBooks.customBooks;
        const response = await fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            state: stateWithoutBooks,
            customBooks: syncBooks ? customBooks : undefined,
            syncBooks,
            version: cloudVersionRef.current,
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "云端同步失败");
        cloudVersionRef.current = Number(result.version || cloudVersionRef.current + 1);
        if (syncBooks) cloudBooksSnapshotRef.current = booksSnapshot;
      }
      localStorage.removeItem(CLOUD_DIRTY_KEY);
      setSyncStatus("saved");
      setSyncMessage("所有学习数据已保存到云端");
    } catch (error) {
      syncDirtyRef.current = true;
      localStorage.setItem(CLOUD_DIRTY_KEY, "1");
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      setSyncStatus(offline ? "offline" : "error");
      setSyncMessage(offline ? "当前离线，恢复网络后会自动同步" : (error instanceof Error ? error.message : "云端同步失败"));
    } finally {
      syncInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      try {
        const response = await fetch("/api/state", { cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (response.status === 401) {
          window.location.replace("/signin-with-chatgpt?return_to=%2F");
          return;
        }
        if (!response.ok) throw new Error(result.error || "云端数据读取失败");
        if (cancelled) return;

        setAccountUser(result.user || initialCurrentUser);
        cloudVersionRef.current = Number(result.version || 0);
        const localState = storedRef.current;
        const hasUnsyncedLocalChanges = localStorage.getItem(CLOUD_DIRTY_KEY) === "1";
        if (result.hasState && result.state) {
          const cloudState = normalizeBackupState(result.state);
          cloudBooksSnapshotRef.current = JSON.stringify(cloudState.customBooks);
          const nextState = hasUnsyncedLocalChanges ? mergeStoredStates(cloudState, localState) : cloudState;
          storedRef.current = nextState;
          reader.hydrate(nextState);
          syncDirtyRef.current = hasUnsyncedLocalChanges;
        } else {
          syncDirtyRef.current = true;
          setSyncMessage("正在上传本机学习数据…");
        }

        cloudReadyRef.current = true;
        setCloudReady(true);
        if (syncDirtyRef.current) await flushCloudState();
        else {
          setSyncStatus("saved");
          setSyncMessage("云端数据已加载");
        }
      } catch (error) {
        if (cancelled) return;
        cloudReadyRef.current = true;
        setCloudReady(true);
        syncDirtyRef.current = true;
        localStorage.setItem(CLOUD_DIRTY_KEY, "1");
        const offline = typeof navigator !== "undefined" && !navigator.onLine;
        setSyncStatus(offline ? "offline" : "error");
        setSyncMessage(offline ? "当前离线，正在使用本机缓存" : (error instanceof Error ? error.message : "云端数据读取失败"));
      }
    };
    hydrate();
    return () => {
      cancelled = true;
    };
  }, [flushCloudState, initialCurrentUser, reader]);

  useEffect(() => {
    if (!cloudReady) return undefined;
    syncDirtyRef.current = true;
    localStorage.setItem(CLOUD_DIRTY_KEY, "1");
    window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(flushCloudState, CLOUD_SYNC_DELAY);
    return () => window.clearTimeout(syncTimerRef.current);
  }, [cloudReady, flushCloudState, stored]);

  useEffect(() => {
    const retry = () => {
      if (!cloudReadyRef.current) return;
      syncDirtyRef.current = true;
      flushCloudState();
    };
    const markOffline = () => {
      setSyncStatus("offline");
      setSyncMessage("当前离线，恢复网络后会自动同步");
    };
    window.addEventListener("online", retry);
    window.addEventListener("offline", markOffline);
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("offline", markOffline);
    };
  }, [flushCloudState]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [stored]);

  return { stored, setStored, cloudReady, accountUser, syncStatus, syncMessage, flushCloudState };
}
