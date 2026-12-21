import { useEffect, useState } from "react";

// Each successful import stays available for the lifetime of the page. Failed
// requests can be retried without invalidating the reader or any unsaved edits.
export function optionalModule(load) {
  let value, request;
  const preload = () => {
    request ??= load().then(module => { value = module.default; }).catch(() => { request = null; });
    return request;
  };

  function OptionalModule({ children, fallback = null, offline = fallback }) {
    const [status, setStatus] = useState(value ? "ready" : "loading");
    useEffect(() => {
      if (status === "ready") return;
      let active = true;
      if (status !== "failed") preload().then(() => {
        if (active) setStatus(value ? "ready" : "failed");
      });
      const retry = () => { if (status === "failed") setStatus("retrying"); };
      window.addEventListener("online", retry);
      return () => { active = false; window.removeEventListener("online", retry); };
    }, [status]);
    if (value) return children(value);
    if (status === "loading") return fallback;
    return (
      <>
        {offline}
        {status === "failed" && (
          <button type="button" className="mt-2 text-sm text-slate-500" onClick={() => setStatus("retrying")}>资料加载失败，点击重试</button>
        )}
      </>
    );
  }
  OptionalModule.preload = preload;
  return OptionalModule;
}
