import { useCallback, useEffect, useMemo, useRef } from "react";
import { speakWord } from "../../offlineTts.js";
import { DEFAULT_SHORTCUT_KEYS, canonicalShortcutKey, normalizeShortcutKey, normalizeShortcutKeys } from "../../core/readerSettings.js";
import { DEFAULT_DETAIL_TAB, EXAMPLE_TAB, DETAIL_TABS } from "./tabs.js";
import { examplesForPlayback } from "./examples.js";

export function useReaderShortcuts({ stored, setStored, setDetailTab, selectedWord, page, moveWordSelection, toggleFavorite, toggleMemoryImage, switchBook }) {
  const shortcutKeys = useMemo(() => normalizeShortcutKeys(stored.shortcutKeys), [stored.shortcutKeys]);

  const examplePlaybackRef = useRef({ wordId: null, index: -1, examples: [] });
  const exampleRequestRef = useRef(0);

  const changeShortcut = useCallback((actionId, key) => {
    if (!Object.prototype.hasOwnProperty.call(DEFAULT_SHORTCUT_KEYS, actionId)) return;
    const normalizedKey = normalizeShortcutKey(key, DEFAULT_SHORTCUT_KEYS[actionId]);
    setStored((current) => {
      const currentKeys = normalizeShortcutKeys(current.shortcutKeys);
      if (Object.entries(currentKeys).some(([id, value]) => id !== actionId && value === normalizedKey)) return current;
      return { ...current, shortcutKeys: { ...currentKeys, [actionId]: normalizedKey } };
    });
  }, [setStored]);

  const resetShortcuts = useCallback(() => {
    setStored((current) => ({ ...current, shortcutKeys: { ...DEFAULT_SHORTCUT_KEYS } }));
  }, [setStored]);

  const toggleMeanings = useCallback(() => {
    setDetailTab(current => current === EXAMPLE_TAB ? DEFAULT_DETAIL_TAB : current);
    setStored((current) => ({ ...current, meaningsHidden: !current.meaningsHidden }));
  }, [setDetailTab, setStored]);

  const toggleSpellingMode = useCallback(() => {
    setStored((current) => ({ ...current, spellingSeparated: !current.spellingSeparated }));
  }, [setStored]);

  const moveDetailTab = useCallback((direction) => {
    setDetailTab((current) => {
      const currentIndex = Math.max(0, DETAIL_TABS.indexOf(current));
      const nextIndex = (currentIndex + direction + DETAIL_TABS.length) % DETAIL_TABS.length;
      return DETAIL_TABS[nextIndex];
    });
  }, [setDetailTab]);

  useEffect(() => {
    exampleRequestRef.current += 1;
    examplePlaybackRef.current = { wordId: selectedWord?.id || null, index: -1, examples: [] };
  }, [selectedWord?.id]);

  const playExampleAtIndex = useCallback((word, examples, index) => {
    if (!word || !Array.isArray(examples) || examples.length === 0) return;
    const safeIndex = Math.min(examples.length - 1, Math.max(0, Number(index) || 0));
    const example = examples[safeIndex];
    if (!example?.en) return;
    examplePlaybackRef.current = { wordId: word.id, index: safeIndex, examples };
    speakWord(example.en, stored.accent, { rate: stored.sentenceRate });
  }, [stored.accent, stored.sentenceRate]);

  const playExampleShortcut = useCallback(async (direction) => {
    if (!selectedWord) return;
    const requestId = ++exampleRequestRef.current;
    const examples = await examplesForPlayback(selectedWord);
    if (requestId !== exampleRequestRef.current || examples.length === 0) return;

    const current = examplePlaybackRef.current;
    const hasCurrent = current.wordId === selectedWord.id
      && current.index >= 0
      && current.index < examples.length;
    let nextIndex = 0;
    if (hasCurrent && direction === "previous") nextIndex = (current.index - 1 + examples.length) % examples.length;
    else if (hasCurrent && direction === "next") nextIndex = (current.index + 1) % examples.length;
    else if (hasCurrent && direction === "repeat") nextIndex = current.index;

    setDetailTab(EXAMPLE_TAB);
    playExampleAtIndex(selectedWord, examples, nextIndex);
  }, [playExampleAtIndex, selectedWord, setDetailTab]);

  useEffect(() => {
    const handleKeyboardShortcut = (event) => {
      if (event.isComposing || document.querySelector('[aria-label="关闭大图"], .rich-note-editor.fixed, [data-imagery-editor]')) return;
      if (page !== "words" || event.ctrlKey || event.metaKey || event.altKey || document.querySelector("#chapter-jump-menu, .theme-color-popover")) return;
      const eventTarget = event.target;
      const isSpellingInput = eventTarget instanceof Element && eventTarget.matches("input[data-spelling-input='true']");
      if (!isSpellingInput && eventTarget instanceof Element && eventTarget.closest("input, textarea, select, [contenteditable='true']")) return;
      if (isSpellingInput && (event.key === "Backspace" || event.key === "Delete")) return;

      if ((event.key === " " || event.key === "Enter") && eventTarget instanceof Element && eventTarget.closest("button, a, summary")) return;

      const key = canonicalShortcutKey(event.key);
      if (/^[a-z]$/i.test(key) && (isSpellingInput || document.querySelector(".field-practice:not([hidden]) [data-spelling-active='true']"))) return;
      const actionId = Object.entries(shortcutKeys).find(([, shortcutKey]) => shortcutKey === key)?.[0];
      if (actionId === "switchBook" && isSpellingInput) return;
      if (!actionId || (actionId === "memoryImage" && (!toggleMemoryImage || isSpellingInput))) return;

      if (actionId === "hint" || actionId === "focus") {
        if (isSpellingInput || event.repeat) return;
        const button = Array.from(document.querySelectorAll("[data-reader-action=" + actionId + "]")).find(el => el.getClientRects().length);
        if (!button) return;
        button.click();
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (actionId === "previous") moveWordSelection(-1);
      else if (actionId === "next") moveWordSelection(1);
      else if (actionId === "tabPrevious") moveDetailTab(-1);
      else if (actionId === "tabNext") moveDetailTab(1);
      else if (actionId === "switchBook" && !event.repeat) switchBook();
      else if (actionId === "spellingMode" && !event.repeat) toggleSpellingMode();
      else if (actionId === "favorite" && !event.repeat && selectedWord?.id) toggleFavorite(selectedWord.id);
      else if (actionId === "meaning" && !event.repeat) toggleMeanings();
      else if (actionId === "memoryImage" && !event.repeat) toggleMemoryImage();
      else if (actionId === "examplePrevious" && !event.repeat) playExampleShortcut("previous");
      else if (actionId === "exampleNext" && !event.repeat) playExampleShortcut("next");
      else if (actionId === "exampleRepeat" && !event.repeat) playExampleShortcut("repeat");
    };

    window.addEventListener("keydown", handleKeyboardShortcut, true);
    return () => window.removeEventListener("keydown", handleKeyboardShortcut, true);
  }, [moveDetailTab, moveWordSelection, page, playExampleShortcut, selectedWord?.id, shortcutKeys, switchBook, toggleFavorite, toggleMeanings, toggleMemoryImage, toggleSpellingMode]);

  return { shortcutKeys, changeShortcut, resetShortcuts, toggleMeanings, toggleSpellingMode, playExampleAtIndex };
}
