import { lazy } from "react";

// The login entry can outlive a deployment. Offer a fresh page only on explicit
// action, before the study session has mounted, without resetting local storage.
function ReaderUnavailable() {
  return <div className="grid min-h-dvh place-items-center p-6" role="alert">
    <div className="max-w-sm">
      <h1 className="text-xl font-bold">暂时无法打开词书</h1>
      <p className="my-4">请检查网络后重新加载。学习记录会保留在当前设备。</p>
      <button type="button" className="rounded-xl bg-slate-950 px-4 py-3 font-bold text-white" onClick={()=>location.reload()}>重新加载</button>
    </div>
  </div>;
}
export const LazyReader = lazy(() => import("../App.tsx").catch(() => ({default:ReaderUnavailable})));
