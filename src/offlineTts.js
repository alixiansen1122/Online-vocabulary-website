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

function playWord(word, accent, rate, finished, sentence) {
  const synthesis = speechSynthesisApi();
  if (!synthesis) return;

  refreshVoices();
  if (synthesis.paused) synthesis.resume();

  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = accent === "uk" ? "en-GB" : "en-US";
  utterance.rate = speechRate(rate);
  utterance.pitch = 1;

  const voice = voiceFor(accent);
  if (!voice && navigator.onLine === false) {
    notifySpeechError(word, accent, rate, "voice-unavailable", sentence);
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
    window.dispatchEvent(new CustomEvent("reader-speech-start"));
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
    if (!["canceled", "interrupted"].includes(event.error)) notifySpeechError(word, accent, rate, event.error, sentence);
  };
  startTimer = window.setTimeout(() => {
    if (activeUtterance === utterance) notifySpeechError(word, accent, rate, "timeout", sentence);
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

export function cancelSpeech() {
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
  let remaining = sentence ? 1 : settings.wordRepeat || 1;

  function finished() {
    if (id !== sequence || --remaining <= 0) return;
    repeatTimer = window.setTimeout(start, 600);
  }

  function start() {
    if (id !== sequence) return;
    if (!speechSynthesisApi()) return notifySpeechError(word, accent, rate, "unsupported", sentence);
    playWord(word, accent, rate, finished, sentence);
  }
  if (options.delay > 0) pendingSpeechTimer = window.setTimeout(start, options.delay);
  else start();
}

export function speakNavigationWord(text, accent = "us") {
  speakWord(text, accent, { delay: NAVIGATION_SPEECH_DELAY });
}

if (typeof window !== "undefined" && window.speechSynthesis) {
  refreshVoices();
  window.speechSynthesis.addEventListener("voiceschanged", refreshVoices);
}
