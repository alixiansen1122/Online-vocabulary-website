import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import { Usage } from "./Usage.jsx";
import { LazyReader as App } from "../shared/LazyReader.jsx";
import { ReaderMark } from "../shared/ReaderMark.jsx";

const post = data => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
async function api(path, init) {
  const response = await fetch("/api/" + path, { cache: "no-store", ...init });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "连接失败，请稍后重试");
  return result;
}

// This result is a password equivalent. Never log it or put it in browser storage.
async function stretch(login, password) {
  const bytes = s => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey("raw", bytes(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt: bytes("vocab-reader:v1:" + login),
  }, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, "0")).join("");
}

function Challenge({ siteKey, action, onToken }) {
  const container = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let widget;
    const invalidate = () => onToken("");
    const error = () => { invalidate(); setFailed(true); };
    function render() {
      if (!container.current) return;
      widget = window.turnstile.render(container.current, {
        sitekey: siteKey, action, size: container.current.clientWidth < 300 ? "compact" : "flexible", callback: onToken,
        "expired-callback": invalidate, "error-callback": error,
      });
    }
    let script = document.querySelector("#challenge-script");
    if (window.turnstile) render();
    else {
      if (!script) {
        script = document.createElement("script");
        script.id = "challenge-script";
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        document.head.append(script);
      }
      script.addEventListener("load", render);
      script.addEventListener("error", error);
    }
    return () => {
      if (widget !== undefined) window.turnstile.remove(widget);
      script?.removeEventListener("load", render);
      script?.removeEventListener("error", error);
    };
  }, [siteKey, action, onToken]);
  return <div ref={container}>{failed && "验证加载失败，请刷新或检查网络"}</div>;
}

function Entry({ siteKey, enter, message, guest }) {
  const [create, setCreate] = useState(false);
  const [error, setError] = useState(message);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const [attempt, setAttempt] = useState(0);
  const action = create ? "register" : "login";
  async function submit(event) {
    event.preventDefault();
    if (!token || busy) return;
    const data = new FormData(event.currentTarget);
    const login = data.get("login").normalize("NFKC").trim().toLowerCase();
    const password = data.get("password");
    if (create && password !== data.get("confirm")) return setError("两次输入的密码不一致");
    setBusy(true);
    setError("");
    try {
      const proof = await stretch(login, password);
      const result = await api(action, post({ login, proof, token }));
      enter(result.user);
    } catch (e) {
      setError(e.message);
      setToken("");
      setAttempt(n => n + 1);
      setBusy(false);
    }
  }
  return <main className="account-entry">
    <section>
      <div className="account-mark"><ReaderMark />雅思词汇真经</div>
      <h1>{create ? "创建学习账号" : "继续学习"}</h1>
      <p>{create ? "用户名或邮箱仅作为账号名，不验证邮箱。暂不支持邮件找回，请保存好密码。" : "登录后，回到上次读到的单词。词书、笔记和偏好也会一起同步。"}</p>
      <form onSubmit={submit}>
        <label>用户名或邮箱<input name="login" autoComplete="username" required maxLength={160} placeholder="输入账号名" /></label>
        <label>密码<input type="password" autoComplete={create ? "new-password" : "current-password"} name="password" required minLength={12} maxLength={128} placeholder="至少 12 个字符" /></label>
        {create && <label>确认密码<input type="password" autoComplete="new-password" name="confirm" required minLength={12} maxLength={128} placeholder="再次输入密码"/></label>}
        {siteKey && <Challenge key={action + attempt} siteKey={siteKey} action={action} onToken={setToken} />}
        {error && <p role="alert">{error}</p>}
        <button className="account-submit" disabled={busy || !token}>{busy ? "正在连接…" : create ? "注册并登录" : "登录"}<ArrowRight size={18} /></button>
      </form>
      <div className="account-options">
        <button disabled={busy} onClick={guest}><BookOpen size={16} />仅在本机学习</button>
        {siteKey ? <button disabled={busy} onClick={() => { setCreate(!create); setToken(""); setError(""); }}>{create ? "返回登录" : "注册账号"}</button>
          : <button onClick={() => location.reload()}>重新连接</button>}
      </div>
    </section>
  </main>;
}

export function AccountReader() {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const channel = useRef(null);
  useEffect(() => {
    let live = true;
    api("me").then(data => {
      if (!live) return;
      setSession(data);
      if (data.user) setUser(data.user);
    }).catch(() => { if (live) setSession({ message: "无法连接到账号服务，请检查网络。" }); });
    if (typeof BroadcastChannel !== "undefined") {
      channel.current = new BroadcastChannel("reader-session");
      channel.current.onmessage = () => location.reload();
    }
    return () => { live = false; channel.current?.close(); };
  }, []);
  const [transport] = useState(() => async (path, init) => {
    const response = await fetch(path, init);
    if (response.status === 401 || response.status === 403) {
      setUser(null);
      setSession(previous => ({ ...previous, message: "登录已失效，未同步的记录保留在此设备，请重新登录。" }));
    }
    return response;
  });
  async function signOut() {
    await api("logout", post({}));
    setUser(null);
    channel.current?.postMessage("logout");
  }
  if (!session) return <div className="account-loading">正在读取学习账号…</div>;
  if (!user) return <Entry siteKey={session.siteKey} message={session.message}
    enter={next => { setUser(next); channel.current?.postMessage("login"); }}
    guest={() => setUser({ userId: "portable", localOnly: true, displayName: "本机用户", email: "" })} />;
  const identity = user.localOnly ? { ...user, showLogin: () => setUser(null) } : { ...user, cloudflare: true, Usage, signOut, transport };
  return <App key={user.userId} currentUser={identity} signOutPath="#logout" />;
}
