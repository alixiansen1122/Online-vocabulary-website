import { studioRequest } from "./studio.js";
import { artRequest } from "./art.js";
import standalone from "./standalone.js";
import { authenticate, current, logout, failure, json } from "./auth.js";
import { append, history, maintain } from "./history.js";
import { readState, writeState } from "../app/api/state/service.js";
import { chinaDateKey } from "../src/studyStats.js";

async function payload(request, limit) {
  if (Number(request.headers.get("content-length")) > limit) return null;
  let length = 0;
  let raw = "";
  const decoder = new TextDecoder();
  for await (const chunk of request.body ?? []) {
    length += chunk.byteLength;
    if (length > limit) return null;
    raw += decoder.decode(chunk, { stream: true });
  }
  try { return JSON.parse(raw + decoder.decode()); } catch { return null; }
}

async function api(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (!path.startsWith("/api/") || path === "/api/examples") return standalone.fetch(request, env);
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  if (method !== "GET") {
    if (request.headers.get("Origin") !== url.origin || request.headers.get("content-type")?.split(";")[0] !== "application/json") {
      return failure("请求来源无效", 403);
    }
    const auth = path === "/api/register" || path === "/api/login";
    const limiter = auth ? env.AUTH_LIMIT : env.WRITE_LIMIT;
    if (!(await limiter.limit({ key: ip })).success) return failure("操作过于频繁，请稍后重试", 429);
    if (auth && method === "POST") {
      const body = await payload(request, 5000);
      return body ? authenticate(request, env, path.slice(5), body) : failure("请求无效");
    }
    if (path === "/api/logout" && method === "POST") return logout(request, env);
  }
  const user = await current(request, env);
  if (path === "/api/me" && method === "GET") return json({ user, siteKey: env.TURNSTILE_SITE_KEY });
  if (!user) return failure("请重新登录", 401);
  const db = env.DB;
  if (path === "/api/studio" && method === "POST") return studioRequest(env,user,await payload(request,1000000));
  if (path === "/api/art" && method === "POST") return artRequest(env, user, await payload(request, 185000));
  if (path === "/api/state") {
    const context = { user, db, bucket: env.BOOKS };
    if (method === "GET") return readState(context);
    if (method === "PUT") {
      const body = await payload(request, 16 * 1024 * 1024);
      if (body?.protocol !== 2) return failure("请检查同步数据格式和大小");
      return writeState(context, body);
    }
  }
  if (path === "/api/stats") {
    if (method === "GET") return history(env, user.userId, Number(url.searchParams.get("after")));
    if (method === "POST") {
      const body = await payload(request, 256000);
      return body ? append(db, user.userId, body) : failure("记录过大或格式错误");
    }
  }
  if (path === "/api/admin" && method === "GET") {
    if (!user.admin) return failure("需要管理员权限", 403);
    const data = await db.prepare(`SELECT (SELECT count(*) FROM accounts) AS users,
      (SELECT count(DISTINCT user_id) FROM history WHERE day=?) AS active,
      (SELECT count(*) FROM history WHERE object_key IS NOT NULL) AS archives,
      (SELECT count(*) FROM user_states WHERE backup_version>0) AS backups`).bind(chinaDateKey()).all();
    return json({ ...data.results[0], size: data.meta.size_after });
  }
  return failure("未找到接口", 404);
}

export default {
  async fetch(request, env) {
    try { return await api(request, env); }
    catch (error) {
      console.error("Reader service", new URL(request.url).pathname, error.name);
      return failure("云服务暂时不可用，请稍后重试", 503);
    }
  },
  async scheduled(event, env) { await maintain(env, event.scheduledTime); },
};
