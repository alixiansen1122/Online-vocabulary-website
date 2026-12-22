import Dexie from "dexie";

// A separate IndexedDB survives replacing a reader database. Never rotate other accounts' snapshots.
function open(owner) {
  const db = new Dexie("reader-vault:" + encodeURIComponent(owner));
  db.version(1).stores({ copies: "" });
  return db;
}
export async function archiveDaily(owner, day, capture) {
  const db = open(owner);
  try {
    if (await db.copies.where(":id").equals(day).count()) return;
    const bundle = await capture();
    await db.transaction("rw", db.copies, async () => {
      await db.copies.put(bundle, day);
      const keys = await db.copies.toCollection().primaryKeys();
      await db.copies.bulkDelete(keys.sort().slice(0, -7));
    });
  } finally { db.close(); }
}
export async function archive(owner, day) {
  const db = open(owner);
  try {
    return day ? await db.copies.get(day) : await db.copies.reverse().primaryKeys();
  } finally { db.close(); }
}