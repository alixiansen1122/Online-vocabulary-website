export const DEFAULT_SENTENCE_RATE = 1;
export const DEFAULT_BACKGROUND_COLOR = "#FFFDF7";
export const NIGHT_BACKGROUND_COLOR = "#182725";
export const BACKGROUND_PRESETS = [
  { label: "自然", value: DEFAULT_BACKGROUND_COLOR },
  { label: "夜林", value: NIGHT_BACKGROUND_COLOR },
  { label: "纯白", value: "#FFFFFF" },
  { label: "黑灰", value: "#24272B" },
  { label: "雾蓝", value: "#EDF3F8" },
  { label: "鼠尾草", value: "#E8EFE5" },
  { label: "墨黑", value: "#101214" },
  { label: "纸质黄", value: "#F3E8C8" },
];
export function normalizeSavedColors(colors) {
  if (!Array.isArray(colors)) return [];
  const presets = new Set(BACKGROUND_PRESETS.map(item => item.value));
  return [...new Set(colors.map(normalizeBackgroundColor).filter(value => !presets.has(value)))];
}

export const MIN_SENTENCE_RATE = 0.6;
export const MAX_SENTENCE_RATE = 1.6;
export const DEFAULT_SHORTCUT_KEYS = Object.freeze({
  previous: "ArrowUp",
  next: "ArrowDown",
  tabPrevious: "ArrowLeft",
  tabNext: "ArrowRight",
  spellingMode: "_",
  favorite: "/",
  meaning: " ",
  examplePrevious: "<",
  exampleNext: ">",
  exampleRepeat: "?",
  memoryImage: "=",
  switchBook: "]",
  focus: "F2", hint: "F4",
});
export const SHORTCUT_ACTIONS = [
  { id: "previous", label: "上一个单词", description: "向上切换" },
  { id: "next", label: "下一个单词", description: "向下切换" },
  { id: "tabPrevious", label: "上一个扩展页", description: "向左切换例句、派生等页面" },
  { id: "tabNext", label: "下一个扩展页", description: "向右切换例句、派生等页面" },
  { id: "focus", label: "专注模式", description: "收起或还原侧栏与工具" },
  { id: "hint", label: "下一条提示", description: "依次查看构词、记忆图、例句和释义" },
  { id: "switchBook", label: "快速切换词书", description: "在当前词书与指定词书之间往返，保留各自的位置" },
  { id: "spellingMode", label: "切换拼写分隔", description: "同步切换单词标题和拼写区的音节分隔" },
  { id: "favorite", label: "收藏 / 取消收藏", description: "切换当前单词收藏状态" },
  { id: "meaning", label: "显示 / 隐藏释义", description: "切换当前单词中文意思" },
  { id: "memoryImage", label: "展开 / 收起记忆图", description: "切换当前单词的联想记忆图" },
  { id: "examplePrevious", label: "朗读上一个例句", description: "首条例句向前循环到最后一条" },
  { id: "exampleNext", label: "朗读下一个例句", description: "首次按键从第一条例句开始" },
  { id: "exampleRepeat", label: "重复当前例句", description: "尚未播放时从第一条例句开始" },
];
export const BLOCKED_SHORTCUT_KEYS = new Set(["Control", "Shift", "Alt", "Meta", "OS", "CapsLock", "Tab", "Escape"]);

export function canonicalShortcutKey(value) {
  const key = String(value || "");
  if (key === "Spacebar") return " ";
  if (key === "-") return "_";
  if (key === "】") return "]";
  if (key === "《") return "<";
  if (key === "》") return ">";
  if (key === "？") return "?";
  if (key === "、") return "/";
  return key.length === 1 ? key.toLowerCase() : key;
}

export function normalizeSentenceRate(value) {
  const rate = Number(value);
  if (!Number.isFinite(rate)) return DEFAULT_SENTENCE_RATE;
  return Math.round(Math.min(MAX_SENTENCE_RATE, Math.max(MIN_SENTENCE_RATE, rate)) * 10) / 10;
}

export function normalizeBackgroundColor(value) {
  const color = String(value || "").trim().toUpperCase();
  return /^#[0-9A-F]{6}$/.test(color) ? color : DEFAULT_BACKGROUND_COLOR;
}

