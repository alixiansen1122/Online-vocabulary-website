import { useEffect, useRef, useState } from "react";
import { Pencil, Plus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { createImageryEntry } from "./imagery.js";

export default function WordImageryCard({ word, entry, preset, isCustom, onSave }) {
  const [editing, setEditing] = useState(false);
  const [core, setCore] = useState("");
  const [detail, setDetail] = useState("");
  const coreInputRef = useRef(null);

  useEffect(() => {
    setEditing(false);
  }, [word?.id]);

  useEffect(() => {
    if (editing) {
      coreInputRef.current?.focus();
    }
  }, [editing]);

  if (!word) return null;

  const startEditing = () => {
    setCore(entry?.core || "");
    setDetail(entry?.detail || "");
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
  };

  const handleSave = () => {
    const next = createImageryEntry(core, detail);
    if (!next) {
      if (isCustom) onSave(null);
      setEditing(false);
      return;
    }
    onSave(next);
    setEditing(false);
  };

  const handleReset = () => {
    onSave(null);
    setEditing(false);
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      cancelEditing();
    } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      handleSave();
    }
  };

  if (editing) {
    const canSave = Boolean(core.trim() || detail.trim());
    return (
      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:mt-4 sm:p-4" onKeyDown={handleKeyDown}>
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-600 sm:text-sm">
            <Sparkles className="h-4 w-4" />
            <span>编辑象意 · {word.term}</span>
          </div>
          <span className="text-[11px] text-slate-400">Ctrl+Enter 保存 · Esc 取消</span>
        </div>

        <div className="mt-2.5 space-y-2.5">
          <div>
            <label htmlFor={`imagery-core-${word.id}`} className="block text-xs font-semibold text-slate-600">
              核心象意（一句话画面 / 本义）
            </label>
            <input
              id={`imagery-core-${word.id}`}
              ref={coreInputRef}
              type="text"
              value={core}
              maxLength={240}
              onChange={(event) => setCore(event.target.value)}
              placeholder="例如：用手（hand）抓握、掌控"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-950 outline-none focus:border-orange-400"
            />
          </div>

          <div>
            <label htmlFor={`imagery-detail-${word.id}`} className="block text-xs font-semibold text-slate-600">
              义项延伸（选填）
            </label>
            <textarea
              id={`imagery-detail-${word.id}`}
              rows={2}
              value={detail}
              maxLength={1000}
              onChange={(event) => setDetail(event.target.value)}
              placeholder="选填：如何从核心象意延伸到各个中文义项…"
              className="mt-1 w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm leading-6 text-slate-950 outline-none focus:border-orange-400"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            {isCustom && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
              >
                {preset ? <RotateCcw className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                <span>{preset ? "恢复默认象意" : "清空象意"}</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cancelEditing}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave && !isCustom}
              className="rounded-lg bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-orange-600 disabled:opacity-40"
            >
              保存象意
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!entry) {
    return (
      <div className="mt-3 sm:mt-4">
        <button
          type="button"
          onClick={startEditing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-500 transition hover:border-orange-400 hover:text-orange-600 sm:text-sm"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>添加象意</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-orange-50 px-3.5 py-2.5 sm:mt-4 sm:px-4 sm:py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded bg-orange-500/15 px-1.5 py-0.5 text-[11px] font-bold text-orange-600">
              <Sparkles className="h-3 w-3" />
              <span>象意</span>
            </span>
            {isCustom && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">
                自定义
              </span>
            )}
            {entry.core && (
              <span className="text-sm font-semibold leading-6 text-slate-950 sm:text-base">
                {entry.core}
              </span>
            )}
          </div>
          {entry.detail && (
            <p className="mt-1 whitespace-pre-line text-xs leading-5 text-slate-600 sm:text-sm sm:leading-6">
              {entry.detail}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isCustom && preset && (
            <button
              type="button"
              onClick={handleReset}
              title="恢复默认象意"
              aria-label="恢复默认象意"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-white/60 hover:text-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={startEditing}
            title="编辑象意"
            aria-label="编辑象意"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-white/60 hover:text-orange-600"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
