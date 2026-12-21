import { z } from "zod";
import { eventSchema } from "./backup.js";
import type { StudyEvent } from "../core/model.ts";
import { compactNotes } from "../core/changes.ts";
import { checked, type LearningDB, type Remote } from "./database.ts";
import type { ReaderState } from "../core/model.ts";

const counters = z.record(z.string(), z.number().int().nonnegative());
const remoteSchema = z.object({
  protocol: z.literal(2), owner: z.string(), version: z.number().int().nonnegative(),
  hasState: z.boolean(), state: z.looseObject({ favorites: z.array(z.string()), notes: z.record(z.string(), z.unknown()), customBooks: z.array(z.unknown()) }).nullable(),
  meta: z.object({ writers: counters, favorites: counters }),
});
const jsonHeaders = { "Content-Type": "application/json" };
type Requester = (path: string, init: RequestInit) => Promise<Response>;

async function responseData(response: Response) {
  if (response.status === 401) {
    if (typeof window !== "undefined") window.location.replace("/signin-with-chatgpt?return_to=%2F");
    throw new Error("请重新登录");
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "同步失败，请重试");
  return result;
}

async function fetchRemote(owner: string, request: Requester): Promise<Remote> {
  const data = remoteSchema.parse(await responseData(await request("/api/state", { cache: "no-store" })));
  if (data.owner !== owner) throw new Error("登录账号已切换，请刷新页面");
  if (data.hasState !== (data.version > 0) || (data.hasState ? !data.state : data.state !== null)) {
    throw new Error("云端状态不完整，已保留本机数据");
  }
  return { state: data.hasState ? checked(data.state) : null, version: data.version, meta: data.meta };
}

export async function syncState(
  db: LearningDB, pull: boolean, hydrate: (state: ReaderState) => void, request: Requester = fetch,
) {
  let conflicts = 0;
  for (;;) {
    if (pull) {
      const remote = await fetchRemote(db.owner, request);
      hydrate(await db.rebase(remote));
      pull = false;
    }
    const { header, changes } = await db.transaction("r", db.meta, db.syncQueue, async () => ({
      header: await db.header(), changes: await db.syncQueue.orderBy("seq").limit(500).toArray(),
    }));
    if (!changes.length) return;
    // Keep large book uploads separate and stay below the request size limit.
    let size = 0;
    const batch = [];
    for (const change of compactNotes(changes)) {
      size += new TextEncoder().encode(JSON.stringify(change)).length;
      if (batch.length && size > 15 * 1024 * 1024) break;
      batch.push(change);
    }
    const response = await request("/api/state", {
      method: "PUT", headers: jsonHeaders,
      body: JSON.stringify({ protocol: 2, owner: db.owner, version: header.version, writer: header.writer, changes: batch }),
    });
    if (response.status === 409 && ++conflicts <= 3) {
      pull = true;
      continue;
    }
    const result = await responseData(response);
    const last = batch[batch.length - 1].seq;
    if (!result.saved || result.through !== last || result.version !== header.version + 1) {
      throw new Error("云端未确认全部变更，将保留队列重试");
    }
    await db.acknowledge(last, result.version);
    conflicts = 0;
  }
}

// A page and its cursor commit together. A failed pull can safely resume on the next device visit.
export async function pullHistory(db: LearningDB, request: Requester = fetch) {
  let cursor = (await db.header()).historyThrough ?? 0;
  let count = 0;
  for (;;) {
    const result = await responseData(await request("/api/stats?after=" + cursor, { cache: "no-store" }));
    const page = z.object({
      owner: z.literal(db.owner), cursor: z.number().int().nonnegative(),
      events: z.array(eventSchema).max(500), more: z.boolean(),
    }).parse(result);
    if (page.events.length ? page.cursor <= cursor : page.cursor !== cursor || page.more) {
      throw new Error("学习记录分页不完整");
    }
    if (page.events.length) await db.cacheEvents(page.events as StudyEvent[], page.cursor);
    count += page.events.length;
    if (!page.more) return count;
    cursor = page.cursor;
  }
}

export async function syncEvents(db: LearningDB, request: Requester = fetch) {
  let total = 0;
  for (;;) {
    const events = await db.studyEvents.limit(100).toArray();
    if (!events.length) return total;
    const response = await request("/api/stats", {
      method: "POST", headers: jsonHeaders, body: JSON.stringify({ owner: db.owner, events }),
    });
    const result = await responseData(response);
    if (!result.saved || result.accepted !== events.length) throw new Error("学习记录未完全确认");
    await db.transaction("rw", db.history, db.studyEvents, async () => {
      await db.history.bulkPut(events);
      await db.studyEvents.bulkDelete(events.map(event => event.id));
    });
    total += events.length;
  }
}
