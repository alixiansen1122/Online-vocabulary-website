import { useCallback, useEffect, useRef, useState } from "react";
import { speakWord } from "./offlineTts";
import { spellingFeedback } from "./spellingRecords";

export default function SpellingPractice({ word, pattern, accent, keyboardMode = "desktop", enabled = true, onAttempt, onProgress, record, showInput = false, stopAfterCorrect = false }) {
  const [attempt, setAttempt] = useState({ input: "", completedAttempts: 0, result: null });
  const attemptRef = useRef(attempt);
  const inputRef = useRef(null);
  const typed = attempt.input;
  const result = attempt.result;
  const completed = Boolean(result?.complete);
  const correct = Boolean(result?.correct);
  const wrong = completed && !correct;
  const successCount = Number(record?.firstTryCorrect || 0) + Number(record?.retryCorrect || 0);
  const failureCount = Number(record?.errors || 0);

  const updateInput = useCallback((input, restart = false) => {
    const previous = attemptRef.current;
    if (stopAfterCorrect && previous.result?.correct) return;
    const value = input.replace(/[^a-z]/gi, "").slice(0, pattern.target.length);
    if (value === previous.input && !restart) return;
    const feedback = spellingFeedback(value, pattern.target, previous.completedAttempts > 0);
    const next = { input: value, completedAttempts: previous.completedAttempts + Number(feedback.complete), result: feedback };
    attemptRef.current = next;
    setAttempt(next);
    onProgress?.(feedback);
    if (feedback.complete) {
      onAttempt?.(word.id, feedback);
      if (feedback.correct) speakWord(word.term, accent);
    }
  }, [accent, onAttempt, onProgress, pattern.target, stopAfterCorrect, word.id, word.term]);

  useEffect(() => {
    if (!enabled || showInput || !pattern.target) return undefined;
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const handleKeyDown = (event) => {
      const modeMatches = keyboardMode === "desktop" ? desktopQuery.matches : !desktopQuery.matches;
      if (document.querySelector('[aria-label="关闭大图"], .rich-note-editor.fixed, [data-imagery-editor], .theme-color-popover')) return;
      if (!modeMatches || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable='true']")) return;
      const current = attemptRef.current;
      if (event.key === "Backspace") {
        if (current.input) { event.preventDefault(); updateInput(current.input.slice(0, -1)); }
      } else if (/^[a-z]$/i.test(event.key)) {
        event.preventDefault();
        updateInput(`${current.result?.complete ? "" : current.input}${event.key}`, current.result?.complete);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [enabled, keyboardMode, pattern.target, showInput, updateInput]);

  const status = correct
    ? `${result.firstTry ? "首次答对" : "重试答对"}，${stopAfterCorrect ? "可以继续下一词" : "再输入即可重练"}`
    : wrong ? "拼写错误，红色标出错字；已加入错词记录"
      : typed ? `${typed.length}/${pattern.target.length}` : (keyboardMode === "mobile" ? "点击下方输入框或此处唤起键盘拼写" : "直接按键或点击此处输入完整单词");
  const hasVisibleInput = showInput || keyboardMode === "mobile";
  const isActivelyTyping = enabled && typed.length > 0 && !completed;

  const moveCaretToEnd = (element) => {
    if (!element) return;
    const end = element.value.length;
    try {
      element.setSelectionRange(end, end);
    } catch {
      // Ignore selection errors on unsupported input states.
    }
  };

  return (
    <div className="spelling-practice" data-spelling-active={isActivelyTyping ? "true" : undefined}>
      <div className="spelling-counts rounded-lg bg-slate-50 px-3 py-2 text-xs font-semibold" aria-label={`当前单词拼写成功 ${successCount} 次，失败 ${failureCount} 次`}>
        <div className="flex items-baseline justify-between gap-2 text-slate-500">
          <span>成功</span>
          <span className="text-orange-600"><strong className="text-base tabular-nums">{successCount}</strong> 次</span>
        </div>
        <div className="flex items-baseline justify-between gap-2 text-slate-500">
          <span>失败</span>
          <span className="text-red-600"><strong className="text-base tabular-nums">{failureCount}</strong> 次</span>
        </div>
      </div>
      <div
        data-feedback={correct ? "correct" : wrong ? "wrong" : undefined}
        className="spelling-board relative min-w-0 cursor-text rounded-lg bg-slate-50"
        aria-label="键盘拼写练习"
        onClick={() => {
          if (enabled && !(stopAfterCorrect && correct)) inputRef.current?.focus();
        }}
      >
        {!hasVisibleInput && (
          <input
            ref={inputRef}
            type="text"
            data-spelling-input="true"
            inputMode="latin"
            value={typed}
            disabled={!enabled || (stopAfterCorrect && correct)}
            aria-label={`${word.term} 拼写输入`}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            onFocus={(event) => moveCaretToEnd(event.currentTarget)}
            onClick={(event) => moveCaretToEnd(event.currentTarget)}
            onChange={(event) => {
              const value = event.target.value;
              const restart = completed && value.length > typed.length;
              updateInput(restart ? value.slice(typed.length) : value, restart);
            }}
            className="sr-only"
          />
        )}
        <div className="spelling-letters" style={{ "--letter-count": pattern.target.length + pattern.groups.length - 1 }}>
          {pattern.groups.map((group, groupIndex) => group.type === "separator" ? (
            <span key={`separator-${groupIndex}`} className="spelling-divider">{group.text.trim() || "／"}</span>
          ) : (
            <span key={`letters-${groupIndex}`} className="spelling-group">
              {group.slots.map((slot) => {
                const incorrect = wrong && result.wrongIndices.includes(slot.index);
                const tone = incorrect ? "border-red-500 bg-red-100 text-red-600" : completed ? "border-orange-500 text-orange-600" : "";
                return (
                  <span
                    key={slot.index}
                    aria-label={incorrect ? `第 ${slot.index + 1} 个字母错误` : undefined}
                    data-current={typed.length === slot.index || undefined}
                    className={`spelling-slot ${tone}`}
                  >
                    {typed[slot.index] || "\u00a0"}
                  </span>
                );
              })}
            </span>
          ))}
        </div>
        {hasVisibleInput && <input ref={inputRef} type="text" data-spelling-input="true" inputMode="latin" enterKeyHint="done" value={typed} disabled={!enabled || (stopAfterCorrect && correct)} aria-label="输入单词拼写" placeholder="在这里输入英文" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          onFocus={(event) => { if (completed) inputRef.current?.select(); else moveCaretToEnd(event.currentTarget); }}
          onClick={(event) => { if (!completed) moveCaretToEnd(event.currentTarget); }}
          onChange={(event) => {
            const value = event.target.value;
            const restart = completed && value.startsWith(typed) && value.length > typed.length;
            updateInput(restart ? value.slice(typed.length) : value, restart);
          }}
          className="mt-3 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base outline-none focus:border-orange-500" />}
        <p aria-live="polite" className={`mt-3 text-center text-sm font-semibold ${correct ? "text-orange-600" : wrong ? "text-red-600" : "text-slate-500"}`}>{status}</p>
      </div>
    </div>
  );
}
