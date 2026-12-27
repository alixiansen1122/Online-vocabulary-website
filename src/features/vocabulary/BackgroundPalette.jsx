import { useRef, useState } from "react";
import { WallpaperPicker } from "../wallpapers/Wallpaper.jsx";
import { useWallpaper } from "../wallpapers/useLiveWallpaper.js";
import { Plus, X } from "lucide-react";
import { BACKGROUND_PRESETS, readerThemeStyle } from "../../core/readerSettings.js";

function swatchStyle(value) {
  return { backgroundColor: value, color: readerThemeStyle(value)["--reader-text"] };
}

export function BackgroundPalette({ color, savedColors, onChange, onRemove }) {
  const input = useRef(null);
  const wall = useWallpaper();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(null);
  const value = draft ?? color;
  const valid = /^#[0-9A-F]{6}$/.test(value);
  const duplicate = savedColors.includes(value) || BACKGROUND_PRESETS.some(item => item.value === value);

  function reset() {
    setDraft(null);
    setAdding(false);
  }

  function apply(next, save = false) {
    reset();
    wall?.clear();
    onChange(next, save);
  }

  function edit(next) {
    next = next.toUpperCase();
    if (!adding && /^#[0-9A-F]{6}$/.test(next)) apply(next);
    else setDraft(next);
  }

  return (
    <div onKeyDown={event => {
      if (event.key === "Escape" && adding) {
        event.preventDefault();
        reset();
      }
    }}>
      <p className="text-sm font-bold">背景颜色</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {BACKGROUND_PRESETS.map(({ label, value }) => (
          <button key={value} type="button" className="palette-tile" aria-pressed={!wall?.scene && color === value}
            style={swatchStyle(value)} onClick={() => apply(value)}>{label}</button>
        ))}
        <button type="button" className="palette-tile palette-add" title="添加自定义颜色"
          aria-label="添加自定义颜色" aria-expanded={adding} onClick={() => {
            if (adding) return reset();
            setDraft(color);
            setAdding(true);
            input.current.focus();
            input.current.select();
          }}>
          <Plus aria-hidden="true" />
        </button>
      </div>
      <WallpaperPicker />
      <form onSubmit={event => {
        event.preventDefault();
        if (valid && (!adding || !duplicate)) apply(value, adding);
      }}>
        <label className="mt-4 block text-xs font-bold" htmlFor="reader-background-hex">
          {adding ? "添加颜色 · 选色或输入 HEX" : "输入 HEX 色值"}
        </label>
        <div className="mt-2 flex items-center gap-2">
          <input type="color" value={valid ? value : color} onChange={event => edit(event.target.value)}
            className="h-10 w-11 cursor-pointer rounded border bg-transparent p-1" aria-label="选择背景颜色" />
          <input id="reader-background-hex" ref={input} type="text" value={value}
            onChange={event => edit(event.target.value)} onBlur={() => { if (!adding) setDraft(null); }}
            placeholder="#F3E8C8" maxLength={7} spellCheck={false} autoComplete="off"
            aria-invalid={!valid} aria-describedby="reader-background-hint"
            className="min-w-0 flex-1 rounded-lg border px-3 py-2 font-mono text-sm uppercase outline-none focus:border-orange-500" />
        </div>
        <p id="reader-background-hint" className="mt-2 text-xs text-slate-500" aria-live="polite">
          {!valid ? "请输入完整色值，如 #F3E8C8" : adding && duplicate ? "已有此颜色，请选择其他颜色" : "格式示例：#F3E8C8"}
        </p>
        {adding && <div className="mt-3 flex gap-2">
          <button type="button" className="rounded-lg px-4 py-2 font-semibold" onClick={reset}>取消</button>
          <button type="submit" disabled={!valid || duplicate}
            className="flex-1 rounded-lg bg-slate-950 py-2 font-bold text-white disabled:opacity-50">保存并使用</button>
        </div>}
      </form>
      {savedColors.length > 0 && <div className="mt-4">
        <p className="mb-2 text-xs font-bold">我的颜色</p>
        <div className="grid grid-cols-2 gap-2">
          {savedColors.map(item => (
            <div key={item} className="palette-tile palette-saved" style={swatchStyle(item)}>
              <button type="button" aria-pressed={!wall?.scene && color === item} onClick={() => apply(item)}>{item}</button>
              <button type="button" title="从我的颜色移除" aria-label={"移除颜色 " + item}
                onClick={() => onRemove(item)}><X aria-hidden="true" /></button>
            </div>
          ))}
        </div>
      </div>}
    </div>
  );
}
