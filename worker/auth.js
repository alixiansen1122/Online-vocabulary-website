const bytes = s => new TextEncoder().encode(s);
const hex = data => Array.from(new Uint8Array(data), b => b.toString(16).padStart(2, "0")).join("");
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async token => hex(await crypto.subtle.digest("SHA-256", bytes(token)));
const lifetime = 30 * 86400;

export function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", ...headers } });
}
export const failure = (error, status = 400) => json({ error }, status);
function cookie(request) {
  const secure = new URL(request.url).protocol === "https:";
  const name = secure ? "__Host-reader" : "reader-local";
  const token = request.headers.get("cookie")?.split(";").map(s => s.trim()).find(s => s.startsWith(name + "="))?.slice(name.length + 1);
  return {
    token,
    set: value => ({ "Set-Cookie": name + "=" + value + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
      (value ? lifetime : 0) + (secure ? "; Secure" : "") }),
  };
}
function account(row) {
  return { userId: row.user_id, displayName: row.login, email: "", admin: row.admin === 1 };
}

export async function current(request, env) {
  const { token } = cookie(request);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const row = await env.DB.prepare(`SELECT a.user_id, a.login, a.admin FROM sessions s
    JOIN accounts a ON a.user_id = s.user_id WHERE s.token_hash = ? AND s.expires > ?`)
    .bind(await digest(token), Date.now()).first();
  return row && account(row);
}

export async function logout(request, env) {
  const { token, set } = cookie(request);
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await digest(token)).run();
  return json({ ok: true }, 200, set(""));
}

// The browser already stretched the password. Use a separate random salt and a
// Worker-only pepper so a database export alone cannot be used to authenticate.
async function verifier(proof, salt, secret) {
  const key = await crypto.subtle.importKey("raw", bytes(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const material = await crypto.subtle.sign("HMAC", key, bytes(proof));
  const password = await crypto.subtle.importKey("raw", material, "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: bytes(salt), iterations: 20000 }, password, 256));
}
async function verified(request, env, token, action) {
  if (!token || typeof token !== "string" || token.length > 2048) return false;
  const body = new FormData();
  body.set("secret", env.TURNSTILE_SECRET_KEY);
  body.set("response", token);
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) body.set("remoteip", ip);
  const result = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
  if (!result.ok) return false;
  const data = await result.json();
  return data.success === true && data.hostname === new URL(request.url).hostname && data.action === action;
}

export async function authenticate(request, env, action, body) {
  if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY || !env.AUTH_SECRET) return failure("账号服务尚未配置", 503);
  const login = typeof body.login === "string" ? body.login.normalize("NFKC").trim().toLowerCase() : "";
  if (!/^[\p{L}\p{N}_.-]{3,40}$/u.test(login) && !(login.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login))) {
    return failure("请使用 3 至 40 个字符的用户名或邮箱地址");
  }
  if (typeof body.proof !== "string" || !/^[a-f0-9]{64}$/.test(body.proof)) return failure("密码格式错误");
  if (!await verified(request, env, body.token, action)) return failure("人机验证未通过，请重试", 403);
  const db = env.DB;
  const create = action === "register";
  const row = create ? { user_id: "cf:" + crypto.randomUUID(), login, salt: random(), admin: 0 }
    : await db.prepare("SELECT * FROM accounts WHERE login = ?").bind(login).first();
  const hash = await verifier(body.proof, row?.salt ?? random(), env.AUTH_SECRET);
  if (create) {
    const result = await db.prepare("INSERT INTO accounts (user_id, login, salt, verifier, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(login) DO NOTHING")
      .bind(row.user_id, login, row.salt, hash, Date.now()).run();
    if (!result.meta.changes) return failure("该账号名已被使用", 409);
  } else if (!row || !crypto.subtle.timingSafeEqual(bytes(hash), bytes(row.verifier))) {
    return failure("账号或密码错误", 401);
  }
  const token = random();
  await db.prepare("INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)")
    .bind(await digest(token), row.user_id, Date.now() + lifetime * 1000).run();
  return json({ user: account(row) }, 200, cookie(request).set(token));
}
