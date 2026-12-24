import Dexie, { type Table } from "dexie";
import { chinaDateKey } from "../studyStats.js";
import { backupPayload, validateBackup, checkedState, defaultState, STORAGE_KEY, CLOUD_DIRTY_KEY } from "./backup.js";
import { compactNotes, diffState, replay, rows, rowEntries, preferences, same } from "../core/changes.ts";
import type { Change, Pending, SyncMeta, Row } from "../core/changes.ts";
import type { ReaderState, StudyEvent } from "../core/model.ts";

export const LEGACY_EVENTS = "word-memory-study-events-v1";
export const LEGACY_VIEWS = "word-memory-stats-legacy-views-v1";
const OWNER = "offline_vocab_reader_owner_v2";
const HEADER = "header";
type Snapshot = { format: string; data: ReaderState; studyEvents: StudyEvent[]; version: number; exportedAt: string };
type Header = { historyThrough?: number; revision?: number; writer: string; version: number; order: number; seedThrough: number; viewsImported: boolean };
type Entry = { id: string; value: unknown; order: number };
export type Edit = { changes: Change[]; events: StudyEvent[]; restore?: boolean; token: string };
export type Remote = { version: number; state: ReaderState | null; meta: SyncMeta };
export const blankState = () => defaultState() as ReaderState;
export const checked = (raw: unknown, resume = false) => checkedState(raw, { resume }) as ReaderState;

export class LearningDB extends Dexie {
  declare meta: Table<Header, string>;
  declare syncQueue: Table<Pending, number>;
  declare studyEvents: Table<StudyEvent, string>;
  declare history: Table<StudyEvent, string>;
  declare recovery: Table<ReaderState | Snapshot, string>;
  declare receipts: Table<number, string>;
  declare owner: string;
  private readonly localOnly: boolean;
  private readonly acceptUnowned: boolean;

  constructor(owner: string, name = "vocabulary-v2:" + encodeURIComponent(owner), { localOnly = false, acceptUnowned = true } = {}) {
    super(name);
    this.owner = owner;
    this.localOnly = localOnly;
    this.acceptUnowned = acceptUnowned;
    this.version(1).stores({
      ...Object.fromEntries([...rows.filter(name => !["cards", "notebooks", "bookMarks", "lookupWords"].includes(name)), "settings"].map(name => [name, "id,order"])),
      meta: "", syncQueue: "++seq", studyEvents: "id", recovery: "", receipts: "",
    });
    // Keep history exclusive to accounts. Account sessions retain acknowledged events for offline stats.
    if (!localOnly) this.version(2).stores({ history: "id" });
    this.version(3).stores({ cards: "id,order" });
    this.version(4).stores({ notebooks: "id,order", bookMarks: "id,order", lookupWords: "id,order" });
  }

  private entries(section: Row | "settings"): Table<Entry, string> { return this.table(section); }

  async header() {
    const header = await this.meta.get(HEADER);
    if (!header) throw new Error("本机数据尚未完成校验");
    return header;
  }

  private async readRows() {
    const state = blankState();
    await Promise.all([...rows, "settings" as const].map(async section => {
      const list = await this.entries(section).orderBy("order").toArray();
      if (section === "settings") Object.assign(state, Object.fromEntries(list.map(item => [item.id, item.value])));
      else if (section === "favorites") state.favorites = list.map(item => item.id);
      else if (section === "customBooks" || section === "familyWords") Object.assign(state, { [section]: list.map(item => item.value) });
      else Object.assign(state, { [section]: Object.fromEntries(list.map(item => [item.id, item.value])) });
    }));
    return state;
  }

  async snapshot() {
    return this.transaction("r", this.tables, () => this.readRows());
  }

  private async writeRows(changes: Change[], header: Header) {
    const grouped = new Map<Change["section"], Map<string, Change>>();
    for (const change of changes) {
      const group = grouped.get(change.section) ?? new Map<string, Change>();
      group.set(change.key, change);
      grouped.set(change.section, group);
    }
    for (const [section, group] of grouped) {
      const table = this.entries(section);
      const put: Entry[] = [], remove: string[] = [];
      for (const { key, value } of group.values()) {
        if (value === null) remove.push(key);
        else put.push({ id: key, value, order: ++header.order });
      }
      if (remove.length) await table.bulkDelete(remove);
      if (put.length) await table.bulkPut(put);
    }
    await this.meta.put(header, HEADER);
  }

