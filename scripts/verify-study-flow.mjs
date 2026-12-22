import JSZip from "jszip";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {resolve,sep} from "node:path";

const browser=await chromium.launch({channel:"chrome",headless:true,args:["--mute-audio"]});
const root=resolve("dist-spa");
try {
 for(const width of [1365,390]){
  const mobile=width<1024;
  const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:"block",hasTouch:mobile,isMobile:mobile});
  page.setDefaultTimeout(5000);
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  await page.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(u.origin!=="http://127.0.0.1:58405") return route.abort();
    if(u.pathname.startsWith("/api/"))return route.fulfill({json:{examples:[]}});
    const path=resolve(root,u.pathname==="/"?"index.html":"."+u.pathname);
    if(!path.startsWith(root+sep))return route.abort();
    return route.fulfill({path});
  });
  const button=name=>page.getByRole("button",{name,exact:true}).first();
  const click=name=>button(name).click();
  const settings=async()=>{
    await click("设置");
    await page.getByText("学习设置",{exact:true}).click();
    return page.getByRole("switch",{name:"拼对后自动切到下一个词"});
  };
  await page.addLocatorHandler(button("关闭提示"),locator=>locator.click(),{noWaitAfter:true});
  await page.goto("http://127.0.0.1:58405/");
  const panel=page.locator(mobile?".reader-detail-sheet":"aside");
  const selected=()=>page.locator(".reader-word-row.bg-orange-50 .reader-term").innerText();
  const type=async text=>mobile?panel.getByLabel("输入单词拼写").fill(text):page.keyboard.type(text);
  await page.locator(".reader-word-row").first().waitFor();
  const direct=page.getByRole("switch",{name:"直接显示释义",exact:true});
  await settings();
  assert.equal(await direct.isChecked(),false);
  await direct.click();
  const split=page.getByRole("switch",{name:"拼写分隔",exact:true});
  assert.ok(await split.isChecked());
  await split.click();
  await page.getByText("快捷键",{exact:true}).click();
  assert.equal(await page.getByText("切换拼写分隔",{exact:true}).count(),0);
  await click("返回词汇");
  if(mobile)await click("单词详情");
  const meaning=panel.locator(".field-meaning");
  await meaning.waitFor();
  await meaning.click();
  await panel.locator(".field-reveal").waitFor();
  await click(mobile?"下一个":"下一词");
  await meaning.waitFor();
  assert.equal(await selected(),"hydrosphere");
  await click("拼写");
  assert.equal(await panel.locator(".field-entry h2 button").textContent(),"hydrosphere");
  assert.equal(await panel.locator(".spelling-letters .spelling-divider").count(),0);
  await click("例句");
  await click(mobile?"上一个":"上一词");
  await meaning.waitFor();
  await page.reload();
  await page.locator(".reader-word-row").first().waitFor();
  if(mobile)await click("单词详情");
  await meaning.waitFor();
  if(!mobile) {
    await page.keyboard.press("Space");
    await panel.locator(".field-reveal").waitFor();
    await page.keyboard.press("Space");
    await meaning.waitFor();
  } else await click("关闭详情面板");
  await settings();
  assert.ok(await direct.isChecked());
  assert.equal(await split.isChecked(),false);
  await split.click();
  await direct.click();
  await click("返回词汇");
  if(mobile)await click("单词详情");
  await panel.locator(".field-reveal").waitFor();
  console.log("PASS",width,"direct meanings, temporary hide, separation switch, navigation, reload and opt out");
  await click("专注模式");await click("退出专注");
  await page.keyboard.press("F4");
  await panel.locator(".recall-clues > *").first().waitFor();
  await click("拼写");await type("atmosphere");
  await panel.locator("[data-feedback=correct]").waitFor();
  await page.waitForTimeout(1050);
  assert.equal(await selected(),"atmosphere");
  if(mobile)await click("关闭详情面板");
  const toggle=await settings();
  assert.ok(!await toggle.isChecked());await toggle.click();
  await page.getByText("外观与字号",{exact:true}).click();
  await click("雾蓝");
  await page.getByText("记忆图管理与离线学习",{exact:true}).click();
  if(!mobile){
    const download=page.waitForEvent("download",{timeout:60000});
    await click("下载本章离线包");
    const archive=await JSZip.loadAsync(await readFile(await (await download).path()));
    const html=await archive.file("index.html").async("string");
    assert.equal((html.match(/<article>/g)||[]).length,241);
    assert.ok(html.includes("hydrosphere"));
    assert.ok(archive.file("art/2.webp"));
    assert.ok(!Object.keys(archive.files).some(name=>name.endsWith(".mp3")));
    assert.ok(html.includes("speechSynthesis.speak"));
    await page.getByLabel(/附带 Leda/).check();
    const withVoice=page.waitForEvent("download",{timeout:60000});
    await click("下载本章离线包");
    const audioZip=await JSZip.loadAsync(await readFile(await (await withVoice).path()));
    assert.equal(Object.keys(audioZip.files).filter(name=>name.endsWith(".mp3")).length,241);
    assert.ok((await audioZip.file("index.html").async("string")).includes('data-audio="audio/1.mp3"'));
    console.log("PASS offline chapter HTML, 241 words, browser and optional Leda MP3s");
  }
  await click("全书查重");
  await page.locator(".image-library [role=status]").getByText(/人工核对/).waitFor();
  assert.ok(await page.locator(".field-dashboard").evaluate(el=>el.scrollWidth<=el.clientWidth));
  await click("返回词汇");await page.reload();
  const saved=await settings();assert.ok(await saved.isChecked());await click("返回词汇");
  if(mobile)await click("单词详情");
  await click("拼写");await type("atmospherr");await panel.locator("[data-feedback=wrong]").waitFor();
  await page.waitForTimeout(1050);
  assert.equal(await selected(),"atmosphere");
  await type("atmosphere");
  await page.waitForFunction(()=>document.querySelector(".reader-word-row.bg-orange-50 .reader-term")?.textContent==="hydrosphere");
  await type("hydrosphere");
  await panel.locator("[data-feedback=correct]").waitFor();
  await click(mobile?"下一个":"下一词");
  await page.waitForTimeout(1100);
  assert.equal(await selected(),"lithosphere");
  if(mobile) await click("关闭详情面板");
  for(const enabled of [false,true]){
    const next = await settings();
    if(await next.isChecked()!==enabled) await next.click();
    await click("返回词汇");
    await click("今日复习");
    await page.locator(".field-review").waitFor();
    if(await page.getByRole("button",{name:"结束本轮"}).count()===0){
      await click("只练错词");
      await click("开始错词重练");
    }
    await page.getByLabel("输入单词拼写").fill("atmosphere");
    await page.locator("[data-feedback=correct]").waitFor();
    if(!enabled){
      await page.waitForTimeout(1100);
      await click("下一词");
    }
    await page.getByText("本轮练习结束",{exact:true}).waitFor();
    await click("返回设置");
  }
  assert.deepEqual(errors,[]);
  console.log("PASS",width,"focus, hint, gallery, appearance, switch persistence, wrong/correct/manual advance");
  await page.close();
 }
} finally {await browser.close()}
