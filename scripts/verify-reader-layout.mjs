// Run after build:standalone. All requests and storage stay in a temporary browser context.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { BACKGROUND_PRESETS, DEFAULT_BACKGROUND_COLOR } from "../src/core/readerSettings.js";
import { ALL_WORDS } from "../src/core/vocabulary.js";
import { termKey } from "../src/wordFamilies.js";
import memoryImages from "../src/data/memory-images.json" with { type: "json" };
import worker from "../worker/standalone.js";

const unillustrated = ALL_WORDS.find(word => /^[a-z]{12,}$/i.test(word.term) &&
  !memoryImages[termKey(word.term)] && !memoryImages[word.id]);
const dist = resolve("dist-spa");
const origin = "http://127.0.0.1:58112";
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });

async function checkTheme(page, button, mobile) {
  const click = name => button(name).click();
  const background = selector => page.locator(selector).first().evaluate(el => getComputedStyle(el).backgroundColor);
  const expectPaper = async (color, ...selectors) => {
    await page.waitForFunction(value => document.querySelector('meta[name="theme-color"]').content === value, color);
    const rgb = "rgb(" + color.slice(1).match(/../g).map(pair => parseInt(pair, 16)).join(", ") + ")";
    // The sheet is rendered by AnimatePresence and can commit one frame after the browser chrome.
    await page.waitForFunction(({selectors,rgb}) => selectors.every(selector => {
      const element=document.querySelector(selector);
      return element && getComputedStyle(element).backgroundColor === rgb;
    }),{selectors,rgb});
    for (const selector of selectors) assert.equal(await background(selector), rgb, selector + " " + color);
  };
  const surfaces = [".reader-word-list", ".reader-bottom-nav", "aside", ".reader-detail-tabs"];
  await click("更改背景颜色");
  const raised = new Set();
  for (const { label, value } of BACKGROUND_PRESETS) {
    await click(label);
    await expectPaper(value, ...surfaces, ".theme-color-popover input[type=text]");
    raised.add(await background(".theme-color-popover"));
  }
  assert.equal(raised.size, BACKGROUND_PRESETS.length);
  const add = "添加自定义颜色";
  const hex = page.locator("#reader-background-hex");
  const selected = "#B7E5D3";
  const yellow = await button("纸质黄").boundingBox();
  const plus = await button(add).boundingBox();
  assert.ok(plus.x > yellow.x && Math.abs(yellow.y - plus.y) < 1);
  await click(add);
  assert.ok(await button("保存并使用").isDisabled());
  await hex.fill("#ZZZZZZ");
  assert.ok(await button("保存并使用").isDisabled());
  await hex.fill(selected.toLowerCase());
  await click("取消");
  await expectPaper("#F3E8C8", ...surfaces);
  await click(add);
  await hex.fill(selected.toLowerCase());
  await click("保存并使用");
  await expectPaper(selected, ...surfaces);
  await click("纯白");
  await click(selected);
  await expectPaper(selected, ...surfaces);
  await click(add);
  assert.ok(await button("保存并使用").isDisabled());
  await hex.press("Escape");
  await button("保存并使用").waitFor({ state: "hidden" });
  assert.ok(await page.locator(".theme-color-popover").evaluate(el => el.scrollWidth <= el.clientWidth));
  const custom = "#2F213B";
  await page.locator(".theme-color-popover input[type=text]").fill(custom);
  await expectPaper(custom, ...surfaces);
  await button("关闭背景颜色设置").click({ position: { x: 8, y: 8 } });
  await page.reload();
  await expectPaper(custom, "html", ...surfaces);
  await click("更改背景颜色");
  await button(selected).waitFor();
  await click("移除颜色 " + selected);
  assert.equal(await button(selected).count(), 0);
  await expectPaper(custom, ...surfaces);
  await page.keyboard.press("Escape");
  await page.locator(".theme-color-popover").waitFor({ state: "hidden" });
  if (mobile) await click("单词详情");
  const pane = mobile ? ".reader-detail-sheet" : "aside";
  await expectPaper(custom, pane);
  await click("切换日间模式");
  await expectPaper(DEFAULT_BACKGROUND_COLOR, pane, ...surfaces);
  await click("切换夜间模式");
  await expectPaper(custom, pane, ...surfaces);
  if (mobile) await click("关闭详情面板");
  await click("跳转章节");
  await expectPaper(custom, "#chapter-jump-menu");
  await button("关闭章节菜单").click({ position: { x: 8, y: 8 } });
  await click("搜索");
  await expectPaper(custom, "main", "main header");
  await click("返回词汇");
  await click("统计");
  await expectPaper(custom, ".field-stats", ".field-stats header");
  await click("返回设置");
  await expectPaper(custom, ".field-dashboard", ".field-dashboard header");
  await click("查看复习计划");
  await expectPaper(custom, ".field-review", ".field-review header");
  await click("返回设置");
  await click("返回词汇");
}

