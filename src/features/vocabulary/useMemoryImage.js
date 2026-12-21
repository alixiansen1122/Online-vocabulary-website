import { useCallback, useState } from "react";
import memoryImages from "../../data/memory-images.json";
import { termKey } from "../../wordFamilies.js";
import { useDisplayFlag } from "../../shared/useDisplayFlag.js";

export function useMemoryImage(word, meaningsHidden, preference) {
  // The old expand-memory-image flag recorded the last click, not a chosen default.
  const localFlag = useDisplayFlag("memory-image-default-expanded", true);
  const [defaultExpanded, toggleDefault] = preference ?? localFlag;
  const entry = word && (memoryImages[termKey(word.term)] || memoryImages[word.id]);
  const wordId = word?.id;
  const [override, setOverride] = useState(null);
  if (override && (override.wordId !== wordId || override.defaultExpanded !== defaultExpanded)) {
    setOverride(null);
  }
  const expanded = override?.expanded ?? defaultExpanded;
  const toggle = useCallback(() => {
    setOverride(current => ({ wordId, defaultExpanded, expanded: !(current?.expanded ?? defaultExpanded) }));
  }, [wordId, defaultExpanded]);
  const available = entry?.src && !override?.failed;
  return {
    entry: available ? entry : null,
    expanded, defaultExpanded, toggleDefault,
    toggle: available && !meaningsHidden ? toggle : null,
    onError: () => setOverride({ wordId, defaultExpanded, failed: true }),
  };
}
