import { deepStrictEqual } from "node:assert";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { normalizePath } from "vite";
import { packBook, unpackBook } from "../src/core/bookCodec.js";
import { imageryGroups } from "../src/core/imageryGroups.js";

export function splitImagery(book, presets) {
  const groups = imageryGroups(book.chapters.flatMap(chapter => chapter.words));
  const chunks = Array.from({ length: groups.count }, () => ({}));
  for (const [term, entry] of Object.entries(presets)) chunks[groups.forTerm(term)][term] = entry;
  return chunks;
}

// Only transform the reader's imports. Node tests, source data, user books and
// backup files keep their original formats. Vite fingerprints the generated chunks.
export function readerData() {
  const virtual = "\0reader-imagery:";
  let bookPath, imageryPath, chunks;
  function invalidate(file) {
    if (normalizePath(file) === bookPath || normalizePath(file) === imageryPath) chunks = undefined;
  }
  return {
    name: "reader-data",
    enforce: "pre",
    configResolved(config) {
      bookPath = normalizePath(resolve(config.root, "src/data/bbdc-yszch.json"));
      imageryPath = normalizePath(resolve(config.root, "src/data/word-imagery.json"));
    },
    watchChange: invalidate,
    resolveId(id) {
      if (id.endsWith("/bbdc-yszch.json?reader")) return "\0reader-builtin";
      if (id.startsWith("reader-imagery:")) return "\0" + id;
    },
    async load(id) {
      if (id === "\0reader-builtin") {
        this.addWatchFile(bookPath);
        const source = JSON.parse(await readFile(bookPath, "utf8"));
        const data = JSON.stringify(packBook(source));
        deepStrictEqual(unpackBook(JSON.parse(data)), source, "Reader compression changed the built-in book");
        return "export default JSON.parse(" + JSON.stringify(data) + ");";
      }
      if (!id.startsWith(virtual)) return;
      this.addWatchFile(bookPath);
      this.addWatchFile(imageryPath);
      chunks ??= Promise.all([bookPath, imageryPath].map(async path => JSON.parse(await readFile(path, "utf8"))))
        .then(([book, presets]) => splitImagery(book, presets));
      const groups = await chunks;
      const part = id.slice(virtual.length);
      if (part === "index") {
        return "export default [" + groups.map((_, n) => '() => import("reader-imagery:' + n + '")').join(",") + "];";
      }
      return "export default " + JSON.stringify(groups[Number(part)]) + ";";
    },
  };
}
