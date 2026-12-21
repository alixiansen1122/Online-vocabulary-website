import { z } from "zod";
import { checkedState } from "../../../src/services/backup.js";
import { changeSchema, emptyMeta, replay } from "../../../src/core/changes.ts";

const MAX_STATE = 4 * 1024 * 1024;
const MAX_BOOK = 12 * 1024 * 1024;
const bytes = text => new TextEncoder().encode(text).byteLength;
const batch = z.object({
  writer: z.uuid(),
  changes: z.array(changeSchema.extend({ seq: z.number().int().positive() })).min(1).max(500),
});
const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const conflict = () => json({ error: "云端学习数据已更新，请重新合并" }, 409);

function parseRow(row) {
  // Never turn a corrupt snapshot into an empty state that could overwrite the original.
  const { _sync, ...raw } = row ? JSON.parse(row.state_json) : {};
  return { state: checkedState(raw, { resume: true }), meta: _sync ?? emptyMeta() };
}

function profile(db, user) {
  return db.prepare(`INSERT INTO profiles (user_id, email, display_name) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET email = excluded.email,
    display_name = excluded.display_name, updated_at = CURRENT_TIMESTAMP`)
    .bind(user.userId, user.email.toLowerCase(), user.displayName);
}

async function snapshot(db, user) {
  const [state, books] = await db.batch([
    db.prepare("SELECT state_json, version, updated_at FROM user_states WHERE user_id = ?").bind(user.userId),
    db.prepare("SELECT id, object_key FROM custom_books WHERE user_id = ? ORDER BY updated_at, rowid").bind(user.userId),
  ]);
  return { row: state.results[0], books: books.results };
}

export async function readState({ db, bucket, user }) {
  const { row, books } = await snapshot(db, user);
  try {
    const { state, meta } = parseRow(row);
    // All referenced objects must be present. Missing R2 objects are not deletions.
    state.customBooks = await Promise.all(books.map(async ({ id, object_key }) => {
      const object = await bucket.get(object_key);
      if (!object) throw new Error("词书读取失败");
      const book = JSON.parse(await object.text());
      if (book.id !== id) throw new Error("词书编号不一致");
      return book;
    }));
    if (books.length && !row) throw new Error("缺少云端版本");
    await profile(db, user).run();
    return json({
      protocol: 2, owner: user.userId, hasState: Boolean(row), state: row ? state : null,
      version: row?.version ?? 0, updatedAt: row?.updated_at ?? null, meta,
      user: { email: user.email, displayName: user.displayName },
    });
  } catch {
    return json({ error: "云端数据读取不完整，已保留本机数据，请重试" }, 503);
  }
}

function applyBatch(payload, state, meta, updates) {
  const { writer, changes } = batch.parse(payload);
  let seq = meta.writers[writer] ?? 0;
  const fresh = [];
  for (const change of changes) {
    if (change.seq <= seq) throw new Error("重复或乱序的变更");
    seq = change.seq;
    const { section, key, value } = change;
    if (change.attempt && section !== "spellingRecords") throw new Error("无效的拼写事件");
    if (section === "customBooks") {
      if (value !== null && value?.id !== key) throw new Error("词书编号不一致");
      updates.set(key, value);
    } else {
      if (section === "familyWords" && value !== null && value?.id !== key) throw new Error("拓展词编号不一致");
      if (section === "viewed" && value !== null && !Number.isSafeInteger(value)) throw new Error("无效的学习时间");
      if (section === "favorites" && value !== null && value !== true) throw new Error("无效的收藏操作");
      if (section === "notes" && value !== null && value?.format !== "rich-text") throw new Error("无效的笔记");
      fresh.push(change);
    }
  }
  meta.writers[writer] = seq;
  return checkedState(replay(state, fresh, meta), { resume: true });
}

