import { splitTerm, morphologySplit } from "../../core/terms.js";

export function SplitTerm({ groups }) {
  return groups.map((group, index) => group.type === "separator" && group.text === "·"
    ? <span key={index} className="field-term-divider">·<wbr /></span>
    : group.text
  );
}

export function WordSplits({ word }) {
  const morphs = morphologySplit(word.term);
  const syllables = splitTerm(word)
    .filter((s) => s.trim())
    .join("·");

  return (
    <div className="mt-2 space-y-1 text-xs font-semibold sm:text-sm">
      {morphs && morphs.length > 1 && morphs.join("·")!==syllables && (
        <div className="flex items-baseline gap-1.5">
          <span className="text-slate-400">构词</span>
          <span className="text-slate-700">{morphs.join("·")}</span>
        </div>
      )}
      <div className="flex items-baseline gap-1.5">
        <span className="text-slate-400">{morphs?.length>1&&morphs.join("·")===syllables?"构词 / 音节":"音节"}</span>
        <span className="text-slate-700">{syllables}</span>
      </div>
    </div>
  );
}
