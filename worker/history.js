import { z } from "zod";
import { eventSchema } from "../src/services/backup.js";
import { chinaDateKey, shiftDateKey } from "../src/studyStats.js";
import { failure, json } from "./auth.js";

const batch = z.array(eventSchema).min(1).max(100);
const size = value => new TextEncoder().encode(value).length;
function totals(events) {
  const days = {};
  for (const event of events) {
    if (!event.occurredAt) continue;
    const day = chinaDateKey(event.occurredAt);
    const row = days[day] ??= { views: 0, attempts: 0, correct: 0 };
    if (event.type === "word_viewed") row.views++;
    else { row.attempts++; if (event.correct) row.correct++; }
  }
  return JSON.stringify(days);
}

// Changing a page also advances its sequence. A reader that saw its previous
// version receives the full page again and merges by immutable event ID.
export async function append(db, owner, payload) {
  if (owner !== payload.owner) return failure("登录账号已切换", 403);
  const parsed = batch.safeParse(payload.events);
  if (!parsed.success || size(JSON.stringify(parsed.data)) > 240000) return failure("学习记录格式或大小有误");
  const incoming = parsed.data;
  const day = chinaDateKey();
  for (let attempt = 0; attempt < 4; attempt++) {
    const last = await db.prepare("SELECT seq, part, events FROM history WHERE user_id=? AND day=? ORDER BY part DESC LIMIT 1")
      .bind(owner, day).first();
    const events = new Map((last?.events ? JSON.parse(last.events) : []).map(event => [event.id, event]));
    for (const event of incoming) events.set(event.id, event);
    let items = [...events.values()];
    const split = last?.events === null || items.length > 500 || size(JSON.stringify(items)) > 480000;
    if (split) items = incoming;
    const data = JSON.stringify(items);
    if (data !== last?.events) {
      const result = await db.prepare(`INSERT INTO history (user_id,day,part,events,totals,count) VALUES (?,?,?,?,?,?)
        ON CONFLICT(user_id,day,part) DO UPDATE SET seq=excluded.seq, events=excluded.events, totals=excluded.totals,
        count=excluded.count WHERE history.seq=? AND history.object_key IS NULL`)
        .bind(owner, day, (last?.part ?? 0) + Number(split), data, totals(items), items.length, split ? -1 : last?.seq ?? -1).run();
      if (!result.meta.changes) continue;
    }
    return json({ saved: true, accepted: incoming.length });
  }
  return failure("学习记录正在更新，请重试", 409);
}

export async function history(env, owner, after) {
  if (!Number.isSafeInteger(after) || after < 0) return failure("记录位置无效");
  const page = await env.DB.prepare(`SELECT seq,events,object_key,count,
    EXISTS(SELECT 1 FROM history n WHERE n.user_id=h.user_id AND n.seq>h.seq) AS more
    FROM history h WHERE user_id=? AND seq>? ORDER BY seq LIMIT 1`).bind(owner, after).first();
  if (!page) return json({ owner, events: [], cursor: after, more: false });
  const data = page.events ?? await (await env.BOOKS.get(page.object_key))?.text();
  const events = data && JSON.parse(data);
  if (!events || events.length !== page.count) return failure("历史归档读取不完整，请重试", 503);
  return json({ owner, events, cursor: page.seq, more: Boolean(page.more) });
}

export async function maintain({ DB: db, BOOKS: bucket }, now) {
  const day = chinaDateKey(now);
  await db.prepare("DELETE FROM sessions WHERE expires <= ?").bind(now).run();
  const pages = await db.prepare("SELECT seq,user_id,events FROM history WHERE object_key IS NULL AND day < ? ORDER BY day LIMIT 8")
    .bind(shiftDateKey(day, -7)).all();
  for (const row of pages.results) {
    const key = "users/" + encodeURIComponent(row.user_id) + "/history/" + row.seq + ".json";
    const written = await bucket.put(key, row.events);
    if (!written || written.size !== size(row.events)) throw new Error("归档写入失败");
    await db.prepare("UPDATE history SET events=NULL, object_key=? WHERE seq=? AND object_key IS NULL").bind(key, row.seq).run();
  }
  const pending = await db.prepare("SELECT user_id FROM user_states WHERE backup_day < ? AND backup_version < version ORDER BY backup_day LIMIT 10")
    .bind(day).all();
  for (const { user_id: owner } of pending.results) {
    const [state, books] = await db.batch([
      db.prepare("SELECT state_json, version FROM user_states WHERE user_id=?").bind(owner),
      db.prepare("SELECT id,object_key FROM custom_books WHERE user_id=?").bind(owner),
    ]);
    const { state_json, version } = state.results[0];
    const key = "users/" + encodeURIComponent(owner) + "/snapshots/" + day + "-" + version + ".json";
    const data = JSON.stringify({ owner, version, state: JSON.parse(state_json), books: books.results });
    const written = await bucket.put(key, data);
    if (!written || written.size !== size(data)) throw new Error("云端快照失败");
    await db.prepare("UPDATE user_states SET backup_version=?,backup_day=? WHERE user_id=? AND backup_version<?")
      .bind(version, day, owner, version).run();
  }
}