export async function writeState({ db, bucket, user }, payload) {
  if (!Number.isSafeInteger(payload?.version) || payload.version < 0) return conflict();
  if (payload.protocol === 2 && payload.owner !== user.userId) return json({ error: "登录账号已切换" }, 403);
  const { row, books } = await snapshot(db, user);
  if ((row?.version ?? 0) !== payload.version) return conflict();
  const { state: previous, meta } = parseRow(row);
  const updates = new Map();
  let state;
  try {
    if (payload.protocol === 2) {
      state = applyBatch(payload, previous, meta, updates);
    } else {
      // Older clients still send a full snapshot. Only accept it at the exact version they read.
      if (!payload.state || !Array.isArray(payload.state.favorites)) throw new Error("学习数据不完整");
      state = checkedState({ ...payload.state, noteConflicts: previous.noteConflicts }, { resume: true });
      if (payload.syncBooks === true) {
        if (!Array.isArray(payload.customBooks)) throw new Error("词书不完整");
        for (const book of books) updates.set(book.id, null);
        for (const book of payload.customBooks) updates.set(book.id, book);
      }
      const oldIds = new Set(previous.favorites), nextIds = new Set(state.favorites);
      for (const id of new Set([...oldIds, ...nextIds])) {
        if (oldIds.has(id) !== nextIds.has(id)) meta.favorites[id] = Date.now();
      }
    }
    const ids = new Set(books.map(item => item.id));
    for (const [id, book] of updates) {
      if (book === null) ids.delete(id);
      else {
        if (!id || id.length > 200 || id.trim() !== id) throw new Error("无效的词书编号");
        checkedState({ customBooks: [book] });
        if (bytes(JSON.stringify(book)) > MAX_BOOK) throw new Error("词书过大");
        ids.add(id);
      }
    }
    if (ids.size > 30) throw new Error("词书数量超出上限");
  } catch (error) {
    return json({ error: error instanceof z.ZodError ? "增量数据格式不正确" : error.message }, 400);
  }

  const token = crypto.randomUUID();
  const nextVersion = payload.version + 1;
  const body = JSON.stringify({ ...state, customBooks: [], _sync: { ...meta, token } });
  if (bytes(body) > MAX_STATE) return json({ error: "学习数据过大，本机变更已保留" }, 413);

  // The compare-and-swap and all pointer updates share a D1 transaction. The unique token
  // prevents the losing request from modifying the winner's book pointers even on first insert.
  const statements = [
    db.prepare(`INSERT INTO user_states (user_id, state_json, version) VALUES (?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, version = excluded.version,
      updated_at = CURRENT_TIMESTAMP WHERE user_states.version = ?`)
      .bind(user.userId, body, nextVersion, payload.version),
    profile(db, user),
  ];
  const won = "EXISTS (SELECT 1 FROM user_states WHERE user_id = ? AND json_extract(state_json, '$._sync.token') = ?)";
  for (const [id, book] of updates) {
    if (book === null) {
      statements.push(db.prepare(`DELETE FROM custom_books WHERE user_id = ? AND id = ? AND ${won}`)
        .bind(user.userId, id, user.userId, token));
      continue;
    }
    const key = `users/${encodeURIComponent(user.userId)}/books/${encodeURIComponent(id)}/${token}.json`;
    // Stage immutable objects before publishing pointers. Never overwrite the previous R2 version.
    await bucket.put(key, JSON.stringify(book), { httpMetadata: { contentType: "application/json;charset=utf-8" } });
    const count = book.chapters.reduce((n, chapter) => n + chapter.words.length, 0);
    statements.push(db.prepare(`INSERT INTO custom_books (user_id, id, title, word_count, object_key)
      SELECT ?, ?, ?, ?, ? WHERE ${won}
      ON CONFLICT(user_id, id) DO UPDATE SET title = excluded.title, word_count = excluded.word_count,
      object_key = excluded.object_key, updated_at = CURRENT_TIMESTAMP`)
      .bind(user.userId, id, String(book.title || "导入词书").slice(0, 200), count, key, user.userId, token));
  }
  const [saved] = await db.batch(statements);
  if (saved.meta.changes !== 1) return conflict();
  return json({ saved: true, version: nextVersion, through: meta.writers[payload.writer], savedAt: new Date().toISOString() });
}
