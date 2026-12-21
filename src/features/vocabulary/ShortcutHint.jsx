import { Keyboard, X } from "lucide-react";
import { shortcutKeyLabel } from "../../core/readerSettings.js";
import { useDisplayFlag } from "../../shared/useDisplayFlag.js";

export function ShortcutHint({ keys, memoryImage, nextBook, onSwitchBook, preference }) {
  const localFlag = useDisplayFlag("hide-shortcuts");
  const [hidden, toggle] = preference ?? localFlag;
  const imageLabel = memoryImage.expanded ? "收起记忆图" : "展开记忆图";
  const imageHint = !memoryImage.entry ? "当前单词没有记忆图" : !memoryImage.toggle ? "显示释义后可切换记忆图" : imageLabel;
  const key = action => <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-sans font-bold">{shortcutKeyLabel(keys[action])}</kbd>;
  if (hidden) return (
    <button type="button" aria-label="显示快捷键提示" onClick={toggle} className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500">
      <Keyboard className="h-4 w-4" />
    </button>
  );
  return (
    <div className="field-shortcuts flex flex-wrap items-center justify-center gap-x-3 text-xs text-slate-500">
      <span>{key("previous")} {key("next")} 切词</span>
      <span>{key("meaning")} 释义</span>
      <span>{key("tabPrevious")} {key("tabNext")} 切换标签</span>
      <button
        type="button"
        aria-label={memoryImage.toggle ? imageLabel : imageHint}
        aria-expanded={memoryImage.toggle ? memoryImage.expanded : undefined}
        disabled={!memoryImage.toggle}
        title={imageHint}
        onClick={memoryImage.toggle}
        className="min-h-8 rounded-md px-1.5 font-semibold text-orange-700 hover:bg-orange-50 disabled:cursor-default disabled:text-slate-400 disabled:opacity-70"
      >
        {key("memoryImage")} {memoryImage.toggle ? imageLabel : "记忆图"}
      </button>
      <button
        type="button"
        title={`切换到「${nextBook.title}」`}
        aria-label={`切换到${nextBook.title}`}
        className="min-h-8 rounded-md px-1 hover:bg-orange-50"
        onClick={onSwitchBook}
      >
        {key("switchBook")} 切书
      </button>
      <button type="button" aria-label="隐藏快捷键提示" className="p-2" onClick={toggle}><X className="h-4 w-4" /></button>
    </div>
  );
}
