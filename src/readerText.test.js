import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const data = new URL("./data/", import.meta.url);

test("bundled reader text uses Chinese characters instead of PDF radical glyphs", () => {
  for (const name of readdirSync(data).filter(file => file.endsWith(".json"))) {
    const text = readFileSync(new URL(name, data), "utf8");
    const bad = /[\u2e80-\u2fdf\ufffd㬵]/u.exec(text);
    if (bad) assert.fail(name + " contains " + bad[0] + " at offset " + bad.index);
  }
});

test("Chinese definitions can be searched using standard characters and punctuation", () => {
  const book = JSON.parse(readFileSync(new URL("bbdc-yszch.json", data), "utf8"));
  const words = book.chapters.flatMap(chapter => chapter.words);
  assert.equal(words.find(word => word.term === "citizen").meaning, "公民；居民，市民");
  assert.ok(words.find(word => word.term === "rubber").meaning.includes("橡胶"));
  for (const word of words) {
    assert.doesNotMatch(word.meaning, /\p{Script=Han}[,;]\p{Script=Han}/u, word.term);
  }
});
