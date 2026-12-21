// Run after build:standalone. All requests and storage stay in a temporary browser context.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ALL_WORDS } from "../src/core/vocabulary.js";
import { termKey } from "../src/wordFamilies.js";
import memoryImages from "../src/data/memory-images.json" with { type: "json" };
import worker from "../worker/standalone.js";

const unillustrated = ALL_WORDS.find(word => /^[a-z]{12,}$/i.test(word.term) &&
  !memoryImages[termKey(word.term)] && !memoryImages[word.id]);
const dist = resolve("dist-spa");
const origin = "http://127.0.0.1:58112";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });

async function check(width, height) {
  const mobile = width < 1024;
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
    locale: "zh-CN", reducedMotion: "reduce", serviceWorkers: "block",
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== "GET") errors.push(request.method() + " " + url.pathname);
    if (url.origin !== origin || request.method() !== "GET") return route.abort();
    if (url.pathname === "/api/examples") return route.fulfill({ json: { examples: [] } });
    if (url.pathname.startsWith("/api/")) {
      const response = await worker.fetch(new Request(url), {});
      return route.fulfill({ status: response.status, json: await response.json() });
    }
    const file = resolve(dist, url.pathname === "/" ? "index.html" : "." + url.pathname);
    if (!file.startsWith(dist + sep) || !existsSync(file)) return route.abort();
    return route.fulfill({ path: file });
  });
  const button = (name, scope = page) => scope.getByRole("button", { name, exact: true }).first();
  // Headless Chrome may lack a system speech engine.
  await page.addLocatorHandler(button("关闭提示"), locator => locator.click(), { noWaitAfter: true });
  await page.goto(origin);
  await page.locator(".reader-word-row").getByText("oxygen", { exact: true }).click();
  const pane = mobile ? page.getByRole("dialog", { name: "单词详情" }) : page.locator("aside");
  const detail = name => button(name, pane);
  if (mobile) await button("单词详情").click();
  await detail("查看释义").click();
  const art = pane.locator(".field-art img");
  await art.evaluate(img => img.decode());
  assert.match(await art.getAttribute("src"), /\/memory-images\/oxygen\./);
  await detail("收起").click();
  await detail("展开").click();
  await detail("查看大图").click();
  await detail("关闭大图").click();
  await detail("切换夜间模式").click();
  assert.equal(await page.locator(".reader-theme").getAttribute("data-theme"), "dark");
  await detail("切换日间模式").click();
  assert.equal(await page.locator(".reader-theme").getAttribute("data-theme"), "light");
  await detail("拼写").click();
  if (mobile) await pane.getByLabel("输入单词拼写").fill("oxygen");
  else await page.keyboard.type("oxygen");
  await pane.locator('[data-feedback="correct"]').waitFor();
  await detail("例句").click();
  await detail(mobile ? "下一个" : "下一词").click();
  await detail("查看释义").waitFor();
  await detail(mobile ? "上一个" : "上一词").click();
  await detail("oxygen").waitFor();
  if (mobile) await detail("关闭详情面板").click();
  if (unillustrated) {
    await button("搜索").click();
    await page.locator("main input").fill(unillustrated.term);
    await page.getByRole("option").getByText(unillustrated.term, { exact: true }).first().click();
    if (mobile) await button("单词详情").click();
    await detail("查看释义").click();
    await detail(unillustrated.term).waitFor();
    assert.equal(await pane.locator(".reader-memory, .field-art, .field-thumbnail").count(), 0);
  }
  assert.ok(await pane.locator(".reader-detail-scroll").evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.ok(await page.locator(".reader-word-row.bg-orange-50").evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.deepEqual(errors, []);
  await page.context().close();
  console.log("Reader checks passed", width, height);
}

try {
  for (const [width, height] of [[1365, 890], [1024, 768], [768, 1024], [390, 844], [320, 640]]) {
    await check(width, height);
  }
} finally {
  await browser.close();
}