async function checkBookSwitch(page, button) {
  const click = name => button(name).click();
  const selected = page.locator(".reader-word-row.bg-orange-50 .reader-term");
  async function expectWord(book, word) {
    await page.getByRole("heading", { name: book, exact: true }).waitFor();
    await selected.filter({ hasText: word }).waitFor();
    assert.equal(await selected.textContent(), word);
    await page.waitForFunction(() => {
      const row = document.querySelector(".reader-word-row.bg-orange-50 .reader-term")?.getBoundingClientRect();
      const list = document.querySelector(".reader-word-scroll").getBoundingClientRect();
      return row && row.y >= list.y && row.bottom <= list.bottom;
    });
  }
  async function search(term) {
    await click("搜索");
    const input = page.locator("main input");
    await input.fill(term);
    await page.getByRole("option").getByText(term, { exact: true }).first().click();
  }

  const main = await page.locator("main h1").textContent();
  await search("photosynthesis");
  await expectWord(main, "photosynthesis");
  await page.keyboard.press("]");
  await page.getByRole("heading", { name: "生词本", exact: true }).waitFor();
  await page.keyboard.press("]");
  await expectWord(main, "photosynthesis");

  await click("设置");
  await page.getByText("学习设置", { exact: true }).click();
  await page.getByLabel("快捷切换的目标词书").selectOption("practice");
  await page.getByText("快捷键",{exact:true}).click();
  const shortcut = page.getByRole("button", { name: /快速切换词书/ });
  await shortcut.click();
  await shortcut.press("8");
  await click("返回词汇");
  await page.keyboard.press("]");
  await expectWord(main, "photosynthesis");
  await page.keyboard.press("8");
  await expectWord("测试词书", "sample0");
  await search("sample91");
  await expectWord("测试词书", "sample91");
  await page.keyboard.press("8");
  await expectWord(main, "photosynthesis");
  await page.reload();
  await expectWord(main, "photosynthesis");
  await page.keyboard.press("8");
  await expectWord("测试词书", "sample91");
  await page.reload();
  await expectWord("测试词书", "sample91");
  await click("切换到" + main);
  await expectWord(main, "photosynthesis");
}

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
  const checkBooks = width === 1365 || width === 390;
  if (checkBooks) {
    await page.addInitScript(() => {
      const words = Array.from({ length: 100 }, (_, i) => ({ id: "custom-" + i, term: "sample" + i }));
      const customBooks = [{ id: "practice", title: "测试词书", chapters: [{ id: "chapter", words }] }];
      localStorage.setItem("offline_vocab_reader_v1", JSON.stringify({ customBooks }));
    });
  }
  await page.goto(origin);
  await page.locator(".reader-word-row").getByText("hydrosphere", { exact: true }).click();
  const pane = mobile ? page.getByRole("dialog", { name: "单词详情" }) : page.locator("aside");
  const detail = name => button(name, pane);
  if (mobile) await button("单词详情").click();
  const heading = pane.locator(".field-entry h2 button");
  await detail("hydrosphere").waitFor();
  assert.equal(await heading.textContent(), "hy·dros·phere");
  await detail("查看释义").click();
  assert.doesNotMatch(await pane.locator(".field-pronunciation").textContent(), /hy·dros·phere/);
  await detail("拼写").click();
  const input = pane.locator("[data-spelling-input]");
  if (mobile) await input.fill("hy");
  else await page.keyboard.type("hy");
  const letters = pane.locator(".spelling-letters");
  const checkSeparation = async separated => {
    assert.equal(await heading.textContent(), separated ? "hy·dros·phere" : "hydrosphere");
    assert.equal(await letters.locator(".spelling-divider").count(), separated ? 2 : 0);
    assert.equal(await input.inputValue(), "hy");
    assert.equal(await letters.locator(".spelling-slot").count(), 11);
    assert.equal(await pane.locator("[data-feedback]").count(), 0);
    assert.ok(await letters.evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.ok(await letters.evaluate(el => parseFloat(getComputedStyle(el).fontSize)) >= (mobile ? 24 : 32));
  };
  await checkSeparation(true);
  await page.keyboard.press("-");
  await checkSeparation(false);
  await page.keyboard.press("_");
  await checkSeparation(true);
  if (mobile) await input.fill("hydrosphere");
  else await page.keyboard.type("drosphere");
  await pane.locator('[data-feedback="correct"]').waitFor();
  await pane.getByLabel("当前单词拼写成功 1 次，失败 0 次").waitFor();
  await detail("例句").click();
  await detail(mobile ? "下一个" : "下一词").click();
  await detail(mobile ? "下一个" : "下一词").click();
  await detail("oxygen").waitFor();
  await detail("查看释义").click();
  const art = pane.locator(".field-art img");
  await art.evaluate(img => img.decode());
  assert.equal(await art.getAttribute("src"), memoryImages.oxygen.src);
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
  if (mobile && await pane.isVisible()) await detail("关闭详情面板").click();
  await checkTheme(page, button, mobile);
  if (checkBooks) await checkBookSwitch(page, button);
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