  private async alignOrder(state: ReaderState) {
    for (const name of ["favorites", "familyWords", "customBooks"] as const) {
      const table = this.entries(name);
      const actual = await table.orderBy("order").primaryKeys();
      const target = rowEntries(state, name).map(([id]) => id);
      if (same(actual, target)) continue;
      await table.bulkUpdate(target.map((key, order) => ({ key, changes: { order } })));
    }
  }

  // Keep the original keys intact. Migration, readback and the completion marker commit together.
  async initialize(storage: Pick<Storage, "getItem" | "setItem">) {
    return this.transaction("rw", this.tables, async () => {
      if (await this.meta.get(HEADER)) return this.readRows();
      const owner = storage.getItem(OWNER);
      const canImport = (!owner && this.acceptUnowned) || owner === this.owner;
      const raw = canImport && storage.getItem(STORAGE_KEY);
      const queue = canImport && storage.getItem(LEGACY_EVENTS);
      const state = raw ? checked(JSON.parse(raw)) : blankState();
      const events: StudyEvent[] = queue ? JSON.parse(queue) : [];
      if (!Array.isArray(events) || events.some(event => !event?.id || !event.wordId)) {
        throw new Error("旧版学习事件无法校验，已保留原数据");
      }
      if (!owner && (raw || queue)) storage.setItem(OWNER, this.owner);
      const header: Header = {
        writer: crypto.randomUUID(), version: 0, order: 0, seedThrough: 0,
        viewsImported: this.owner.startsWith("cf:") || Boolean(canImport && storage.getItem(LEGACY_VIEWS) === "1"),
      };
      const changes = diffState(blankState(), state, 0);
      if (raw) await this.recovery.put(state, "legacy");
      if (events.length) await this.studyEvents.bulkPut(events);
      if (!this.localOnly && changes.length) {
        const last = await this.syncQueue.bulkAdd(changes as Pending[]);
        if (storage.getItem(CLOUD_DIRTY_KEY) !== "1") header.seedThrough = last;
      }
      await this.writeRows(changes, header);
      const verified = await this.readRows();
      for (const name of rows) {
        if (!same(rowEntries(verified, name), rowEntries(state, name))) throw new Error("迁移校验失败 " + name);
      }
      if (preferences.some(key => !same(state[key], verified[key])) ||
          (await this.studyEvents.count()) !== new Set(events.map(event => event.id)).size) {
        throw new Error("迁移校验失败，原数据已保留");
      }
      return verified;
    });
  }

  // Keep the v1 schema readable by the previous release. Recovery records are either
  // legacy ReaderState values or complete snapshots including the local event log.
  async allEvents() {
    const pending = await this.studyEvents.toArray();
    const studyEvents = this.localOnly ? pending : [...new Map([
      ...await this.history.toArray(), ...pending,
    ].map(event => [event.id, event])).values()];
    return studyEvents;
  }

  private async capture() {
    return backupPayload(await this.readRows(), await this.allEvents()) as Snapshot;
  }

  completeSnapshot() {
    return this.transaction("r", this.tables, () => this.capture());
  }

  async dailySnapshot(day = chinaDateKey()) {
    const key = "daily:" + day;
    return this.transaction("rw", this.tables, async () => {
      if (await this.recovery.where(":id").equals(key).count()) return true;
      const snapshot = await this.capture();
      if (!snapshot.studyEvents.length && !rows.some(row => Object.keys(snapshot.data[row]).length)) return;
      await this.recovery.put(snapshot, key);
      const keys = await this.recovery.where(":id").startsWith("daily:").primaryKeys();
      // Never age out migration or manual restore points.
      await this.recovery.bulkDelete(keys.sort().slice(0, -3));
      return true;
    });
  }

  async restorePoints() {
    return (await this.recovery.toCollection().primaryKeys()).sort().reverse();
  }

  async loadPoint(key: string) {
    const value = await this.recovery.get(key);
    if (!value) throw new Error("找不到此恢复点");
    return "data" in value ? value : backupPayload(value);
  }

