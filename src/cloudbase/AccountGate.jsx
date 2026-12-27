import { useCallback, useEffect, useState } from "react";
import { ReaderMark } from "../shared/ReaderMark.jsx";
import { beginSocial } from "./social.js";
import { LinkedAccounts, ProviderButtons } from "./SocialLogin.jsx";
import { mainlandPhone, matchesLogin } from "./phone.js";
import { PhoneInput } from "./PhoneLogin.jsx";
import { Eye, EyeOff } from "lucide-react";
import { LazyReader as App } from "../shared/LazyReader.jsx";
import { readerThemeStyle, DEFAULT_BACKGROUND_COLOR } from "../core/readerSettings.js";

const smsEnabled = import.meta.env.VITE_SMS_LOGIN === "true";
const tabs = smsEnabled ? {password:"密码登录", otp:"邮箱验证码", sms:"短信验证码"} : {password:"密码登录", otp:"验证码登录"};

function Login({ social = [], connecting, requestClient, client, onLogin, onLocal, message, onRestore, accountEmail, cancel }) {
  const auth = client?.auth;
  const [mode, setMode] = useState(accountEmail ? "reset" : "password");
  const [email, setEmail] = useState(accountEmail || "");
  const [mobile, setMobile] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [remember, setRemember] = useState(client?.storage.remember ?? true);
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(null);
  const [cooldowns, setCooldowns] = useState({email:0, sms:0});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");

  async function authorize(provider) {
    if (busy) return;
    setBusy(true);
    setPending(provider.id);
    setError("");
    try {
      const ready = client || await requestClient();
      if (!ready) throw Error();
      await beginSocial(ready, provider, {remember});
    } catch {
      setError("暂时无法打开"+provider.label+"授权页，请稍后重试或使用邮箱登录。");
      setBusy(false);
      setPending("");
    }
  }
  const direct = mode === "password";
  const reset = mode === "reset";
  const signup = mode === "signup";
  const sms = mode === "sms";
  const channel = sms ? "sms" : "email";
  const cooldown = cooldowns[channel];
  const address = email.trim();
  const identity = sms ? {phone:mainlandPhone(mobile)} : {email:address};
  useEffect(() => {
    if (!cooldowns.email && !cooldowns.sms) return;
    const timer = setTimeout(() => setCooldowns(prev => ({
      email: Math.max(0, prev.email - 1), sms: Math.max(0, prev.sms - 1),
    })), 1000);
    return () => clearTimeout(timer);
  }, [cooldowns]);

  function change(next) {
    setMode(next);
    setError("");
    setToken("");
    setChallenge(null);
    setPassword("");
    setVisible(false);
  }

  async function send() {
    if (busy || cooldown || !auth) return;
    if (sms && !identity.phone) return setError("请填写正确的 11 位中国大陆手机号。");
    setBusy(true);
    setError("");
    try {
      const result = reset ? await auth.resetPasswordForEmail(address)
        : signup ? await auth.signUp({ email: address, password })
          : await auth.signInWithOtp({ ...identity, options: { shouldCreateUser: true } });
      const verify = reset ? result.data?.updateUser : result.data?.verifyOtp;
      if (result.error || !verify) throw new Error();
      setChallenge({ verify });
      setCooldowns(prev => ({...prev, [channel]:60}));
      setToken("");
    } catch {
      setError(sms ? "短信未发送，请检查手机号，稍后重试或使用邮箱登录。" : "验证码未发送，请检查邮箱和网络，稍后重试。");
    } finally { setBusy(false); }
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (!client) { requestClient?.(); return; }
    if (!direct && !challenge) return send();
    setBusy(true);
    setError("");
    let verified = false;
    try {
      client.storage.choose(remember);
      const result = direct ? await auth.signInWithPassword({ email: address, password })
        : await challenge.verify(reset ? { nonce: token.trim(), password } : { token: token.trim() });
      if (result.error) throw result.error;
      verified = true;
      await onLogin(identity);
    } catch {
      setError(verified ? "验证已通过，连接暂时失败。请重试恢复登录。" : direct
        ? "登录失败，请检查邮箱、密码和网络。还没设置密码可先用验证码登录。"
        : reset || signup ? "请检查验证码和密码强度，必要时重新获取验证码。" : "验证码错误或已过期，请重新尝试。");
    } finally { setBusy(false); }
  }

  const field = "mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base";
  const link = "py-2 text-sm font-semibold text-[var(--pine)] disabled:opacity-50";
  const switcher = (next, label) => <button type="button" className={link} disabled={busy} onClick={() => change(next)}>{label}</button>;
  return <main className="reader-theme grid min-h-dvh place-items-center px-5 py-10" style={readerThemeStyle(DEFAULT_BACKGROUND_COLOR)}>
    <form className="w-full max-w-sm" onSubmit={submit} onFocusCapture={event => { if (!client && event.target.matches("input")) requestClient?.(); }}>
      <div className="mb-5"><ReaderMark /></div>
      <h1 className="text-3xl font-bold">{reset ? "设置 / 重置密码" : signup ? "注册邮箱账号" : "雅思词汇真经"}</h1>
      <p className="mt-3 mb-5 text-sm leading-6 text-slate-500">{reset ? "验证原邮箱后设置新密码，原账号和学习记录保持不变。" : signup ? "新邮箱注册时设置密码。已有账号请直接登录。" : social.length || smsEnabled ? "使用同一账号，在手机和电脑上接着学。" : "使用同一邮箱，在手机和电脑上接着学。"}</p>
      {(auth || requestClient) && <>
        {(!!social.length || sms) && !reset && !signup && !challenge && <div className="mb-5">
          {!!social.length && <ProviderButtons social={social} pending={pending} disabled={busy || connecting} start={authorize}/>}
          <p className="mt-2 text-xs leading-5 text-slate-500">已有账号？请先用原方式登录，再到「设置 → 登录方式」绑定，保留原学习进度。</p>
        </div>}
        {!reset && !signup && <div className="mb-5 grid grid-flow-col auto-cols-fr gap-1 rounded-xl bg-slate-100 p-1">
          {Object.entries(tabs).map(([v,label]) => <button type="button" key={v} aria-pressed={mode === v} disabled={busy}
            className={"rounded-lg py-2 text-sm font-bold " + (mode === v ? "bg-slate-950 text-white" : "text-slate-500")}
            onClick={() => { if (v !== mode) change(v); }}>{label}</button>)}
        </div>}
        {sms ? <PhoneInput value={mobile} disabled={busy || !!challenge} onChange={setMobile}/> : <label className="block text-sm font-bold">电子邮箱
          <input className={field} type="email" autoComplete="username" placeholder="name@example.com" maxLength={254}
            value={email} disabled={busy || !!challenge || !!accountEmail} required onChange={e => setEmail(e.target.value)} />
        </label>}
        {!sms && mode !== "otp" && <div className="mt-4">
          <label htmlFor="reader-password" className="text-sm font-bold">{direct ? "密码" : "新密码"}</label>
          <div className="relative">
            <input id="reader-password" className={field+" pr-12"} type={visible ? "text" : "password"}
              autoComplete={direct ? "current-password" : "new-password"} minLength={direct ? 1 : 8} required
              placeholder={direct ? "请输入密码" : "至少 8 位，建议组合字母和数字"} value={password}
              disabled={busy || (signup && !!challenge)} onChange={e => setPassword(e.target.value)} />
            <button type="button" aria-label={visible ? "隐藏密码" : "显示密码"} className="absolute right-1 bottom-1 p-3" onClick={() => setVisible(!visible)}>
              {visible ? <EyeOff size={18}/> : <Eye size={18}/>}
            </button>
          </div>
        </div>}
        {challenge && <div className="mt-4">
          <label className="block text-sm font-bold">{sms ? "短信验证码" : "邮箱验证码"}
            <input className={field} inputMode="numeric" autoComplete="one-time-code" required maxLength={12}
              value={token} disabled={busy} onChange={e => setToken(e.target.value)} />
          </label>
          <div className="flex justify-between">
            {switcher(mode,"重新填写")}
            <button className={link} type="button" disabled={busy || !!cooldown} onClick={send}>{cooldown ? cooldown + " 秒后可重发" : "重新发送"}</button>
          </div>
        </div>}
        <div className="mt-3 flex flex-wrap items-center justify-between text-sm">
          {!accountEmail && <label className="flex items-center gap-2 py-2"><input type="checkbox" checked={remember} disabled={busy} onChange={e=>setRemember(e.target.checked)}/>保持登录</label>}
          {direct && switcher("reset","设置 / 忘记密码？")}
        </div>
        <button disabled={connecting || busy || (!direct && !challenge && !!cooldown)} type="submit"
          className="mt-3 w-full rounded-xl bg-slate-950 px-4 py-3 font-semibold text-white disabled:opacity-60">
          {connecting ? "正在连接…" : busy ? "请稍候…" : direct ? "登录" : challenge ? reset ? "确认设置密码" : signup ? "验证并注册" : "验证并登录" : cooldown ? cooldown + " 秒后可发送" : "获取验证码"}
        </button>
        {!accountEmail && !sms && <div className="mt-2 flex flex-wrap justify-between">
          {signup || reset ? switcher("password","返回登录") : switcher("signup","注册新账号")}
          {mode === "otp" && switcher("reset","设置密码")}
        </div>}
        {mode === "otp" && <p className="text-sm text-slate-500">首次验证后自动注册。登录后可在「设置 → 账号与数据」中设置密码。</p>}
        {sms && <p className="mt-3 text-sm leading-6 text-slate-500">未绑定的手机号首次验证后会创建新账号，原账号的记录和权益不会自动转入。</p>}
      </>}
      {(error || message) && <p className="mt-3 text-sm leading-6 text-orange-700" role="alert">{error || message}</p>}
      {onRestore && (message || error) && <button type="button" className={link} disabled={busy} onClick={onRestore}>重试恢复登录</button>}
      <button type="button" className={"mt-3 w-full "+link} disabled={busy} onClick={cancel || onLocal}>{cancel ? "返回设置" : "仅在本机学习"}</button>
    </form>
  </main>;
}

