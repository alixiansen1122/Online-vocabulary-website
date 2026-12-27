import { useEffect, useState } from "react";
import { currentPhone, mainlandPhone, requestBinding } from "./phone.js";

export function PhoneInput({ value, disabled, onChange }) {
  return <label className="block text-sm font-bold">手机号码
    <span className="mt-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 focus-within:ring-2 focus-within:ring-[var(--pine)]">
      <span className="border-r border-slate-200 pr-3 text-base">+86</span>
      <input type="tel" inputMode="tel" autoComplete="tel-national" maxLength={22} required
        placeholder="请输入中国大陆手机号" className="min-w-0 flex-1 bg-transparent py-3 text-base font-normal outline-none"
        value={value} disabled={disabled} onChange={e => onChange(e.target.value)} />
    </span>
  </label>;
}

export function PhoneBinding({ auth, uid, pending, setPending }) {
  const [bound, setBound] = useState(null);
  const [value, setValue] = useState("");
  const [token, setToken] = useState("");
  const [verify, setVerify] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    currentPhone(auth, uid).then(number => { if (alive) setBound(number); })
      .catch(() => { if (alive) setError("暂时无法确认手机号，请重新打开登录方式。"); });
    return () => { alive = false; };
  }, [auth, uid]);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function submit(event) {
    event.preventDefault();
    if (pending || bound !== "" || (!verify && cooldown)) return;
    const phone = mainlandPhone(value);
    if (!phone) return setError("请填写正确的 11 位中国大陆手机号。");
    setPending("phone");
    setError("");
    try {
      if (verify) setBound(await verify(token.trim()));
      else {
        const confirm = await requestBinding(auth, uid, phone);
        setVerify(() => confirm);
        setCooldown(60);
      }
    } catch {
      setError(verify ? "未能确认绑定。请核对验证码，并确保手机号未绑定其他账号。" : "未能发送短信，请核对当前账号和手机号后稍后重试。");
    } finally { setPending(""); }
  }

  if (bound === null) return <p className="mt-4 text-sm" role={error ? "alert" : "status"}>{error || "正在确认手机号…"}</p>;
  if (bound) return <p className="mt-4 text-sm font-semibold" role="status">手机号已绑定 · 尾号 {bound.slice(-4)}</p>;
  return <form onSubmit={submit} className="mt-4 grid gap-3 border-t border-slate-200 pt-4">
    <PhoneInput value={value} disabled={!!pending || !!verify} onChange={setValue}/>
    {verify && <>
      <label className="text-sm font-bold">短信验证码
        <input autoComplete="one-time-code" inputMode="numeric" required maxLength={12} value={token}
          disabled={!!pending} onChange={e => setToken(e.target.value)}
          className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-base"/>
      </label>
      <button type="button" disabled={!!pending} onClick={() => { setVerify(null); setToken(""); setError(""); }}
        className="justify-self-start text-sm text-[var(--pine)]">重新填写或重发</button>
    </>}
    {error && <p role="alert" className="text-sm text-orange-700">{error}</p>}
    <button type="submit" disabled={!!pending || (!verify && !!cooldown)}
      className="rounded-xl bg-slate-950 px-3 py-3 text-sm font-bold text-white disabled:opacity-60">
      {pending === "phone" ? "请稍候…" : verify ? "确认绑定手机号" : cooldown ? cooldown + " 秒后可重发" : "获取短信验证码"}
    </button>
  </form>;
}