  // Account imports are additive. Preserve the original backup, make a recovery point,
  // and enqueue edits and events in the same transaction as their local materialization.
  async mergeBackup(bundle: { data: ReaderState; studyEvents?: StudyEvent[] }, revision: number) {
    if (this.localOnly) throw new Error("请使用本机恢复");
    const { data, studyEvents } = validateBackup(backupPayload(bundle.data, bundle.studyEvents));
    return this.transaction("rw", this.tables, async () => {
      const header = await this.header();
      if ((header.revision ?? 0) !== revision) throw new Error("数据已更新，请重新确认合并");
      const before = await this.capture();
      const key = Date.now() + "-" + crypto.randomUUID();
      await this.recovery.put(before, "before-restore:" + key);
      await this.recovery.put((studyEvents ? backupPayload(data, studyEvents) : data) as Snapshot | ReaderState, "import:" + key);
      const existing = before.data;
      const books = new Map(existing.customBooks.map(book => [book.id, book]));
      for (const book of data.customBooks) {
        if (books.has(book.id) && !same(book, books.get(book.id))) {
          throw new Error("同一编号的词书内容不同，已停止合并，原数据未改动");
        }
      }
      const additions = diffState(blankState(), data).filter(change => change.section !== "settings");
      const merged = replay(structuredClone(existing), additions);
      if (!header.version && !rows.some(row => Object.keys(existing[row]).length)) {
        for (const name of preferences) if (name !== "ledaNotice") Object.assign(merged, { [name]: data[name] });
      }
      merged.bookNavigation.positions = { ...data.bookNavigation.positions, ...existing.bookNavigation.positions };
      merged.savedColors = [...new Set([...existing.savedColors, ...data.savedColors])];
      merged.searchHistory = [...new Set([...existing.searchHistory, ...data.searchHistory])];
      const changes = diffState(existing, merged);
      const seen = new Set(before.studyEvents.map(event => event.id));
      const events = (studyEvents ?? []).filter((event: StudyEvent) => !seen.has(event.id));
      if (events.length) await this.studyEvents.bulkPut(events);
      if (changes.length) await this.syncQueue.bulkAdd(changes as Pending[]);
      header.revision = revision + 1;
      await this.writeRows(changes, header);
      await this.alignOrder(merged);
      return this.readRows();
    });
  }

  // A restore never passes through optimistic UI writes. On validation failure or
  // quota exhaustion the entire transaction, including any event replacements, rolls back.
  async restoreLocal(bundle: { data: ReaderState; studyEvents?: StudyEvent[] }, revision: number) {
    if (!this.localOnly) throw new Error("仅适用于本机词书");
    const { data, studyEvents } = validateBackup(backupPayload(bundle.data, bundle.studyEvents));
    return this.transaction("rw", this.tables, async () => {
      const header = await this.header();
      if ((header.revision ?? 0) !== revision) throw new Error("学习数据已更新，请重新选择备份");
      const before = await this.capture();
      await this.recovery.put(before, "before-restore:" + Date.now() + "-" + crypto.randomUUID());
      header.revision = revision + 1;
      header.viewsImported = true;
      await this.writeRows(diffState(before.data, data), header);
      await this.alignOrder(data);
      if (studyEvents !== undefined) {
        await this.studyEvents.clear();
        await this.studyEvents.bulkAdd(studyEvents);
        if (await this.studyEvents.count() !== studyEvents.length) throw new Error("学习事件恢复校验失败");
      }
      const verified = await this.readRows();
      for (const name of rows) {
        const actual = new Map(rowEntries(verified, name));
        const expected = rowEntries(data, name);
        if (actual.size !== expected.length || expected.some(([id, value]) => !same(actual.get(id), value))) throw new Error("恢复校验失败，保留原记录");
      }
      if (preferences.some(key => !same(data[key], verified[key]))) throw new Error("设置恢复校验失败");
      return verified;
    });
  }

  // Merge only contested rows inside the write transaction. A second tab's last
  // render can be older than the data already on disk.
  private async localChanges(changes: Change[]) {
    const merged: Change[] = [];
    let refresh = false;
    for (const change of changes) {
      const { section, key } = change;
      if (section === "notes" || section === "cards" || (section === "spellingRecords" && change.attempt)) {
        const current = (await this.entries(section).get(key))?.value;
        if (section === "notes" && same(current ?? null, change.before)) {
          merged.push(change);
          continue;
        }
        const base = blankState();
        if (current) Object.assign(base[section], { [key]: current });
        const next = replay(structuredClone(base), [change]);
        const copies = next.noteConflicts[key];
        if (copies) {
          const existing = await this.entries("noteConflicts").get(key);
          base.noteConflicts[key] = (existing?.value as ReaderState["noteConflicts"][string]) || [];
          next.noteConflicts[key] = [...base.noteConflicts[key], ...copies.filter(copy => !base.noteConflicts[key].some(entry => same(entry, copy)))];
        }
        merged.push(...diffState(base, next, change.at));
        refresh ||= Boolean(copies) || !same(next[section][key] ?? null, change.value);
      } else {
        if (section === "imageries" && Object.hasOwn(change, "before")) {
          const current = (await this.entries(section).get(key))?.value ?? null;
          if (!same(current, change.before) && !same(current, change.value)) {
            await this.recovery.put(await this.capture(), "conflict:" + Date.now() + "-" + crypto.randomUUID());
            refresh = true;
          }
        }
        merged.push(change);
      }
    }
    return { merged, refresh };
  }

