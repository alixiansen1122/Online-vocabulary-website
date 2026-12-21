import { memo } from "react";
import { Eye, EyeOff, ListPlus, Star } from "lucide-react";
import { VOICE_OPTIONS } from "../../core/readerSettings.js";
import { IconButton } from "../../shared/IconButton.jsx";
import { phoneticFor } from "../../core/vocabulary.js";
import { WordSplits } from "./Term.jsx";

function WordRowBase({ word, selected, favorite, meaningsHidden, accent, wordPosition, showWordPosition, onToggleWordPosition, onSelect, onToggleFavorite, onOpenDetail }) {
  const showMeaning = selected && !meaningsHidden;
  const voiceLabel = VOICE_OPTIONS[accent]?.label || VOICE_OPTIONS.us.label;

  return (
    <div
      id={`word-row-${word.id}`}
      className={`reader-word-row border-b border-slate-100 px-4 transition sm:px-5 ${selected ? "bg-orange-50" : "bg-white"}`}
      onClick={() => onSelect(word.id)}
    >
      <div className="min-h-14 py-3 sm:min-h-16 sm:py-4">
        <div className="flex items-start gap-2.5 sm:gap-3">
          <div className="min-w-0 flex-1">
            {selected ? (
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-2xl font-bold leading-none text-orange-600 sm:text-3xl">{word.term}</span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 sm:text-xs">
                    {word.source}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500 sm:text-xs">
                    {voiceLabel}
                  </span>
                  {phoneticFor(word, accent) && <span className="text-xs font-semibold text-slate-500 sm:text-sm">{phoneticFor(word, accent)}</span>}
                </div>
                <WordSplits word={word} />
              </div>
            ) : (
              <div className="text-base font-bold text-slate-950 sm:text-xl">{word.term}</div>
            )}
            {showMeaning && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm leading-6 text-slate-800 sm:gap-2 sm:text-base">
                <span>{word.pos}</span>
                <span>{word.meaning}</span>
              </div>
            )}
          </div>

          {selected && (
            <div className="reader-word-actions mt-1 flex items-center gap-1" onClick={(event) => event.stopPropagation()}>
              {showWordPosition && wordPosition && (
                <span className="mr-1 max-w-24 text-right text-[10px] leading-4 text-slate-500 sm:max-w-none sm:whitespace-nowrap sm:text-xs">
                  <span>第{wordPosition.chapterNumber}章</span>
                  <span className="hidden sm:inline"> · </span>
                  <span className="block sm:inline">第{wordPosition.wordNumber}/{wordPosition.chapterTotal}词</span>
                </span>
              )}
              <IconButton
                label={showWordPosition ? "隐藏章节和单词序号" : "显示章节和单词序号"}
                onClick={onToggleWordPosition}
                className="text-slate-500"
              >
                {showWordPosition ? <Eye className="h-5 w-5 sm:h-6 sm:w-6" /> : <EyeOff className="h-5 w-5 sm:h-6 sm:w-6" />}
              </IconButton>
              <IconButton
                label={favorite ? "取消收藏" : "收藏到生词本"}
                className={favorite ? "text-orange-500" : "text-slate-500"}
                onClick={() => onToggleFavorite(word.id)}
              >
                <Star className={`h-5 w-5 sm:h-6 sm:w-6 ${favorite ? "fill-orange-400" : ""}`} />
              </IconButton>
              <IconButton label="单词详情" className="text-slate-500" onClick={() => onOpenDetail(word.id)}>
                <ListPlus className="h-5 w-5 sm:h-6 sm:w-6" />
              </IconButton>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const WordRow = memo(
  WordRowBase,
  (previous, next) =>
    previous.word === next.word &&
    previous.selected === next.selected &&
    previous.favorite === next.favorite &&
    previous.meaningsHidden === next.meaningsHidden &&
    previous.accent === next.accent &&
    previous.wordPosition === next.wordPosition &&
    previous.showWordPosition === next.showWordPosition &&
    previous.onToggleWordPosition === next.onToggleWordPosition &&
    previous.onSelect === next.onSelect &&
    previous.onToggleFavorite === next.onToggleFavorite &&
    previous.onOpenDetail === next.onOpenDetail
);
