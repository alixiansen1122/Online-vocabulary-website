import { correctedRecording } from "./services/voiceCorrections.js";
import { preparedRecording, readRecording, wordSource } from "./services/leda.js";

const SPEECH_RATE = 1.05;
const NAVIGATION_SPEECH_DELAY = 90;
let cachedVoices = [];
let pendingSpeechTimer = null;
let activeUtterance = null;
let startTimer = null;

function notifySpeechError(text, accent, rate, error, sentence) {
  const message = error === "unsupported"
    ? "当前浏览器不支持朗读，请在 Safari、Chrome 或 Edge 中打开本站。"
    : error === "language-unavailable" || error === "voice-unavailable"
      ? "设备没有可用的英语语音，请在系统语音设置中安装英语语音后重试。"
      : error === "not-allowed"
        ? "浏览器未允许播放语音，请点击“重试发音”，或在系统浏览器中打开本站。"
        : "语音未能开始播放。请检查设备音量和系统英语语音设置，再点击重试；内置浏览器可改用系统浏览器。";
  window.dispatchEvent(new CustomEvent("reader-speech-error", { detail: { text, accent, rate, message, error, sentence } }));
}

function stopSpeech(synthesis) {
  if (startTimer) window.clearTimeout(startTimer);
  startTimer = null;
  activeUtterance = null;
  if (synthesis.speaking || synthesis.pending) synthesis.cancel();
}

function refreshVoices() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  const voices = window.speechSynthesis.getVoices();
  cachedVoices = voices;
}

export function selectEnglishVoice(voices, language, localOnly = false) {
  const english = voices.filter(v => /^en(?:[-_]|$)/i.test(v.lang) && (!localOnly || v.localService));
  const matches = v => v.lang.replace("_","-").toLowerCase() === language.toLowerCase();
  return english.find(v => matches(v) && v.localService) || english.find(matches) ||
    english.find(v => v.localService) || english[0] || null;
}

function voiceFor(accent) {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const language = accent === "uk" ? "en-GB" : "en-US";
  return selectEnglishVoice(cachedVoices, language, offline);
}

function speechSynthesisApi() {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance !== "function") return null;
  return window.speechSynthesis;
}

function speechRate(value) {
  const rate = Number(value);
  return Number.isFinite(rate) ? Math.min(2, Math.max(0.5, rate)) : SPEECH_RATE;
}

function started(text, accent, source, language) {
  window.dispatchEvent(new CustomEvent("reader-speech-start", {detail:{text, accent, source, language}}));
}

function playWord(word, accent, rate, finished, sentence, onError) {
  const synthesis = speechSynthesisApi();
  if (!synthesis) { onError?.(); return; }

  refreshVoices();
  if (synthesis.paused) synthesis.resume();

  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = accent === "uk" ? "en-GB" : "en-US";
  utterance.rate = speechRate(rate);
  utterance.pitch = 1;

  const voice = voiceFor(accent);
  if (!voice && navigator.onLine === false) {
    notifySpeechError(word, accent, rate, "voice-unavailable", sentence);
    onError?.();
    return;
  }
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  }
  // Keep the utterance alive until playback completes, including on mobile.
  activeUtterance = utterance;
  utterance.onstart = () => {
    if (activeUtterance !== utterance) return;
    window.clearTimeout(startTimer);
    startTimer = null;
    started(word, accent, "browser", utterance.lang);
  };
  utterance.onend = () => {
    if (activeUtterance !== utterance) return;
    window.clearTimeout(startTimer);
    startTimer = null;
    activeUtterance = null;
    finished();
  };
  utterance.onerror = (event) => {
    if (activeUtterance !== utterance) return;
    window.clearTimeout(startTimer);
    startTimer = null;
    activeUtterance = null;
    if (!["canceled", "interrupted"].includes(event.error)) {
      notifySpeechError(word, accent, rate, event.error, sentence);
      onError?.();
    }
  };
  startTimer = window.setTimeout(() => {
    if (activeUtterance === utterance) {
      notifySpeechError(word, accent, rate, "timeout", sentence);
      onError?.();
    }
  }, 8000);
  try { synthesis.speak(utterance); }
  catch { utterance.onerror({ error: "synthesis-failed" }); }
}

export function warmSpeechEngine() {
  // Load voice metadata without queueing a silent utterance ahead of a tap.
  refreshVoices();
}

let sequence = 0;
let repeatTimer;
let settings = {};

export function configurePronunciation(next) {
  settings = next;
}

let player, currentUrl, loadTimer;
function releaseRecording() {
  clearTimeout(loadTimer);
  if (!player || !currentUrl) return;
  player.onplaying = player.onended = player.onerror = null;
  player.pause();
  player.removeAttribute("src");
  player.load();
  URL.revokeObjectURL(currentUrl);
  currentUrl = null;
}