  async save(edit: Edit) {
    return this.transaction("rw", this.tables, async () => {
      if (await this.receipts.get(edit.token)) return false;
      const header = await this.header();
      if (edit.restore) await this.recovery.put(await this.readRows(), "before-restore:" + edit.token);
      const { merged, refresh } = this.localOnly && !edit.restore
        ? await this.localChanges(edit.changes) : { merged: edit.changes, refresh: false };
      header.revision = (header.revision ?? 0) + 1;
      await this.writeRows(merged, header);
      if (edit.events.length) await this.studyEvents.bulkPut(edit.events);
      if (!this.localOnly && edit.changes.length) await this.syncQueue.bulkAdd(edit.changes as Pending[]);
      await this.receipts.put(Date.now(), edit.token);
      return refresh;
    });
  }

  async migrateViews(events: StudyEvent[]) {
    return this.transaction("rw", this.meta, this.studyEvents, async () => {
      const header = await this.header();
      if (header.viewsImported) return;
      if (events.length) await this.studyEvents.bulkPut(events);
      await this.meta.put({ ...header, viewsImported: true }, HEADER);
    });
  }

  // v1 could write the local snapshot before setting its dirty flag. Recover locally unique
  // learning data when upgrading a legacy cloud snapshot, but respect v2 removals.
  private async reconcileSeed(remote: Remote, header: Header) {
    if (!remote.state || !header.seedThrough) return;
    const seeded = await this.syncQueue.where("seq").belowOrEqual(header.seedThrough).toArray();
    const current = remote.state;
    const hasV2Writes = Object.keys(remote.meta.writers).length > 0;
    const bySection = new Map(rows.map(section => [section, new Map(rowEntries(current, section))]));
    const redundant = seeded.filter(change => {
      if (change.section === "settings") return true;
      const existing = bySection.get(change.section)?.get(change.key);
      if (change.section === "viewed") return Number(existing ?? 0) >= Number(change.value);
      if (change.section === "spellingRecords") {
        const incoming = change.value as ReaderState["spellingRecords"][string];
        return (current.spellingRecords[change.key]?.lastAttemptAt ?? -1) >= incoming.lastAttemptAt;
      }
      if (change.section === "favorites" && Object.hasOwn(remote.meta.favorites, change.key)) return true;
      if (change.section === "notes" && existing && !same(existing, change.value)) return false;
      return existing !== undefined || hasV2Writes;
    });
    await this.syncQueue.bulkDelete(redundant.map(change => change.seq));
  }

  async rebase(remote: Remote) {
    return this.transaction("rw", this.tables, async () => {
      const header = await this.header();
      const local = await this.readRows();
      if (remote.version < header.version) throw new Error("云端版本较旧，已保留本机数据，请重试");
      await this.reconcileSeed(remote, header);
      const through = remote.meta.writers[header.writer] ?? 0;
      if (through) await this.syncQueue.where("seq").belowOrEqual(through).delete();
      const pending = await this.syncQueue.orderBy("seq").toArray();
      const state = replay(remote.state ? structuredClone(remote.state) : blankState(), compactNotes(pending), structuredClone(remote.meta));
      if (!(/^(cf|cloudbase):/.test(this.owner))) state.meaningsHidden = local.meaningsHidden;
      if (header.version !== remote.version) header.revision = (header.revision ?? 0) + 1;
      header.version = remote.version;
      header.seedThrough = 0;
      await this.writeRows(diffState(local, state), header);
      await this.alignOrder(state);
      return state;
    });
  }

  async cacheEvents(events: StudyEvent[], cursor: number) {
    await this.transaction("rw", this.meta, this.history, async () => {
      const header = await this.header();
      await this.history.bulkPut(events);
      header.historyThrough = Math.max(header.historyThrough ?? 0, cursor);
      await this.meta.put(header, HEADER);
    });
  }

  async acknowledge(through: number, version: number) {
    await this.transaction("rw", this.meta, this.syncQueue, async () => {
      const header = await this.header();
      await this.syncQueue.where("seq").belowOrEqual(through).delete();
      await this.meta.put({ ...header, version: Math.max(header.version, version) }, HEADER);
    });
  }
}
