// Only CloudBase manages provider credentials and maps social identities to reader UIDs.
export const providers = [
  { id: "qq", label: "QQ", host: "graph.qq.com" },
  { id: "wx_open", label: "微信", host: "open.weixin.qq.com" },
];
const key = env => "reader.oauth." + env;
const maxAge = 10 * 60 * 1000;
const invalid = "授权已过期或与当前标签页不匹配，请重新操作。";

export function checkedUrl(uri, provider, env, region) {
  // CloudBase can encode the complete URL, including its protocol.
  const url = new URL(/^https%3a/i.test(uri) ? decodeURIComponent(uri) : uri);
  const hosts = [provider.host, env + ".api.tcloudbasegateway.com", env + "." + region + ".tcb-api.tencentcloudapi.com"];
  if (url.protocol !== "https:" || url.username || url.password || url.port || !hosts.includes(url.hostname)) {
    throw Error("授权地址无效");
  }
  return url.href;
}

export async function beginSocial(client, provider, { remember, uid = "" }, page = window) {
  const { env, region, storage, auth } = client;
  if (!providers.includes(provider)) throw Error("未知登录方式");
  const state = "reader" + crypto.randomUUID().replaceAll("-", "");
  const redirect = page.location.origin + page.location.pathname;
  const {uri} = await auth.genProviderRedirectUri({
    provider_id: provider.id, provider_redirect_uri: redirect, state,
  });
  const href = checkedUrl(uri, provider, env, region);
  if (!uid) storage.choose(remember);
  // No codes, tokens or provider credentials are persisted by the reader.
  page.sessionStorage.setItem(key(env), JSON.stringify({
    state, redirect, provider:provider.id, uid, created:Date.now(),
  }));
  // Returning via Back can restore a frozen page with both buttons still busy.
  page.addEventListener?.("pageshow", event => {
    if (event.persisted) {
      page.sessionStorage.removeItem(key(env));
      page.location.reload();
    }
  }, {once:true});
  page.location.assign(href);
}

// Consume before SDK initialization. Never exchange an unsolicited code or a replay.
export function takeCallback(env, enabled, page = window) {
  const url = new URL(page.location.href);
  const q = new URLSearchParams(url.search);
  const hasResult = q.has("code") || q.has("error") || q.has("error_description") || q.has("error_code");
  if (!q.get("state")?.startsWith("reader") && !(hasResult && (q.has("state") || q.has("provider")))) return null;
  for (const name of ["code","state","provider","error","error_description","error_code"]) url.searchParams.delete(name);
  page.history.replaceState(page.history.state, "", url.href);
  let request;
  try {
    request = JSON.parse(page.sessionStorage.getItem(key(env)));
    if (!request || q.getAll("state").length !== 1 || request.state !== q.get("state")) return {error:invalid};
    page.sessionStorage.removeItem(key(env));
  } catch { return {error:invalid}; }
  const provider = enabled.find(p => p.id === request.provider);
  const age = Date.now() - request.created;
  if (!provider || typeof request.uid !== "string" || !(age >= 0 && age < maxAge) || request.redirect !== url.origin + url.pathname ||
      q.getAll("provider").some(id => id !== request.provider)) return {error:invalid};
  const code = q.get("code");
  if (!code || q.has("error") || q.has("error_description") || q.has("error_code")) {
    return {uid:request.uid, error:provider.label + "授权已取消或未完成，可以重新尝试。"};
  }
  if (q.getAll("code").length !== 1 || code.length > 2048) return {error:invalid};
  return {provider, code, redirect:request.redirect, uid:request.uid};
}

async function requireOwner(auth, uid) {
  const {data, error} = await auth.getSession();
  const user = data?.session?.user;
  if (error || !user?.id || user.is_anonymous || String(user.id) !== uid) throw Error("账号已切换");
}

export async function finishSocial(auth, callback) {
  const {provider, uid, code, redirect} = callback;
  if (callback.error) return callback;
  try {
    if (uid) await requireOwner(auth, uid);
    const {provider_token} = await auth.grantProviderToken({
      provider_id:provider.id, provider_code:code, provider_redirect_uri:redirect,
    });
    if (!provider_token) throw Error("授权失败");
    if (uid) {
      await requireOwner(auth, uid);
      await auth.bindWithProvider({provider_token});
      return {uid, notice:provider.label + "已绑定，之后可直接登录此账号。"};
    }
    await auth.signInWithProvider({provider_token});
    return {signedIn:true};
  } catch (error) {
    if (uid) return {uid, error:provider.label+"绑定失败，请确认当前账号未切换，且该身份未绑定其他账号。"};
    const missing = ["not_found","user_not_found"].includes(error?.error || error?.code);
    return {error:missing ? "请先用邮箱注册或登录，再到「设置 → 登录方式」绑定"+provider.label+"。"
      : provider.label + "登录未完成，请重新授权或使用邮箱登录。"};
  }
}
