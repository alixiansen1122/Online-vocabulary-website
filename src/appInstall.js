import { useEffect, useState } from "react";

function isStandalone() {
  return typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true);
}

function currentPlatform() {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "ios" : /Android/.test(ua) ? "android" : "other";
}

function currentEntryScript() {
  if (typeof document === "undefined") return "";
  const el = document.querySelector('script[type="module"][src*="/assets/index-"]');
  return el?.getAttribute("src") || "";
}

export function useAppInstall() {
  const [promptEvent, setPromptEvent] = useState(null);
  const [installed, setInstalled] = useState(isStandalone);
  const [platform] = useState(currentPlatform);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(display-mode: standalone)");
    const update = () => setInstalled(media.matches || window.navigator.standalone === true);
    const capture = (event) => { event.preventDefault(); setPromptEvent(event); };
    const completed = () => { setInstalled(true); setPromptEvent(null); setMessage("安装成功，可从主屏幕打开。"); };
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", completed);
    media.addEventListener("change", update);

    const hadController = Boolean(navigator.serviceWorker?.controller);
    const onControllerChange = () => { if (hadController) setUpdateAvailable(true); };
    if ("serviceWorker" in navigator && window.isSecureContext) {
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
        // Installation guidance remains usable if the browser disallows workers.
      });
    }

    const activeSrc = currentEntryScript();
    let lastChecked = 0;
    const checkVersion = async () => {
      if (!activeSrc || document.hidden || navigator.onLine === false) return;
      const now = Date.now();
      if (now - lastChecked < 10 * 60 * 1000) return;
      lastChecked = now;
      try {
        const res = await fetch("/index.html?v=" + now, { cache: "no-store" });
        if (!res.ok) return;
        const html = await res.text();
        const match = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
        if (match && match[1] !== activeSrc) setUpdateAvailable(true);
      } catch { /* ignore network errors during background version check */ }
    };
    const onVisible = () => { if (!document.hidden) checkVersion(); };
    document.addEventListener("visibilitychange", onVisible);
    const initialTimer = window.setTimeout(checkVersion, 15000);

    return () => {
      window.clearTimeout(initialTimer);
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", completed);
      document.removeEventListener("visibilitychange", onVisible);
      navigator.serviceWorker?.removeEventListener("controllerchange", onControllerChange);
      media.removeEventListener("change", update);
    };
  }, []);

  const install = async () => {
    if (!promptEvent || busy) return;
    setBusy(true);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      setMessage(choice.outcome === "accepted" ? "安装请求已提交，请在主屏幕或应用列表中查看。" : "已取消安装，稍后仍可从浏览器菜单添加。");
    } catch {
      setMessage("暂时无法弹出安装窗口，请按下方步骤从浏览器菜单添加。");
    } finally {
      setPromptEvent(null);
      setBusy(false);
    }
  };
  return { installed, platform, canPrompt: Boolean(promptEvent), install, message, busy, updateAvailable, applyUpdate: () => window.location.reload() };
}
