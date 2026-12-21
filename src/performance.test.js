import test from "node:test";
import assert from "node:assert/strict";
import { splitImagery } from "../build/reader-data.js";
import { packBook, unpackBook } from "./core/bookCodec.js";
import { imageryGroups } from "./core/imageryGroups.js";
import { ALL_WORDS, buildStudyBooks } from "./core/vocabulary.js";
import original from "./data/bbdc-yszch.json" with { type: "json" };
import presets from "./data/word-imagery.json" with { type: "json" };
import { buildSearchIndex, searchPage, searchWords } from "./features/search/searchEngine.ts";
import { parseWordBookText } from "./features/import/parseWordBook.js";
import { importWordBookFromFile, runImport } from "./importWordBook.js";

test("the compact built-in book preserves every field and stable ID across JSON serialization", () => {
  const expected = structuredClone(original);
  const packed = JSON.stringify(packBook(original));
  assert.deepEqual(unpackBook(JSON.parse(packed)), expected);
  assert.deepEqual(original, expected);
  assert.ok(packed.length < JSON.stringify(expected).length / 2);
  assert.equal(unpackBook(original), original);
});

test("every preset resolves in its chunk, including duplicate terms and custom books", () => {
  const chunks = splitImagery(original, presets);
  const groups = imageryGroups(ALL_WORDS);
  assert.equal(chunks.length, groups.count);
  assert.ok(chunks.length > 1);
  assert.deepEqual(Object.assign({}, ...chunks), presets);
  for (const [term, entry] of Object.entries(presets)) {
    assert.deepEqual(chunks[groups.forTerm(" " + term.toUpperCase() + " ")][term], entry);
  }
});

test("search reuses pages, caps visible results and rebuilds for a restored book with the same ID", () => {
  const [{ chapters }] = buildStudyBooks();
  const expected = searchWords(buildSearchIndex(chapters), "a");
  const first = searchPage(chapters, "A");
  assert.ok(expected.length > 200);
  assert.equal(first.total, expected.length);
  assert.deepEqual(first.visible, expected.slice(0, 200));
  assert.equal(searchPage(chapters, " a "), first);
  const restored = [{ ...chapters[0], words: [{ id: chapters[0].words[0].id, term: "xy" }] }];
  assert.equal(searchPage(restored, "a").total, 0);
  assert.equal(searchPage(restored, "xy").visible[0].term, "xy");
  assert.equal(searchPage(restored, " ").total, 0);
});

test("text import recognizes full-width headings, numbered columns, multiple pages and simple lines", () => {
  const section = "Ｗｏｒｄ   Meaning\n1 cat\n2 dog\nWord Meaning\n1 n. 猫\n2 n. 狗";
  const book = parseWordBookText(section, "词书.docx");
  assert.equal(book.title, "词书");
  assert.deepEqual(book.chapters[0].words.map(w => [w.term, w.meaning]), [["cat", "猫"], ["dog", "狗"]]);
  const pages = parseWordBookText(section + "\n-- 1 of 2 --\n" + section.replaceAll("1 ", "3 ").replaceAll("2 ", "4 "), "词书.pdf");
  assert.equal(pages.chapters.length, 2);
  assert.equal(pages.parsedTotal, 4);
  const simple = parseWordBookText("5 cat n. 猫\n6 dog n. 狗", "simple.docx");
  assert.ok(simple.chapters[0].words[0].id.endsWith("-0005-cat"));
  assert.throws(() => parseWordBookText("???", "bad.docx"), /没有识别/);
});

test("worker startup failures retry locally, invalid input is not retried and workers terminate", async () => {
  const originalWorker = globalThis.Worker;
  let stops = 0;
  let retries = 0;
  const fallback = () => { retries++; return "local"; };
  const fake = reply => () => ({
    postMessage() { reply(this); },
    terminate() { stops++; },
  });
  try {
    globalThis.Worker = undefined;
    assert.equal(await runImport(null, {}, fallback), "local");
    globalThis.Worker = class {};
    assert.equal(await runImport(() => { throw Error("blocked"); }, {}, fallback), "local");
    assert.equal(await runImport(fake(w => w.onerror()), {}, fallback), "local");
    assert.equal(await runImport(fake(w => w.onmessage({ data: { book: "ok" } })), {}, fallback), "ok");
    await assert.rejects(runImport(fake(w => w.onmessage({ data: { error: "invalid" } })), {}, fallback), /invalid/);
    await assert.rejects(importWordBookFromFile({ name: "book.zip" }), /PDF/);
    assert.equal(stops, 3);
    assert.equal(retries, 3);
  } finally {
    if (originalWorker === undefined) delete globalThis.Worker;
    else globalThis.Worker = originalWorker;
  }
});