// Use linear sRGB so saturated custom colors get a legible foreground too.
function relativeLuminance(hex) {
  const [r, g, b] = [1, 3, 5].map(start => {
    const c = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function readerThemeStyle(backgroundColor) {
  const color = normalizeBackgroundColor(backgroundColor);
  const lightness = relativeLuminance(color) + 0.05;
  const dark = 1.05 / lightness > lightness / 0.05;
  const readable = (foreground, fallback) => {
    const ink = relativeLuminance(foreground) + 0.05;
    return Math.max(lightness / ink, ink / lightness) >= 4.5 ? foreground : fallback;
  };
  const text = dark ? readable("#F4F2DE", "#FFFFFF") : readable("#1D3833", "#000000");
  const muted = readable(dark ? "#AFC2B7" : "#596C63", text);
  // On mid-tones, shade controls away from the text instead of reducing contrast.
  const surfaceShade = muted === text ? (dark ? "#000000" : "#FFFFFF") : text;
  const accent = ({ "#F3E8C8": "#594A30", "#EDF3F8": "#355D7A", "#E8EFE5": "#385D45", "#101214": "#D8DFE5" })[color];
  return {
    "--active": accent || (dark ? "#A3D1B8" : "#235444"),
    colorScheme: dark ? "dark" : "light",
    "--reader-bg": color,
    "--surface-shade": surfaceShade,
    "--reader-text": text,
    "--reader-muted": muted,
    "--reader-faint": readable(dark ? "#ACC0B4" : "#627369", muted),
    "--pine": accent || readable(dark ? "#ACDBC4" : "#235C4E", text),
    "--amber": readable(dark ? "#FFAD76" : "#A74721", text),
  };
}

export function normalizeShortcutKey(value, fallback) {
  const key = canonicalShortcutKey(value);
  if (!key || BLOCKED_SHORTCUT_KEYS.has(key)) return fallback;
  return key;
}

export function isLegacyDefaultFavoriteShortcut(source) {
  return (
    canonicalShortcutKey(source.favorite) === "f" &&
    (!source.previous || canonicalShortcutKey(source.previous) === "ArrowUp") &&
    (!source.next || canonicalShortcutKey(source.next) === "ArrowDown") &&
    (!source.tabPrevious || canonicalShortcutKey(source.tabPrevious) === "ArrowLeft") &&
    (!source.tabNext || canonicalShortcutKey(source.tabNext) === "ArrowRight") &&
    (!source.spellingMode || canonicalShortcutKey(source.spellingMode) === "_") &&
    (!source.meaning || canonicalShortcutKey(source.meaning) === " ")
  );
}

export function normalizeShortcutKeys(value) {
  const rawSource = isRecord(value) ? value : {};
  const source = isLegacyDefaultFavoriteShortcut(rawSource)
    ? { ...rawSource, favorite: DEFAULT_SHORTCUT_KEYS.favorite }
    : rawSource;
  const normalized = {
    previous: normalizeShortcutKey(source.previous, DEFAULT_SHORTCUT_KEYS.previous),
    next: normalizeShortcutKey(source.next, DEFAULT_SHORTCUT_KEYS.next),
    tabPrevious: normalizeShortcutKey(source.tabPrevious, DEFAULT_SHORTCUT_KEYS.tabPrevious),
    tabNext: normalizeShortcutKey(source.tabNext, DEFAULT_SHORTCUT_KEYS.tabNext),
    spellingMode: normalizeShortcutKey(source.spellingMode, DEFAULT_SHORTCUT_KEYS.spellingMode),
    favorite: normalizeShortcutKey(source.favorite, DEFAULT_SHORTCUT_KEYS.favorite),
    meaning: normalizeShortcutKey(source.meaning, DEFAULT_SHORTCUT_KEYS.meaning),
    examplePrevious: normalizeShortcutKey(source.examplePrevious, DEFAULT_SHORTCUT_KEYS.examplePrevious),
    exampleNext: normalizeShortcutKey(source.exampleNext, DEFAULT_SHORTCUT_KEYS.exampleNext),
    exampleRepeat: normalizeShortcutKey(source.exampleRepeat, DEFAULT_SHORTCUT_KEYS.exampleRepeat),
    memoryImage: normalizeShortcutKey(source.memoryImage, DEFAULT_SHORTCUT_KEYS.memoryImage),
    focus: normalizeShortcutKey(source.focus, DEFAULT_SHORTCUT_KEYS.focus),
    hint: normalizeShortcutKey(source.hint, DEFAULT_SHORTCUT_KEYS.hint),
    switchBook: normalizeShortcutKey(source.switchBook, DEFAULT_SHORTCUT_KEYS.switchBook),
  };
  const fallbackKeys = {
    meaning: [DEFAULT_SHORTCUT_KEYS.meaning, "="],
    tabPrevious: [DEFAULT_SHORTCUT_KEYS.tabPrevious, "["],
    tabNext: [DEFAULT_SHORTCUT_KEYS.tabNext, "]"],
    spellingMode: [DEFAULT_SHORTCUT_KEYS.spellingMode, "Enter"],
    previous: [DEFAULT_SHORTCUT_KEYS.previous, "PageUp"],
    next: [DEFAULT_SHORTCUT_KEYS.next, "PageDown"],
    favorite: [DEFAULT_SHORTCUT_KEYS.favorite, "'"],
    examplePrevious: [DEFAULT_SHORTCUT_KEYS.examplePrevious, "{"],
    exampleNext: [DEFAULT_SHORTCUT_KEYS.exampleNext, "}"],
    exampleRepeat: [DEFAULT_SHORTCUT_KEYS.exampleRepeat, ";"],
    // Resolve newer actions last so existing custom shortcuts take priority.
    memoryImage: [DEFAULT_SHORTCUT_KEYS.memoryImage, "]", "[", ";", "1", "2", "3", "4", "5", "6", "7"],
    switchBook: [DEFAULT_SHORTCUT_KEYS.switchBook, "[", ";", "1", "2", "3", "4", "5", "6", "7", "8", "9"],
  };
  for (const key of ["focus", "hint"]) fallbackKeys[key] = [DEFAULT_SHORTCUT_KEYS[key], ..."1234567890;[]/.,"];
  const usedKeys = new Set();
  for (const actionId of Object.keys(fallbackKeys)) {
    if (usedKeys.has(normalized[actionId])) {
      normalized[actionId] = fallbackKeys[actionId].find((key) => !usedKeys.has(key)) || fallbackKeys[actionId][0];
    }
    usedKeys.add(normalized[actionId]);
  }
  return normalized;
}

export function shortcutKeyLabel(value) {
  const labels = {
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    " ": "空格",
    Enter: "回车",
    Backspace: "退格",
    Delete: "删除",
    "<": "《",
    ">": "》",
    "?": "?",
  };
  const key = canonicalShortcutKey(value);
  return labels[key] || (key.length === 1 ? key.toUpperCase() : key);
}

export const VOICE_OPTIONS = {
  us: { label: "\u7f8e", lang: "en-US" },
  uk: { label: "\u82f1", lang: "en-GB" },
};

export function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
