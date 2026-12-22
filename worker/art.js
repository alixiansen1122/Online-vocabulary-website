import { failure, json } from "./auth.js";

export async function artRequest(env, user, body) {
  if (!body || body.owner !== user.userId) return failure("账号已改变", 403);
  const { action, term, shared, revision, data, signature } = body;
  const db = env.DB;
  const owner = user.userId;
  const scope = shared ? "public" : owner;
  const canPublish = async () => user.admin || !!await db.prepare("SELECT user_id FROM art_publishers WHERE user_id=?").bind(owner).first();
  if (action === "index") {
    const result = await db.prepare("SELECT term,revision,signature,previous IS NOT NULL AS undo,scope='public' AS shared FROM reader_art WHERE scope IN (?, 'public')").bind(owner).all();
    return json({ publisher: await canPublish(), rows: result.results });
  }
  if (typeof term !== "string" || !term.trim() || term.length > 180 || typeof shared !== "boolean") return failure("词条无效");
  if (action !== "read" && shared && !await canPublish()) return failure("需要图库管理员权限", 403);
  const row = await db.prepare("SELECT * FROM reader_art WHERE scope=? AND term=?").bind(scope,term).first();
  if ((row?.revision ?? null) !== revision) return failure("图片已更新，请刷新图册", 409);
  if (action === "read") {
    if (!row) return failure("未找到图片", 404);
    const file = await env.BOOKS.get("art/" + row.revision);
    return file ? json({ data: await file.text() }) : failure("图片暂时无法读取",503);
  }
  let change;
  let id;
  if (action === "save") {
    if (!/^[01]{64}$/.test(signature) || typeof data !== "string" || data.length > 180000 || !/^UklGR[A-Za-z0-9+/]+={0,2}$/.test(data)) return failure("请上传压缩后的 WebP");
    const bytes = atob(data);
    if (bytes.slice(8,12) !== "WEBP") return failure("图片格式无效");
    id = crypto.randomUUID();
    await env.BOOKS.put("art/" + id, data);
    change = row
      ? db.prepare("UPDATE reader_art SET previous=revision,previous_signature=signature,revision=?,signature=? WHERE scope=? AND term=? AND revision=?").bind(id,signature,scope,term,revision)
      : db.prepare("INSERT OR IGNORE INTO reader_art(scope,term,revision,signature) SELECT ?,?,?,? WHERE (SELECT count(*) FROM reader_art WHERE scope=?)<?").bind(scope,term,id,signature,scope,shared?5000:120);
  } else if (action === "undo" && row?.previous) {
    change = db.prepare("UPDATE reader_art SET revision=previous,signature=previous_signature,previous=revision,previous_signature=signature WHERE scope=? AND term=? AND revision=?").bind(scope,term,revision);
  } else if (action === "reset" && row) {
    change = db.prepare("DELETE FROM reader_art WHERE scope=? AND term=? AND revision=?").bind(scope,term,revision);
  } else return failure("无效操作");
  if (!(await change.run()).meta.changes) {
    if (id) await env.BOOKS.delete("art/" + id);
    return failure("版本冲突或图册已满，请刷新图册",409);
  }
  if (action === "reset") await env.BOOKS.delete([row.revision,row.previous].filter(Boolean).map(key=>"art/"+key));
  if (action === "save" && row?.previous) await env.BOOKS.delete("art/" + row.previous);
  return json({ saved:true });
}
