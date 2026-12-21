import { type Edit, type LearningDB } from "./database.ts";
import { replay } from "../core/changes.ts";
import type { ReaderState } from "../core/model.ts";

// A short-lived per-edit journal covers the gap between a keystroke and IndexedDB commit.
// Each tab uses distinct keys. A receipt protects against a crash after commit but before removal.
export class LocalWriter {
  private db: LearningDB;
  private storage: Storage;
  private prefix: string;
  private pending = new Map<string, Edit>();
  private tail: Promise<void> = Promise.resolve();
  private started = false;

  private committed: (refresh: boolean) => void;

  constructor(db: LearningDB, storage: Storage, committed: (refresh: boolean) => void = () => {}) {
    this.committed = committed;
    this.db = db;
    this.storage = storage;
    this.prefix = db.name + ":pending:";
  }

  async start() {
    const keys = Array.from({ length: this.storage.length }, (_, i) => this.storage.key(i))
      .filter((key): key is string => Boolean(key?.startsWith(this.prefix))).sort();
    await this.db.initialize(this.storage);
    for (const key of keys) {
      const raw = this.storage.getItem(key);
      if (!raw) continue;
      await this.commit(JSON.parse(raw));
    }
    // Bound the receipt table without expiring unprocessed journals.
    const cutoff = Date.now() - 7 * 86400000;
    const expired = await this.db.receipts.filter(date => date < cutoff).primaryKeys();
    await this.db.receipts.bulkDelete(expired.filter(token => !this.storage.getItem(this.prefix + token)));
    this.started = true;
    await this.drain();
    return this.db.snapshot();
  }

  private async commit(edit: Edit) {
    const refresh = await this.db.save(edit);
    this.pending.delete(edit.token);
    try {
      this.storage.removeItem(this.prefix + edit.token);
      // Do not remove a receipt while another tab might still be recovering this edit.
    } catch { /* A retained receipt makes replay harmless. */ }
    this.committed(refresh);
  }

  enqueue(edit: Edit) {
    this.pending.set(edit.token, edit);
    try {
      this.storage.setItem(this.prefix + edit.token, JSON.stringify(edit));
    } catch { /* Large book imports may exceed localStorage. Await the actual IndexedDB commit. */ }
    return this.drain();
  }

  drain() {
    this.tail = this.tail.catch(() => {}).then(async () => {
      if (!this.started) return;
      for (const edit of this.pending.values()) await this.commit(edit);
    });
    return this.tail;
  }

  overlay(state: ReaderState) {
    return replay(state, [...this.pending.values()].flatMap(edit => edit.changes));
  }
}