export default function AccountGate({ loadClient, resume, env, social }) {
  const [client, setClient] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [account, setAccount] = useState(null);
  const [editing, setEditing] = useState(false);
  const [bindingResult, setBindingResult] = useState(null);
  const [loading, setLoading] = useState(!!loadClient && resume);
  const [message, setMessage] = useState(loadClient ? "" : "此站尚未配置 CloudBase。可以继续本机学习，记录保留在当前浏览器。");
  const auth = client?.auth;
  const requestClient = useCallback(() => {
    if (!loadClient) return;
    return loadClient().then(client=>{
      setClient(client);
      setMessage("");
      return client;
    }).catch(() => {
      setLoading(false);
      setMessage("无法连接登录服务，请检查网络后重试。");
    }).finally(() => setConnecting(false));
  }, [loadClient]);
  useEffect(() => { if (resume) requestClient(); }, [resume, requestClient]);
  function activate() {
    if (loadClient && !connecting) { setConnecting(true); return requestClient(); }
  }
  const connect = useCallback(async (identity, active = () => true) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (!active()) return;
      try {
        // getSession asks the SDK to renew expired tokens and uses its cached user.
        const result = await auth.getSession();
        if (result.error) throw result.error;
        const session = result.data?.session;
        if (!session && !identity) return false;
        const user = session?.user;
        if (!matchesLogin(user, identity)) throw new Error();
        if (!active()) return;
        const { cloudTransport } = await import("./transport.js");
        if (!active()) return;
        const uid = String(user.id);
        const owner = "cloudbase:" + env + ":" + uid;
        setMessage("");
        setEditing(false);
        setAccount(previous => previous?.userId === owner ? previous : {
          userId: owner, cloudUid:uid, agent: client.agent, email: user.email || "",
          displayName: user.email ? "邮箱账号" : "学习账号 · " + uid.slice(-6),
          learningRpc: async p => {
            const {data,error}=await client.db.rpc("reader_learning",{p_uid:uid,p});
            if(error||!data)throw Error("云端未连接，本机内容保留，请稍后再试");
            if(data.error==="conflict")throw Error("另一台设备已更新，请重新读取后核对");
            if(data.error==="size")throw Error("内容过大，请精简后再同步");
            if(data.error)throw Error("邀请码无效、过期或已被使用");
            return data;
          },
          chatReceive: async (id,stop) => {
            const result=await client.db.rpc("reader_chat_receive",{p_id:id,p_stop:stop});
            if(result.error)throw Error("无法接收分段回答");
            return result.data;
          },
          coachProfile: import.meta.env.VITE_COACH_PROFILE_SYNC === "true" ? async (action,profile) => {
            const result = await client.db.rpc("reader_coach_profile",{p_uid:uid,p_action:action,p_input:profile});
            if (result.error) throw Error("云端偏好不可用");
            return result.data;
          } : undefined,
          transport: cloudTransport(client.db, uid, owner, client.syncOrders),
          managePassword: user.email ? () => setEditing("password") : undefined,
          manageProviders: social.length || smsEnabled ? () => setEditing("providers") : undefined,
          async signOut() {
            try {
              const result = await auth.signOut();
              if (result?.error) throw result.error;
              setAccount(null);
            } catch { window.alert("退出失败，请检查网络后重试。"); }
          },
        });
        return uid;
      } catch (e) {
        if (!navigator.onLine || attempt === 2) throw e;
        await new Promise(resolve => setTimeout(resolve, 450 * (attempt + 1)));
      }
    }
  }, [auth, client, env, social]);

  const restore = useCallback(async (active = () => true, result = null) => {
    try {
      if (result?.error && !result.uid) {
        if (active()) setMessage(result.error);
        return;
      }
      const connected = await connect(null, active);
      if (!active()) return;
      if (!connected) setMessage(result ? result.error || "登录已过期，请重新登录。" : "");
      else if (result?.uid === connected) {
        setBindingResult(result);
        setEditing("providers");
      }
    } catch {
      if (active()) setMessage("暂时无法恢复登录，请重试或重新登录。本机学习记录仍保留。");
    } finally { if (active()) setLoading(false); }
  }, [connect]);

  useEffect(() => {
    if (!auth) return;
    let alive = true;
    const { data } = auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        alive = false;
        setLoading(false);
        setEditing(false);
        setAccount(null);
      }
      if ((event === "SIGNED_IN" || event === "TOKEN_REFRESHED") && session?.user?.id) {
        setAccount(previous => previous?.transport && previous.userId !== "cloudbase:" + env + ":" + session.user.id ? null : previous);
      }
    });
    if (resume) queueMicrotask(() => { if (alive) restore(() => alive, client.socialResult); });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, [auth, client, env, restore, resume]);

  useEffect(() => {
    if (!auth || account || !message) return;
    let active = true;
    const reconnect = () => restore(() => active);
    window.addEventListener("online", reconnect);
    return () => { active = false; window.removeEventListener("online", reconnect); };
  }, [account, auth, message, restore]);

  if (loading) return <div className="grid min-h-dvh place-items-center" role="status">正在恢复登录…</div>;
  if (account) return <>
    <div className="contents" inert={editing && !!account.transport}><App key={account.userId} currentUser={account} signOutPath="#sign-out" /></div>
    {editing === "providers" && account.transport && <LinkedAccounts client={client} social={social}
      key={account.cloudUid} uid={account.cloudUid} result={bindingResult} smsEnabled={smsEnabled}
      close={() => { setEditing(false); setBindingResult(null); }}/>}
    {editing === "password" && account.transport && <div role="dialog" aria-modal="true" aria-label="设置密码" className="fixed inset-0 z-[100] overflow-auto">
      <Login client={client} accountEmail={account.email} onLogin={connect} cancel={() => setEditing(false)} />
    </div>}
  </>;
  return <Login social={social} connecting={connecting} requestClient={loadClient && activate} client={client} onLogin={connect} message={message} onRestore={auth ? () => { setLoading(true); restore(); } : loadClient && activate} onLocal={() => setAccount({
    userId: "portable", loginLabel: social.length || smsEnabled ? "账号登录" : "邮箱登录", localOnly: true, showLogin: () => setAccount(null),
  })} />;
}
