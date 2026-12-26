import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

const browser = await chromium.launch(existsSync("/usr/bin/chromium")
  ? {executablePath:"/usr/bin/chromium",args:["--mute-audio"]} : {channel:"chrome"});
const base = process.env.READER_URL || "http://127.0.0.1:5173";
try {
  for (const width of [1280,375]) {
    const p = await browser.newPage({viewport:{width,height:860},serviceWorkers:"block"});
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on("pageerror",e=>errors.push(e.message));
    await p.route("**/*",r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    const click = name=>p.getByRole("button",{name,exact:true}).first().click();
    const coach = p.locator("section.coach");
    async function open() {
      await p.goto(base+"/?coach=1");
      await click("仅在本机学习");
      await click("设置");
      await coach.waitFor();
    }
    try {
      await open();
      await click("生成计划");
      await coach.getByText(/没有符合条件/).waitFor();
      await click("取消计划");
      await coach.getByLabel("告诉教练你的计划").fill("本书练习 1 分钟");
      await click("生成计划");
      const terms = await coach.locator("li b").allTextContents();
      assert.equal(terms.length,2);
      assert.ok(await coach.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await click("开始练习");
      const input = coach.getByLabel("输入单词拼写");
      const target = terms[0].toLowerCase().replace(/[^a-z]/g,"");
      await input.fill("z".repeat(target.length));
      await coach.getByText(/拼写错误/).waitFor();
      await input.fill(target);
      await click("下一词");
      await click("跳过");
      await coach.getByText("首答正确 0 / 1 · 未答 1").waitFor();
      await click("返回计划");
      await open();
      await click("生成计划");
      await coach.getByText(/拼写 2 次，错 1 次/).waitFor();
      assert.deepEqual(await coach.locator("li b").allTextContents(),terms.slice(0,1));
      assert.deepEqual(errors,[]);
      console.log("PASS",width);
    } catch(e) {
      console.error(errors,(await p.locator("body").innerText()).slice(0,450));
      throw e;
    } finally { await p.close(); }
  }
} finally { await browser.close(); }
