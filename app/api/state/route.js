import { getAppUser } from "../../app-auth.js";
import { ensureDatabase, getBooksBucket, getD1 } from "../../../db/runtime.js";
import { readState, writeState } from "./service.js";

export const dynamic = "force-dynamic";

async function withUser(action) {
  const user = await getAppUser();
  if (!user) return Response.json({ error: "请先使用 ChatGPT 登录" }, { status: 401 });
  try {
    await ensureDatabase();
    return await action({ user, db: getD1(), bucket: getBooksBucket() });
  } catch {
    return Response.json({ error: "云端暂时不可用，本机数据已保留" }, { status: 503 });
  }
}

export async function GET(request) {
  if (request && new URL(request.url).searchParams.has("profile")) {
    return withUser(({ user }) => Response.json({
      userId: user.userId, email: user.email, displayName: user.displayName,
    }, { headers: { "Cache-Control": "no-store" } }));
  }
  return withUser(readState);
}

export async function PUT(request) {
  return withUser(async context => {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 32 * 1024 * 1024) {
      return Response.json({ error: "同步数据过大" }, { status: 413 });
    }
    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      return Response.json({ error: "同步数据格式不正确" }, { status: 400 });
    }
    return writeState(context, payload);
  });
}
