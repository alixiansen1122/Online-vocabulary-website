import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { buildListIndexes } from "./features/vocabulary/listIndexes.js";
import { BACKGROUND_PRESETS, DEFAULT_BACKGROUND_COLOR, NIGHT_BACKGROUND_COLOR, readerThemeStyle } from "./core/readerSettings.js";

test("reader positions follow chapter boundaries without rewriting imported words", () => {
  const words = ["one", "two", "three"].map(id => Object.freeze({ id }));
  const { items, byChapterId, byWordId } = buildListIndexes([
    { id: "a", title: "第一章", words: words.slice(0, 2) },
    { id: "b", title: "第二章", words: words.slice(2) },
  ]);
  assert.equal(items[byChapterId.get("b")].type, "chapter");
  assert.equal(items[byWordId.get("two")].word, words[1]);
  assert.deepEqual(items[byWordId.get("two")].position, {
    title: "第一章", chapterNumber: 1, wordNumber: 2, chapterTotal: 2,
  });
  assert.deepEqual(items[byWordId.get("three")].position, {
    title: "第二章", chapterNumber: 2, wordNumber: 1, chapterTotal: 1,
  });
  assert.deepEqual(buildListIndexes([{ id: "favorites", words: [] }]).items, []);
});

test("the day and night palettes keep all previous presets and custom HEX colors", () => {
  assert.equal(readerThemeStyle(DEFAULT_BACKGROUND_COLOR).colorScheme, "light");
  assert.equal(readerThemeStyle(NIGHT_BACKGROUND_COLOR).colorScheme, "dark");
  for (const color of ["#FFFFFF", "#F3E8C8", "#24272B"]) {
    assert.ok(BACKGROUND_PRESETS.some(option => option.value === color));
    assert.equal(readerThemeStyle(color)["--reader-bg"], color);
  }
  assert.equal(readerThemeStyle("#abcde0")["--reader-bg"], "#ABCDE0");
});

test("custom colors use readable foregrounds across the light/dark boundary", () => {
  assert.equal(readerThemeStyle("#FF0000").colorScheme, "light");
  assert.equal(readerThemeStyle("#0000FF").colorScheme, "dark");
  for (const [background, ink] of [["#757575", "#FFFFFF"], ["#777777", "#000000"]]) {
    const style = readerThemeStyle(background);
    for (const key of ["--reader-text", "--reader-muted", "--reader-faint", "--pine", "--amber"]) {
      assert.equal(style[key], ink);
    }
    assert.notEqual(style["--surface-shade"], ink);
  }
  assert.deepEqual(readerThemeStyle("invalid"), readerThemeStyle(DEFAULT_BACKGROUND_COLOR));
});

test("each memory image entry points to an existing original", () => {
  const images = JSON.parse(readFileSync(new URL("./data/memory-images.json", import.meta.url), "utf8"));
  assert.ok(Object.keys(images).length >= 88);
  for (const [term, { src }] of Object.entries(images)) {
    assert.match(src, /^\/memory-images\/[^/]+$/, term);
    const file = statSync(new URL("../public" + src, import.meta.url));
    assert.ok(file.isFile() && file.size > 0, term);
  }
});
