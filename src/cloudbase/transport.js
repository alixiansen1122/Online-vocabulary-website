import { checkedState, validateBackup, backupPayload } from "../services/backup.js";
import { emptyMeta, replay } from "../core/changes.ts";

// Keep the reader's existing versioned sync protocol. The database owns the
// account boundary and compares versions inside a single commit transaction.
export function cloudTransport(db, uid, owner, syncOrders) {
  let cached, archived, archiving=false;
  // A backup outage must never fail or delay an acknowledged learning write.
  function snapshot() {
    const day=Math.floor((Date.now()+28800000)/86400000);
    if(archived===day || archiving)return;
    archiving=true;
    db.rpc("reader_studio",{p_uid:uid,p_input:{action:"archive"}})
      .then(({data})=>{if(data?.saved)archived=day;})
      .catch(()=>{}).finally(()=>{archiving=false;});
  }
  const conflict = () => Response.json({ error: "其他设备已更新" }, { status: 409 });

  async function rpc(action, input, signal) {
    signal?.throwIfAborted();
    const { data, error } = await db.rpc("reader_sync", { p_uid: uid, p_action: action, p_input: input });
    signal?.throwIfAborted();
    if (error || !data) {
      if (error?.code === "42501") throw new Error("账号或权限已变化，请重新登录");
      throw new Error("云端读写失败，本机记录已保留，请检查网络和数据库配置");
    }
    return data;
  }

  async function readPart(ref, signal) {
    if (typeof ref?.body === "string") return JSON.parse(ref.body);
    if (!ref?.id || !Number.isSafeInteger(ref.parts) || ref.parts <= 0) throw new Error("云端分片索引损坏");
    let text = "";
    for (let part = 0; part < ref.parts; part++) {
      const result = await rpc("part", { id: ref.id, part }, signal);
      if (typeof result.body !== "string") throw new Error("分片不完整，原数据已保留");
      text += result.body;
    }
    return JSON.parse(text);
  }

  async function load(signal) {
    const { version, manifest } = await rpc("read", {}, signal);
    if (version === 0 && manifest === null) return { version, state: null, meta: emptyMeta(), refs: [] };
    if (!Number.isSafeInteger(version) || version < 1 || !Array.isArray(manifest) || !manifest.length) {
      throw new Error("无法校验云端数据，已停止同步");
    }
    if (cached?.version === version) return cached;
    const { state, meta, bookIds } = await readPart(manifest[0], signal);
    const refs = manifest.slice(1);
    if (bookIds.length !== refs.length) throw new Error("云端词书不完整");
    state.customBooks = [];
    for (const [index, ref] of refs.entries()) {
      const book = await readPart(ref, signal);
      if (book.id !== bookIds[index]) throw new Error("云端词书编号错误");
      state.customBooks.push(book);
    }
    validateBackup(backupPayload(state, []));
    return { version, state:checkedState(state,{resume:true}), meta, refs };
  }

  // Large books are staged once and referenced by subsequent snapshots. Split
  // on code point boundaries so a part never contains an unpaired surrogate.
  async function stage(value, version, signal, inline = false) {
    const body = JSON.stringify(value);
    if (inline && body.length <= 64000) return { body };
    const id = crypto.randomUUID();
    let parts = 0;
    for (let start = 0; start < body.length;) {
      let end = Math.min(start + 64000, body.length);
      if (/[\uD800-\uDBFF]/.test(body[end - 1])) end--;
      const result = await rpc("stage", { version, id, part: parts++, body: body.slice(start, end) }, signal);
      if (result.conflict) return null;
      if (!result.saved) throw new Error("分片上传未确认");
      start = end;
    }
    return { id, parts };
  }

  async function commit(batch, signal) {
    const { version, writer, changes } = batch;
    if (!cached || version !== cached.version) return conflict();
    const base = cached;
    const meta = structuredClone(base.meta);
    if (changes[0].seq <= (meta.writers[writer] ?? 0)) return conflict();
    const through = changes.at(-1).seq;
    meta.writers[writer] = through;
    // Books are immutable. Avoid copying the full imported library on every keystroke.
    const previous = base.state ?? checkedState({});
    const draft = structuredClone({ ...previous, customBooks: [] });
    draft.customBooks = previous.customBooks;
    const state = checkedState(replay(draft, changes, meta), { resume: true });
    const { customBooks, ...fields } = state;
    const bookIds = customBooks.map(book => book.id);
    const first = await stage({ state: fields, meta, bookIds }, version, signal, true);
    if (!first) return conflict();
    const modified = new Set(changes.filter(change => change.section === "customBooks").map(change => change.key));
    const refs = [];
    for (const book of customBooks) {
      const index = base.state?.customBooks.findIndex(item => item.id === book.id) ?? -1;
      const ref = index >= 0 && !modified.has(book.id) ? base.refs[index] : await stage(book, version, signal);
      if (!ref) return conflict();
      refs.push(ref);
    }
    const result = await rpc("commit", { version, manifest: [first, ...refs] }, signal);
    if (result.conflict) return conflict();
    if (!result.saved || result.version !== version + 1) throw new Error("云端版本未确认");
    cached = { state, meta, refs, version: result.version };
    snapshot();
    return Response.json({ ...result, through });
  }

  return async (path, { method = "GET", body, signal } = {}) => {
    const payload = body ? JSON.parse(body) : null;
    if (payload && payload.owner !== owner) throw new Error("账号不一致");
    if (path === "/api/wallpaper") {
      if(payload?.owner !== owner) throw new Error("账号不一致");
      const {data,error}=await db.rpc("reader_wallpaper",{p_uid:uid,p_input:payload});
      if(error || !data) throw new Error("无法确认壁纸权限");
      return Response.json(data);
    }
    if (path === "/api/studio") {
      if (payload?.owner !== owner) throw new Error("账号不一致");
      if(payload.action==="support.info" && payload.syncOrders && syncOrders){
        // An outage must leave the last verified progress and manual claims available.
        await Promise.race([Promise.resolve().then(syncOrders).catch(()=>{}),new Promise(resolve=>setTimeout(resolve,4500))]);
      }
      const {data,error}=await db.rpc(payload.action?.startsWith("support.") ? "reader_billing" : "reader_studio",{p_uid:uid,p_input:payload});
      if(error || !data) throw new Error("操作未完成，请检查权限和网络");
      if(payload.action==="retrieve" && data.manifest) {
        const [head,...books]=data.manifest.map(part=>JSON.parse(part));
        if(head.bookIds.length!==books.length || books.some((b,i)=>b.id!==head.bookIds[i]))throw Error("词书备份不完整");
        return Response.json({data:{...head.state,customBooks:books}});
      }
      return Response.json(data);
    }
    if (path === "/api/art") {
      if (payload?.owner !== owner) throw new Error("账号不一致");
      const {data,error}=await db.rpc("reader_art_api",{p_uid:uid,p_input:payload});
      if (error || !data) throw new Error("图册请求未完成，请核对登录状态、权限和网络");
      return Response.json(data);
    }
    if (path === "/api/state") {
      if (method === "PUT") return commit(payload, signal);
      cached = await load(signal);
      if(cached.version) snapshot();
      const { state, meta, version } = cached;
      return Response.json({ protocol: 2, owner, version, state, meta, hasState: version > 0 });
    }
    if (path === "/api/stats" && method === "POST") {
      return Response.json(await rpc("events", { events: payload.events }, signal));
    }
    if (path.startsWith("/api/stats?after=")) {
      const after = Number(path.split("=")[1]);
      return Response.json({ ...await rpc("history", { after }, signal), owner });
    }
    throw new Error("未知同步请求");
  };
}
