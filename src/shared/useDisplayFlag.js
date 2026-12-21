import { useSyncExternalStore } from "react";

// Display preferences are optional. Keep them separate from durable learning records.
const listeners = new Set();
const memory = new Map();

function subscribe(listener) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useDisplayFlag(name, defaultValue = false) {
  const key = "reader:display:" + name;
  function read() {
    if (memory.has(key)) return memory.get(key);
    try {
      const value = localStorage.getItem(key);
      return value === null ? defaultValue : value === "1";
    } catch { return defaultValue; }
  }
  const enabled = useSyncExternalStore(subscribe, read, () => defaultValue);
  function toggle() {
    const next = !read();
    try {
      localStorage.setItem(key, next ? "1" : "0");
      memory.delete(key);
    } catch { memory.set(key, next); }
    for (const listener of listeners) listener();
  }
  return [enabled, toggle];
}
