import { memo, useEffect, useRef, useState } from "react";
import { Hash, ListOrdered, ListPlus, Star, X } from "lucide-react";
import { VOICE_OPTIONS } from "../../core/readerSettings.js";
import { IconButton } from "../../shared/IconButton.jsx";
import { phoneticFor } from "../../core/vocabulary.js";
import { WordSplits } from "./Term.jsx";

function WordRowBase({ onQuick, wordBooks, favoriteTitle, level, word, selected, favorite, meaningsHidden, accent, wordPosition, showWordPosition, onToggleWordPosition, onToggleMeanings, onSelect, onToggleFavorite, onOpenDetail }) {
  const [menu, setMenu] = useState(false);
  const [message, setMessage] = useState("");
  const row = useRef(null);
  const timer = useRef(null);
  const held = useRef(false);
  function cancelPress() { clearTimeout(timer.current); }
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!menu) return;
    function dismiss(event) {
      if (!row.current?.contains(event.target) || event.key === "Escape") setMenu(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [menu]);
  function startPress(event) {
    held.current = false;
    if (event.pointerType === "mouse" || event.target.closest("button") || !event.isPrimary) return;
    cancelPress();
    timer.current = setTimeout(() => {
      held.current = true;
      setMessage("");
      setMenu(true);
    }, 500);
  }
  async function copyTerm() {
    try {
      await navigator.clipboard.writeText(word.term);
      setMessage("已复制");
    } catch { setMessage("复制失败，请手动选择单词"); }
  }

  const showMeaning = selected && !meaningsHidden;
  const voiceLabel = VOICE_OPTIONS[accent]?.label || VOICE_OPTIONS.us.label;

  return (
    <div
      id={`word-row-${word.id}`}
      className={`reader-word-row transition ${selected ? "bg-orange-50" : "bg-white"}`}
      ref={row}
      data-long={selected && word.term.length > 14 ? "extra" : word.term.length > 10 ? "true" : undefined}
      onPointerDown={startPress}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onPointerLeave={cancelPress}
      onContextMenu={event => { if (event.pointerType === "touch") event.preventDefault(); }}
      onClick={() => {
        if (held.current) return;
        if (menu) setMenu(false);
        else onSelect(word.id);
      }}
    >
      <div className="reader-word-content">
        <div className="field-row-title">
          {showWordPosition && wordPosition && <small>{String(wordPosition.wordNumber).padStart(2, "0")}</small>}
          <span className="reader-term"><i className="study-dot" data-level={level} title={level} />{word.term}</span>
          {!selected && favorite && <Star size={16} className="field-star" aria-label="已收藏" />}
          {selected && (
            <div className="reader-word-actions" onClick={event => event.stopPropagation()}>
              <IconButton label={favorite ? "取消收藏" : "收藏到"+favoriteTitle} onClick={() => onToggleFavorite(word.id)}>
                <Star size={17} className={favorite ? "reader-favorite field-star" : ""} />
              </IconButton>
              <IconButton label="单词详情" onClick={() => onOpenDetail(word.id)}><ListPlus size={19} /></IconButton>
            </div>
          )}
        </div>
        {selected && (
          <div className="field-row-info">
            <div className="flex flex-wrap items-center gap-x-2">
              <span>{voiceLabel}</span>
              <span>{phoneticFor(word, accent)}</span>
              <span className="ml-auto">{word.source}</span>
            </div>

            {showMeaning && (
              <button type="button" title="点击隐藏释义" onClick={event => { event.stopPropagation(); onToggleMeanings(); }} className="mt-1 text-left text-sm">
                {word.pos} {word.meaning}
              </button>
            )}
            <details key={word.id} className="leaf-splits" onClick={e=>e.stopPropagation()}>
              <summary>构词与位置</summary>
              <WordSplits word={word} />
            <button
              type="button"
              aria-label={showWordPosition ? "隐藏章节和单词序号" : "显示章节和单词序号"}
              title={showWordPosition ? "隐藏章节和单词序号" : "显示章节和单词序号"}
              className="flex items-center gap-2"
              onClick={event => { event.stopPropagation(); onToggleWordPosition(); }}
            >
              {showWordPosition && wordPosition ? (
                <><ListOrdered size={15} />第{wordPosition.chapterNumber}章 · 第{wordPosition.wordNumber}/{wordPosition.chapterTotal}词</>
              ) : <><Hash size={15} />显示序号</>}
            </button>
            </details>
          </div>
        )}
        {menu && (
          <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-3 text-sm font-bold text-slate-700" onClick={event => event.stopPropagation()}>
            <button type="button" className="min-h-11" onClick={copyTerm}>复制单词</button>
            <button type="button" className="min-h-11 text-orange-700" onClick={() => { onToggleFavorite(word.id); setMenu(false); }}>{favorite ? "取消收藏" : "加入"+favoriteTitle}</button>
            <button type="button" onClick={()=>{setMenu(false);onQuick(word.id,"note");}}>记笔记</button>
            {import.meta.env.VITE_READER_COACH==="true"&&<button type="button" onClick={()=>{setMenu(false);onQuick(word.id,"ai");}}>AI 解析</button>}
            <button type="button" aria-label="关闭快捷操作" className="ml-auto p-2" onClick={() => setMenu(false)}><X className="h-4 w-4" /></button>
            <select className="notebook-target" aria-label="选择生词本" value="" onChange={event => {
              const target = wordBooks.find(b=>b.id===event.target.value);
              if (!target) return;
              onToggleFavorite(word.id,target.id,true);
              setMessage("已加入「"+target.title+"」");
            }}>
              <option value="" disabled>加入其他词书…</option>
              {wordBooks?.map(book=><option key={book.id} value={book.id}>{book.title}</option>)}
            </select>
            {message && <span role="status" className="pb-2">{message}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export const WordRow = memo(
  WordRowBase,
  (previous, next) =>
    previous.wordBooks === next.wordBooks &&
    previous.favoriteTitle === next.favoriteTitle &&
    previous.level === next.level &&
    previous.word === next.word &&
    previous.selected === next.selected &&
    previous.favorite === next.favorite &&
    previous.meaningsHidden === next.meaningsHidden &&
    previous.accent === next.accent &&
    previous.wordPosition === next.wordPosition &&
    previous.showWordPosition === next.showWordPosition &&
    previous.onToggleWordPosition === next.onToggleWordPosition &&
    previous.onToggleMeanings === next.onToggleMeanings &&
    previous.onSelect === next.onSelect &&
    previous.onToggleFavorite === next.onToggleFavorite &&
    previous.onOpenDetail === next.onOpenDetail
);
