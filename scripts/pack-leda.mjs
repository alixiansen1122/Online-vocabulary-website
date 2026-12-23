// Assemble already-reviewed MP3s. No TTS calls, API keys or paid requests.
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import book from "../src/data/bbdc-yszch.json" with { type: "json" };

const source = resolve(process.argv[2] || "generated-audio/g38-library");
const manifest = JSON.parse(await readFile(resolve(source,"manifest.json"),"utf8"));
const terms = [...new Set(book.chapters.flatMap(c=>c.words.map(w=>w.term.trim().toLowerCase())))];
const packs = [];
let bytes = 0;
for (const accent of ["us","uk"]) await mkdir("public/leda/"+accent, {recursive:true});
// Bound a single fetch to a small group of neighboring words; split only at original file boundaries.
for (let i = 0; i < terms.length; i += 16) {
  const rows = terms.slice(i,i+16).map(term=>[term]);
  const hashes = [];
  for (const accent of ["us","uk"]) {
    const parts = [];
    for (const row of rows) {
      const clip = manifest[row[0]][accent];
      assert.match(clip.file, new RegExp("^"+accent+"/[0-9a-f]{16}\\.mp3$"));
      const data = await readFile(resolve(source,clip.file));
      assert.equal(data.length,clip.bytes);
      assert.ok(data[0]===255 && (data[1]&224)===224 || data.subarray(0,3).toString()==="ID3");
      parts.push(data);
      row.push(data.length);
    }
    const binary = Buffer.concat(parts);
    const hash = createHash("sha256").update(binary).digest("hex").slice(0,20);
    await writeFile("public/leda/"+accent+"/"+hash+".bin",binary);
    hashes.push(hash);
    bytes+=binary.length;
  }
  packs.push([...hashes,rows]);
}
await writeFile("src/data/leda-index.json","[\n"+packs.map(p=>JSON.stringify(p)).join(",\n")+"\n]\n");
console.log(terms.length*2,"clips",packs.length*2,"packs",bytes,"bytes");
