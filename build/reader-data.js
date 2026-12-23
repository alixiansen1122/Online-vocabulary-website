import { gzipSync } from "node:zlib";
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
  let production = false;
  let bookPath, imageryPath, chunks;
  function invalidate(file) {
    if (normalizePath(file) === bookPath || normalizePath(file) === imageryPath) chunks = undefined;
  }
  return {
    name: "reader-data",
    enforce: "pre",
    configResolved(config) {
      production = config.command === "build" && config.build.outDir.endsWith("dist-tencent");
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
        if (production) {
          // Static hosting does not always negotiate compression. Only decompress data, never executable code.
          const asset = (name, source) => "import.meta.ROLLUP_FILE_URL_" + this.emitFile({type:"asset", name, source});
          const compressed = asset("vocabulary.bin", gzipSync(data, {level:9}));
          const plain = asset("vocabulary.json", data);
          return `
            async function load() {
              if (typeof DecompressionStream === "function") {
                try {
                  const file = await fetch(${compressed});
                  if (file.ok) return await new Response(file.body.pipeThrough(new DecompressionStream("gzip"))).json();
                } catch { /* Fall back to plain JSON on legacy hosting or browsers. */ }
              }
              return (await fetch(${plain})).json();
            }
            export default await load();
          `;
        }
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
