import { useCallback, useEffect, useState } from "react";
import { ReaderMark } from "../shared/ReaderMark.jsx";
import { Mail } from "lucide-react";
import App from "../App.tsx";
import { readerThemeStyle, DEFAULT_BACKGROUND_COLOR } from "../core/readerSettings.js";
import { cloudTransport } from "./transport.js";

function Login({ auth, onLogin, onLocal, message }) {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function send() {
    if (busy || cooldown || !auth) return;
    setBusy(true);
    setError("");
    try {
      const address = email.trim();
      const { data, error } = await auth.signInWithOtp({ email: address, options: { shouldCreateUser: true } });
      if (error || !data?.verifyOtp) throw new Error();
      setChallenge({ address, verify: data.verifyOtp });
      setCooldown(60);
      setToken("");
    } catch {
      setError("验证码未发送，请检查邮箱、网络和发信配置，稍后重试。");
    } finally { setBusy(false); }
  }

  async function submit(event) {
    event.preventDefault();
    if (!challenge) return send();
    if (busy || !token.trim()) return;
    setBusy(true);
    setError("");
    try {
      const result = await challenge.verify({ token: token.trim() });
      if (result.error) throw result.error;
      await onLogin();
    } catch {
      setError("验证失败，请检查验证码是否正确、是否过期，或重新发送。");
    } finally { setBusy(false); }
  }

  const field = "mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base";
  return <main className="reader-theme grid min-h-dvh place-items-center px-5 py-10" style={readerThemeStyle(DEFAULT_BACKGROUND_COLOR)}>
    <form className="w-full max-w-sm" onSubmit={submit}>
      <div className="mb-6"><ReaderMark /></div>
      <h1 className="text-3xl font-bold">雅思词汇真经</h1>
      <p className="mt-3 mb-8 text-sm leading-6 text-slate-500">使用同一邮箱，在手机和电脑上接着学。</p>
      {auth && <>
        <label className="block text-sm font-bold">电子邮箱
          <input className={field} type="email" autoComplete="email" placeholder="name@example.com" maxLength={254}
            value={email} disabled={busy || !!challenge} required onChange={e => setEmail(e.target.value)} />
        </label>
        {challenge && <div className="mt-5">
          <label className="block text-sm font-bold">邮箱验证码
            <input className={field} inputMode="numeric" autoComplete="one-time-code" required maxLength={12}
              value={token} disabled={busy} onChange={e => setToken(e.target.value)} />
          </label>
          <div className="mt-2 flex justify-between text-sm text-slate-600">
            <button type="button" disabled={busy} onClick={() => { setChallenge(null); setToken(""); setError(""); }}>更换邮箱</button>
            <button type="button" disabled={busy || !!cooldown} onClick={send}>{cooldown ? cooldown + " 秒后可重发" : "重新发送"}</button>
          </div>
        </div>}
        <button disabled={busy || (!challenge && !!cooldown)} type="submit"
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white disabled:opacity-60">
          <Mail size={18} />{busy ? "请稍候…" : challenge ? "验证并登录" : cooldown ? cooldown + " 秒后可发送" : "获取验证码"}
        </button>
        <p className="mt-3 text-sm leading-6 text-slate-500">{challenge ? "请查看收件箱和垃圾邮件。" : "首次验证后自动注册。可在仪表盘合并本机记录。"}</p>
      </>}
      {(error || message) && <p className="mt-3 text-sm leading-6 text-orange-700" role="alert">{error || message}</p>}
      <button type="button" className="mt-6 w-full py-3 text-sm font-bold text-[var(--pine)]" disabled={busy} onClick={onLocal}>仅在本机学习</button>
    </form>
  </main>;
}

export default function AccountGate({ client, env }) {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(!!client);
  const [message, setMessage] = useState(client ? "" : "此站尚未配置 CloudBase。可以继续本机学习，记录保留在当前浏览器。");
  const auth = client?.auth;
  const connect = useCallback(async () => {
    const { data, error } = await auth.getSession();
    if (error || !data?.session?.user?.id) throw new Error();
    const session = data.session;
    const verified = await auth.getUser();
    const user = verified.data?.user;
    if (verified.error || !user?.email || user.is_anonymous || user.id !== session.user.id) throw new Error();
    const uid = String(user.id);
    const owner = "cloudbase:" + env + ":" + uid;
    setMessage("");
    setAccount({
      userId: owner, email: user.email, displayName: "邮箱账号",
      transport: cloudTransport(client.db, uid, owner),
      async signOut() {
        try {
          const result = await auth.signOut();
          if (result?.error) throw result.error;
          setAccount(null);
        } catch { window.alert("退出失败，请检查网络后重试。"); }
      },
    });
  }, [auth, client, env]);

  useEffect(() => {
    if (!auth) return;
    let alive = true;
    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") setAccount(null);
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        setAccount(previous => previous?.transport && previous.userId !== "cloudbase:" + env + ":" + session?.user?.id ? null : previous);
      }
    });
    auth.getSession().then(async result => {
      if (result.error) throw result.error;
      if (!alive || !result.data?.session) return;
      await connect();
    }).catch(() => {
      if (alive) setMessage("无法恢复登录，请检查网络或重新验证邮箱。本机记录仍然保留。");
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, [auth, env, connect]);

  if (loading) return <div className="grid min-h-dvh place-items-center" role="status">正在恢复登录…</div>;
  if (account) return <App key={account.userId} currentUser={account} signOutPath="#sign-out" />;
  return <Login auth={auth} onLogin={connect} message={message} onLocal={() => setAccount({
    userId: "portable", localOnly: true, showLogin: () => setAccount(null),
  })} />;
}
