// Use only the isolated local Wrangler server with the repository migrations applied.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const origin = "http://127.0.0.1:58741";
const account = crypto.randomUUID();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const errors = [];
const button = (page, name) => page.getByRole("button", { name, exact: true }).first();
async function open(id) {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: { width: 1365, height: 890 } });
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/examples") return route.fulfill({ json: { examples: [] } });
    return route.continue({ headers: { ...route.request().headers(),
      "oai-authenticated-user-id": id, "oai-authenticated-user-email": id + "@example.test" } });
  });
  await page.addLocatorHandler(button(page, "关闭提示"), locator => locator.click(), { noWaitAfter: true });
  await page.goto(origin);
  await page.locator(".reader-word-row").first().waitFor();
  await button(page, "仪表盘").click();
  await page.getByText("所有学习数据已保存到云端").waitFor();
  assert.equal(await page.locator('a[href^="/signout-with-chatgpt"]').count(), 1);
  return page;
}
async function snapshot(page) {
  const download = page.waitForEvent("download");
  await button(page, "导出备份").click();
  return JSON.parse(readFileSync(await (await download).path(), "utf8"));
}
try {
  assert.equal((await fetch(origin + "/api/state")).status, 401);
  const first = await open(account);
  const bundle = await snapshot(first);
  bundle.data.favorites = ["my-word"];
  bundle.data.customBooks = [{ id: "practice", title: "测试词书", chapters: [{ id: "one", words: [{ id: "my-word", term: "tide" }] }] }];
  bundle.data.bookNavigation.positions.practice = "my-word";
  bundle.studyEvents = [{ id: "e1", wordId: "my-word", type: "word_viewed", occurredAt: Date.now() }];
  first.once("dialog", dialog => dialog.accept());
  const uploaded = first.waitForResponse(r => r.url().endsWith("/api/stats") && r.request().method() === "POST");
  await first.locator('input[accept=".json,application/json"]').setInputFiles({
    name: "test.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(bundle)),
  });
  assert.ok((await uploaded).ok());
  const second = await open(account);
  const restored = await snapshot(second);
  assert.deepEqual(restored.data.customBooks, bundle.data.customBooks);
  assert.deepEqual(restored.data.favorites, bundle.data.favorites);
  assert.deepEqual(restored.data.bookNavigation, bundle.data.bookNavigation);
  assert.equal(restored.studyEvents[0].id, "e1");
  const other = await snapshot(await open(crypto.randomUUID()));
  assert.deepEqual(other.data.favorites, []);
  assert.deepEqual(other.studyEvents, []);
  assert.deepEqual(errors, []);
  console.log("PASS local ChatGPT header fixtures, D1, R2, import, cross-device restore, account isolation");
} finally {
  await browser.close();
}
