import { useMemo, useState } from "react";
import { BookmarkPlus, CalendarPlus, Save, Trash2 } from "lucide-react";
import { InteractiveText } from "./InteractiveText.jsx";
import { levelOf, passageWords, shuffle } from "./learning.js";

const MAX_SAVED = 10;

function storageKey(owner) {
  return `reader:passages:v1:${owner || "local"}`;
}

function loadPassages(owner) {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(owner)) || "[]");
    if (Array.isArray(raw)) return raw.filter((item) => item && typeof item.id === "string" && typeof item.text === "string").slice(0, MAX_SAVED);
  } catch { /* ignore */ }
  return [];
}

function savePassages(owner, list) {
  try {
    localStorage.setItem(storageKey(owner), JSON.stringify(list.slice(0, MAX_SAVED)));
  } catch { /* ignore */ }
}

export function ReadingLab({ owner, lexicon, learning, stored, begin, onEnrollWords, onFavoriteWords }) {
  const [text, write] = useState("");
  const [title, setTitle] = useState("");
  const [saved, setSaved] = useState(() => loadPassages(owner));
  const [notice, setNotice] = useState("");

  const matched = useMemo(() => passageWords(lexicon, text), [lexicon, text]);
  const freshWords = useMemo(() => matched.filter((w) => levelOf(stored, w.id) === 0), [matched, stored]);
  const unenrolledFresh = useMemo(() => freshWords.filter((w) => !stored.cards?.[w.id]), [freshWords, stored.cards]);

  function handleSave() {
    const body = text.trim();
    if (!body) return;
    const autoTitle = title.trim() || body.split(/\r?\n/)[0].trim().slice(0, 28) || "未命名文章";
    const entry = { id: crypto.randomUUID(), title: autoTitle, text: body, savedAt: Date.now() };
    const next = [entry, ...saved.filter((item) => item.text !== body)].slice(0, MAX_SAVED);
    setSaved(next);
    savePassages(owner, next);
    setTitle("");
    setNotice(`已保存「${autoTitle}」到本机（最多保留 ${MAX_SAVED} 篇）。`);
  }

  function handleDelete(id) {
    const next = saved.filter((item) => item.id !== id);
    setSaved(next);
    savePassages(owner, next);
  }

  return (
    <section>
      <h2>篇章阅读</h2>
      <p>粘贴剑雅阅读/外刊文章或导入 TXT。绿色标出已学词，橙色标出未学词；点词或选中短语查看词库释义，双击复制。支持保存最近 {MAX_SAVED} 篇精读文章，并一键把本文生词加入艾宾浩斯计划。</p>

      <div className="studio-row">
        <input
          type="file"
          accept=".txt,text/plain"
          onChange={async (e) => {
            const f = e.target.files[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > 160000) { window.alert("文件过长，请分段导入，每段最多 4 万字符。"); return; }
            const source = await f.text();
            if (source.length > 40000) { window.alert("文章超过 4 万字符，请分段导入。"); return; }
            write(source);
            setTitle(f.name.replace(/\.txt$/i, "").slice(0, 28));
            setNotice("");
          }}
        />
        <input
          aria-label="文章标题"
          maxLength={40}
          placeholder="文章标题（可选，用于本机保存）"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <button type="button" disabled={!text.trim()} onClick={handleSave}>
          <Save size={15} /> 保存到本机
        </button>
      </div>

      {saved.length > 0 && (
        <details open>
          <summary>本机已保存文章 · {saved.length} / {MAX_SAVED} 篇</summary>
          <div className="studio-row" style={{ marginTop: ".5rem" }}>
            {saved.map((item) => (
              <span key={item.id} className="studio-row" style={{ marginBlock: 0, gap: ".25rem" }}>
                <button
                  type="button"
                  onClick={() => { write(item.text); setTitle(item.title); setNotice(`已载入「${item.title}」`); }}
                >
                  {item.title}
                </button>
                <button
                  type="button"
                  aria-label={`删除 ${item.title}`}
                  onClick={() => handleDelete(item.id)}
                  style={{ paddingInline: ".45rem" }}
                >
                  <Trash2 size={14} />
                </button>
              </span>
            ))}
          </div>
        </details>
      )}

      <textarea
        maxLength={40000}
        value={text}
        placeholder="Paste your IELTS passage or article here…"
        onChange={(e) => { write(e.target.value); setNotice(""); }}
      />

      <div className="studio-row">
        <span>匹配 <b>{matched.length}</b> 词（已学 {matched.length - freshWords.length} · 橙色未学 {freshWords.length}）</span>
        <button type="button" disabled={!matched.length} onClick={() => begin(shuffle(matched).slice(0, 10), true)}>
          阅读测验
        </button>
        {unenrolledFresh.length > 0 && onEnrollWords && (
          <button
            type="button"
            className="primary"
            onClick={() => {
              const count = onEnrollWords(unenrolledFresh.map((w) => w.id));
              setNotice(`已将本文 ${count} 个未学词加入明日艾宾浩斯首轮复习！`);
            }}
          >
            <CalendarPlus size={15} /> 未学词加入艾宾浩斯 ({unenrolledFresh.length})
          </button>
        )}
        {freshWords.length > 0 && onFavoriteWords && (
          <button
            type="button"
            onClick={() => {
              const count = onFavoriteWords(freshWords.map((w) => w.id));
              setNotice(count ? `已将 ${count} 个未学词加入生词本！` : "本文未学词均已在生词本中。");
            }}
          >
            <BookmarkPlus size={15} /> 未学词加入生词本 ({freshWords.length})
          </button>
        )}
      </div>

      {notice && <p role="status">{notice}</p>}
      <InteractiveText text={text} learning={learning} reading />
    </section>
  );
}
