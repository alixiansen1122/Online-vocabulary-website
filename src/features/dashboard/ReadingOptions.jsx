import { lazy, Suspense, useState } from "react";
import { BACKGROUND_PRESETS } from "../../core/readerSettings.js";

const ImageLibrary = lazy(() => import("../images/ImageLibrary.jsx"));
const scales = [
  ["termScale", "英文单词"], ["meaningScale", "中文释义"], ["exampleScale", "双语例句"],
  ["spellingScale", "拼写字母"], ["artScale", "记忆图大小"],
];

export function ReadingSwitch({ checked, onChange, label }) {
  return <label className="reading-option">{label}
    <input role="switch" type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
  </label>;
}

export function ReadingOptions({ preferences, set, book }) {
  const [opened, open] = useState(false);
  return <>
    <details data-settings="外观与字号 主题 字体 背景 配色 颜色 字号" className="reading-settings">
      <summary>外观与字号</summary>
      <div className="reading-tones">
        {BACKGROUND_PRESETS.map(({ label, value }) => <button key={value} type="button"
          aria-pressed={!preferences.quickTheme && preferences.backgroundColor === value}
          onClick={() => set("backgroundColor", value)}><i style={{ background: value }} />{label}</button>)}
      </div>
      <ReadingSwitch label="单词使用无衬线字体" checked={preferences.plainTerm} onChange={v => set("plainTerm", v)} />
      {scales.map(([key, label]) => <label className="reading-option" key={key}>
        {label}<input type="range" min="80" max="140" step="5" value={preferences[key]} onChange={event => set(key, event.target.valueAsNumber)} />
        <output>{preferences[key]}%</output>
      </label>)}
      <div className="reading-sample"><strong>hydrosphere</strong><span>水圈，水界</span></div>
    </details>
    <details data-settings="学习设置 记忆图管理 离线学习 上传 图片" className="reading-settings" onToggle={event => open(event.currentTarget.open)}>
      <summary>记忆图管理与离线学习</summary>
      {opened && <Suspense fallback={<p>正在读取图册…</p>}><ImageLibrary book={book} accent={preferences.accent} key={book.id} /></Suspense>}
    </details>
  </>;
}
