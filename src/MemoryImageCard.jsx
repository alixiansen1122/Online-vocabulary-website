import { useEffect, useState } from "react";
import { Sparkles, X, ZoomIn } from "lucide-react";

export default function MemoryImageCard({ word, entry }) {
  const [zoomed, setZoomed] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setZoomed(false);
    setFailed(false);
  }, [entry?.src, word?.id]);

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
      <div className="mt-4 overflow-hidden rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 sm:mt-5 sm:p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700">
              <Sparkles className="h-3.5 w-3.5" />
              联想记忆图
            </span>
            {entry.caption && (
              <span className="text-sm font-semibold text-slate-800">{entry.caption}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-orange-700/80 transition hover:bg-orange-100/70 hover:text-orange-800"
          >
            <ZoomIn className="h-3.5 w-3.5" />
            查看大图
          </button>
        </div>

        <button
          type="button"
          onClick={() => setZoomed(true)}
          className="group relative block w-full overflow-hidden rounded-lg border border-amber-200/70 bg-white/80 text-left focus:outline-none focus:ring-2 focus:ring-orange-400"
        >
          <img
            src={entry.src}
            alt={`${word?.term || ""} 联想记忆图`}
            loading="lazy"
            onError={() => setFailed(true)}
            className="max-h-80 w-full object-contain transition duration-200 group-hover:scale-[1.01]"
          />
        </button>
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
