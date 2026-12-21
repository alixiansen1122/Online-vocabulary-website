import { useEffect, useState } from "react";
import { Maximize, Sparkles, X, ZoomIn } from "lucide-react";

export default function MemoryImageCard({ word, image }) {
  const { entry, expanded, toggle, onError } = image;
  const [zoomed, setZoomed] = useState(false);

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

  if (!entry?.src) return null;

  return (
    <>
      {expanded && (
        <button type="button" aria-label="放大记忆图" className="field-art" onClick={() => setZoomed(true)}>
          <img src={entry.src} alt={(word?.term || "") + " 联想记忆图"} loading="lazy" onError={onError} />
          <Maximize size={16} />
        </button>
      )}
      <div className="reader-memory">
        {!expanded && (
          <button type="button" aria-label="放大记忆图" className="field-thumbnail" onClick={() => setZoomed(true)}>
            <img src={entry.src} alt="" loading="lazy" onError={onError} />
          </button>
        )}
        <strong><Sparkles size={16} />联想记忆图</strong>
        {entry.caption && <p>{entry.caption}</p>}
        <div className="field-art-actions">
          <button type="button" aria-expanded={expanded} onClick={toggle}>{expanded ? "收起" : "展开"}</button>
          <button type="button" onClick={() => setZoomed(true)}><ZoomIn size={15} />查看大图</button>
        </div>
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