export function cancelSpeech() {
  releaseRecording();
  ++sequence;
  clearTimeout(repeatTimer);
  clearTimeout(pendingSpeechTimer);
  pendingSpeechTimer = null;
  const synthesis = speechSynthesisApi();
  if (synthesis) stopSpeech(synthesis);
}

export function speakSentence(text, accent, rate) {
  speakWord(text, accent, { rate, sentence: true });
}

export function speakWord(text, accent = "us", options = {}) {
  const word = String(text || "").trim();
  if (!word || typeof window === "undefined") return;
  cancelSpeech();
  const id = sequence;
  const sentence = !!options.sentence;
  const rate = speechRate(options.rate ?? (sentence ? SPEECH_RATE : settings.wordRate ?? 1));
  let remaining = sentence || options.compare || options.once ? 1 : options.repeat || settings.wordRepeat || 1;

  function finished() {
    if (id !== sequence) return;
    if (options.compare) {
      repeatTimer = window.setTimeout(() => {
        if (id === sequence) speakWord(word, accent === "us" ? "uk" : "us", { once: true, onDone: options.onDone });
      }, 400);
      return;
    }
    if (--remaining <= 0) {
      options.onDone?.();
      return;
    }
    repeatTimer = window.setTimeout(start, 600);
  }

  let browserOnly = sentence || (options.source ?? wordSource(settings,word,accent)) !== "leda" || typeof window.Audio !== "function";

  function browser() {
    if (id !== sequence) return;
    browserOnly = true;
    if (!speechSynthesisApi()) {
      notifySpeechError(word, accent, rate, "unsupported", sentence);
      options.onDone?.();
      return;
    }
    playWord(word, accent, rate, finished, sentence, () => {
      if (id === sequence) options.onDone?.();
    });
  }

  function start() {
    if (id !== sequence) return;
    if (browserOnly) return browser();
    let settled = false;
    const fallback = () => {
      if (id !== sequence || settled) return;
      settled = true;
      releaseRecording();
      browser();
    };
    let corrected = false;
    const packaged = () => {
      if (id !== sequence || settled) return;
      corrected = false;
      const ready = preparedRecording(word,accent);
      if (ready) play(ready);
      else readRecording(word,accent).then(play,fallback);
    };
    const play = blob => {
      if (id !== sequence || settled) return;
      if (!blob) return fallback();
      try {
        player ??= new window.Audio();
        player.onplaying = () => {
          if (id !== sequence || settled) return;
          clearTimeout(loadTimer);
          started(word,accent,corrected ? "corrected" : "leda");
        };
        player.onended = () => {
          if (id !== sequence || settled) return;
          settled = true;
          releaseRecording();
          finished();
        };
        player.onerror = fallback;
        currentUrl = URL.createObjectURL(blob);
        player.src = currentUrl;
        player.playbackRate = rate;
        player.preservesPitch = true;
        player.play()?.catch(fallback);
      } catch {fallback();}
    };
    loadTimer = window.setTimeout(fallback, 4500);
    const replacement = correctedRecording(word,accent);
    if (!replacement) packaged();
    else replacement.then(blob => {
      if (blob) { corrected = true; play(blob); }
      else packaged();
    }, packaged);
  }
  if (options.delay > 0) pendingSpeechTimer = window.setTimeout(start, options.delay);
  else start();
}

export function speakNavigationWord(text, accent = "us") {
  speakWord(text, accent, { delay: NAVIGATION_SPEECH_DELAY });
}

export function speakChinese(text, rate = 1.05, onDone) {
  const cleaned = String(text || "")
    .replace(/\b(?:adj|adv|aux|conj|det|int|n|num|phr|pl|prep|pron|v|vi|vt)\.\s*/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  const synthesis = speechSynthesisApi();
  if (!cleaned || !synthesis) { onDone?.(); return; }
  cancelSpeech();
  const id = sequence;
  refreshVoices();
  if (synthesis.paused) synthesis.resume();
  const utterance = new SpeechSynthesisUtterance(cleaned);
  utterance.lang = "zh-CN";
  utterance.rate = speechRate(rate);
  const zhVoice = cachedVoices.find(v => /^zh(?:[-_]CN)?$/i.test(v.lang)) || cachedVoices.find(v => /^zh/i.test(v.lang));
  if (zhVoice) {
    utterance.voice = zhVoice;
    utterance.lang = zhVoice.lang;
  }
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    window.clearTimeout(startTimer);
    startTimer = null;
    if (activeUtterance === utterance) activeUtterance = null;
    if (id === sequence) onDone?.();
  };
  activeUtterance = utterance;
  utterance.onend = finish;
  utterance.onerror = finish;
  startTimer = window.setTimeout(finish, 9000);
  try { synthesis.speak(utterance); }
  catch { finish(); }
}

if (typeof window !== "undefined" && window.speechSynthesis) {
  refreshVoices();
  window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
}
