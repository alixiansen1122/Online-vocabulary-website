import { useEffect, useState } from "react";
import { useDisplayFlag } from "./shared/useDisplayFlag.js";
import { Sparkles, X, ZoomIn } from "lucide-react";

export default function MemoryImageCard({ word, entry }) {
  const [expanded, toggle] = useDisplayFlag("expand-memory-image");
  const [zoomed, setZoomed] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!zoomed) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setZoomed(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomed]);

  if (!entry?.src || failed) return null;

  return (
    <>
      <div className="reader-memory mt-3 overflow-hidden rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 sm:p-3">
        <div className="flex items-center gap-3">
          {!expanded && <button type="button" aria-label="放大记忆图" className="shrink-0 rounded-lg bg-white" onClick={() => setZoomed(true)}>
            <img className="h-14 w-16 rounded-lg object-cover sm:w-20" src={entry.src} alt="" loading="lazy" onError={() => setFailed(true)} />
          </button>}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-xs font-bold text-orange-700"><Sparkles className="h-3.5 w-3.5" />联想记忆图</div>
            {entry.caption && <p className="mt-1 text-sm font-semibold text-slate-800">{entry.caption}</p>}
          </div>
          <div className="flex shrink-0 flex-col items-center text-xs font-bold text-orange-700 sm:flex-row">
            <button type="button" aria-expanded={expanded} className="min-h-9 px-2" onClick={toggle}>{expanded ? "收起" : "展开"}</button>
            <button type="button" className="inline-flex min-h-9 items-center gap-1 px-2" onClick={() => setZoomed(true)}>
              <ZoomIn className="h-3.5 w-3.5" />查看大图
            </button>
          </div>
        </div>
        {expanded && <button type="button" className="mt-2 block w-full overflow-hidden rounded-lg bg-white" onClick={() => setZoomed(true)}>
          <img src={entry.src} alt={(word?.term || "") + " 联想记忆图"} loading="lazy" onError={() => setFailed(true)} className="max-h-80 w-full object-contain" />
        </button>}
      </div>

      {zoomed && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={() => setZoomed(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${word?.term || ""} 联想记忆大图`}
        >
          <div
            className="relative max-h-[92vh] max-w-5xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl sm:p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="text-base font-bold text-orange-600">{word?.term}</span>
                {entry.caption && (
                  <span className="ml-2 text-sm text-slate-600">{entry.caption}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setZoomed(false)}
                aria-label="关闭大图"
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={entry.src}
              alt={`${word?.term || ""} 联想记忆大图`}
              className="max-h-[80vh] w-full rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
