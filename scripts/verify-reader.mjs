import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildStudyBooks } from "../src/core/vocabulary.js";
import { searchPage, searchWords, buildSearchIndex } from "../src/features/search/searchEngine.ts";

async function compareSearch(baseline) {
  const previous = await import(pathToFileURL(join(baseline, "src/features/search/searchEngine.ts")));
  const [book] = buildStudyBooks();
  const oldIndex = previous.buildSearchIndex(book.chapters);
  const newIndex = buildSearchIndex(book.chapters);
  const queries = new Set([
    "", "a", "n.", "TH", "-", "[", "/", "ion", "a b", "地球", "星", "空气", "ate",
    "'", "ɡ", "ə", "[æ]", "/th/", "eɪ", "adj.", "（", "海", "的", ";", " ",
  ]);
  for (let i = 0; i < book.words.length; i += 17) {
    const { term, meaning, phoneticUs } = book.words[i];
    const parts = [term, term.toUpperCase().slice(-3), term.slice(0, 2), meaning.slice(0, 2), phoneticUs?.slice(0, 5)];
    for (const part of parts) if (part) queries.add(part);
  }
  const key = word => [word.id, word.chapterTitle];
  for (const query of queries) {
    const expected = previous.searchWords(oldIndex, query).map(key);
    const page = searchPage(book.chapters, query);
    assert.deepEqual(searchWords(newIndex, query).map(key), expected, query);
    assert.deepEqual(page.visible.map(key), expected.slice(0, 200), query);
    assert.equal(page.total, expected.length, query);
  }
  console.log("Search results and order match on", queries.size, "queries");
}

// Run inside the isolated page. Never enumerate or open a real learner's database.
async function snapshot() {
  const info = (await indexedDB.databases()).find(db => db.name === "vocabulary-v2:benchmark");
  if (!info) throw Error("Missing benchmark database");
  function read(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  const db = await read(indexedDB.open(info.name));
  try {
    const stores = [...db.objectStoreNames];
    const tx = db.transaction(stores, "readonly");
    const rows = stores.map(async name => [name, await read(tx.objectStore(name).count())]);
    const syncQueue = read(tx.objectStore("syncQueue").getAll());
    const studyEvents = read(tx.objectStore("studyEvents").getAll());
    return { counts: Object.fromEntries(await Promise.all(rows)), syncQueue: await syncQueue, studyEvents: await studyEvents };
  } finally { db.close(); }
}

export async function verifyReader(browser, site, baseline, oldSite, newSite) {
  await compareSearch(baseline);
  const words = Array.from({ length: 10001 }, (_, i) => ({
    id: i ? "word-" + i : "cat", term: i ? "prefix" + i : "cat", meaning: "测试",
  }));
  const legacy = {
    favorites: ["cat", "bbdc-0001-atmosphere"], notes: { cat: "猫\ncat" }, viewed: { cat: 129 },
    spellingRecords: { cat: { attempts: 3, errors: 1, lastAttemptAt: 240 } },
    imageries: { cat: "一只猫" }, accent: "uk", activeBookId: "main", searchHistory: ["cat"],
    customBooks: [{ id: "local", title: "large QA", chapters: [{ id: "ch", title: "test", words }] }],
  };
  const page = await browser.newPage({ viewport: { width: 1365, height: 890 }, serviceWorkers: "block", locale: "zh-CN" });
  const key = "offline_vocab_reader_v1";
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem("fixture")) {
      localStorage.setItem("fixture", "1");
      localStorage.setItem(key, value);
    }
  }, { key, value: JSON.stringify(legacy) });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  // Keep the test profile available but leave edits pending in the local sync queue.
  await page.route("**/api/state", route => route.abort());
  const button = name => page.getByRole("button", { name, exact: true }).first();
  const load = async dir => {
    site.switchBuild(dir);
    await page.goto(site.url);
    await page.locator(".reader-word-row").first().waitFor();
    assert.equal(await page.evaluate(k => localStorage.getItem(k), key), JSON.stringify(legacy));
  };
  const backup = async () => {
    await button("仪表盘").click();
    const [download] = await Promise.all([page.waitForEvent("download"), button("导出备份").click()]);
    const { version, data } = JSON.parse(readFileSync(await download.path(), "utf8"));
    assert.equal(version, 1);
    return data;
  };

  await load(oldSite);
  await button("搜索").click();
  await page.locator("main input").fill("El Niño");
  await page.locator("main section .divide-y button").first().click();
  await page.locator("aside").getByRole("button", { name: "收藏到生词本", exact: true }).click();
  await button("显示释义").click();
  await page.locator("aside").getByRole("button", { name: /^(编辑|添加)象意$/ }).click();
  await page.locator('aside input[id^="imagery-core-"]').fill("跨版本验证");
  await button("保存象意").click();
  await button("隐藏释义").click();
  const expected = await backup();
  assert.equal(expected.imageries["bbdc-0022-el-nin-o"].core, "跨版本验证");
  assert.deepEqual(expected.customBooks, legacy.customBooks);
  assert.equal(expected.notes.cat.plainText, legacy.notes.cat);
  const baselineScript = await page.locator('script[type="module"][src]').first().getAttribute("src");
  const tables = await page.evaluate(snapshot);
  assert.ok(tables.syncQueue.length > 0);
  for (const dir of [newSite, oldSite]) {
    await load(dir);
    const currentScript = await page.locator('script[type="module"][src]').first().getAttribute("src");
    assert.equal(currentScript === baselineScript, dir === oldSite);
    assert.deepEqual(await backup(), expected);
    assert.deepEqual(await page.evaluate(snapshot), tables);
  }
  assert.deepEqual(errors, []);
  console.log("Upgrade and rollback preserved", Object.keys(expected).length, "backup fields, queues and row counts", tables.counts);
}
