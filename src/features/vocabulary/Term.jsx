import { splitTerm, morphologySplit } from "../../core/terms.js";

export function SplitTerm({ word, className = "" }) {
  const segments = splitTerm(word);

  return (
    <span className={`inline-flex flex-wrap items-baseline ${className}`}>
      {segments.map((segment, index) => (
        <span key={`${segment}-${index}`} className="inline-flex items-baseline">
          {index > 0 && segment.trim() && segments[index - 1]?.trim() && <span className="px-0.5 text-orange-500">·</span>}
          <span>{segment}</span>
        </span>
      ))}
    </span>
  );
}

export function WordSplits({ word }) {
  const morphs = morphologySplit(word.term);
  const syllables = splitTerm(word)
    .filter((s) => s.trim())
    .join("·");

  return (
    <div className="mt-2 space-y-1 text-xs font-semibold sm:text-sm">
      {morphs && morphs.length > 1 && (
        <div className="flex items-baseline gap-1.5">
          <span className="text-slate-400">构词</span>
          <span className="text-slate-700">{morphs.join("·")}</span>
        </div>
      )}
      <div className="flex items-baseline gap-1.5">
        <span className="text-slate-400">音节</span>
        <span className="text-slate-700">{syllables}</span>
      </div>
    </div>
  );
}
