import Dexie, { type Table } from "dexie";
import { checkedState, defaultState, STORAGE_KEY, CLOUD_DIRTY_KEY } from "./backup.js";
import { compactNotes, diffState, replay, rows, rowEntries, preferences, same } from "../core/changes.ts";
import type { Change, Pending, SyncMeta, Row } from "../core/changes.ts";
import type { ReaderState, StudyEvent } from "../core/model.ts";

export const LEGACY_EVENTS = "word-memory-study-events-v1";
export const LEGACY_VIEWS = "word-memory-stats-legacy-views-v1";
const OWNER = "offline_vocab_reader_owner_v2";
const HEADER = "header";
type Header = { writer: string; version: number; order: number; seedThrough: number; viewsImported: boolean };
type Entry = { id: string; value: unknown; order: number };
export type Edit = { changes: Change[]; events: StudyEvent[]; restore?: boolean; token: string };
export type Remote = { version: number; state: ReaderState | null; meta: SyncMeta };
export const blankState = () => defaultState() as ReaderState;
export const checked = (raw: unknown, resume = false) => checkedState(raw, { resume }) as ReaderState;

export class LearningDB extends Dexie {
  declare meta: Table<Header, string>;
  declare syncQueue: Table<Pending, number>;
  declare studyEvents: Table<StudyEvent, string>;
  declare recovery: Table<ReaderState, string>;
  declare receipts: Table<number, string>;
  declare owner: string;
  private readonly localOnly: boolean;

  constructor(owner: string, name = "vocabulary-v2:" + encodeURIComponent(owner), { localOnly = false } = {}) {
    super(name);
    this.owner = owner;
    this.localOnly = localOnly;
    this.version(1).stores({
      ...Object.fromEntries([...rows, "settings"].map(name => [name, "id,order"])),
      meta: "", syncQueue: "++seq", studyEvents: "id", recovery: "", receipts: "",
    });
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
      const canImport = !owner || owner === this.owner;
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
        viewsImported: Boolean(canImport && storage.getItem(LEGACY_VIEWS) === "1"),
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

  async save(edit: Edit) {
    await this.transaction("rw", this.tables, async () => {
      if (await this.receipts.get(edit.token)) return;
      const header = await this.header();
      if (edit.restore) await this.recovery.put(await this.readRows(), "before-restore:" + edit.token);
      await this.writeRows(edit.changes, header);
      if (edit.events.length) await this.studyEvents.bulkPut(edit.events);
      if (!this.localOnly && edit.changes.length) await this.syncQueue.bulkAdd(edit.changes as Pending[]);
      await this.receipts.put(Date.now(), edit.token);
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
      // The reader always starts with definitions hidden, independently of other devices.
      state.meaningsHidden = local.meaningsHidden;
      header.version = remote.version;
      header.seedThrough = 0;
      await this.writeRows(diffState(local, state), header);
      await this.alignOrder(state);
      return state;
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
