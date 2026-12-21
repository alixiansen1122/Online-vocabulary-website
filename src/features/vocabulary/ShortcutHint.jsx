import { Keyboard, X } from "lucide-react";
import { shortcutKeyLabel } from "../../core/readerSettings.js";
import { useDisplayFlag } from "../../shared/useDisplayFlag.js";

export function ShortcutHint({ keys }) {
  const [hidden, toggle] = useDisplayFlag("hide-shortcuts");
  const key = action => <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-sans font-bold">{shortcutKeyLabel(keys[action])}</kbd>;
  if (hidden) return (
    <button type="button" aria-label="显示快捷键提示" onClick={toggle} className="absolute bottom-3 right-4 rounded-lg border border-slate-200 bg-white p-2 text-slate-500">
      <Keyboard className="h-4 w-4" />
    </button>
  );
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-slate-100 bg-white px-2 py-1 text-xs text-slate-500">
      <span>{key("previous")} {key("next")} 切词</span>
      <span>{key("meaning")} 释义</span>
      <span>{key("tabPrevious")} {key("tabNext")} 切换标签</span>
      <button type="button" aria-label="隐藏快捷键提示" className="p-2" onClick={toggle}><X className="h-4 w-4" /></button>
    </div>
  );
}
