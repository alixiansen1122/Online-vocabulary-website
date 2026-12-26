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
  const click=async name=>{
    if(["记忆卡","阅读","备份"].includes(name)&&!await button(name).isVisible())await button("全部工具").click();
    await button(name).click();
  };
  const settings=async()=>{
    await click("设置");
    await page.getByText("学习设置",{exact:true}).click();
    return page.getByRole("switch",{name:"拼对后自动切到下一个词"});
  };
  await page.addLocatorHandler(button("关闭提示"),locator=>locator.click(),{noWaitAfter:true});
  await page.goto("http://127.0.0.1:58405/");

  await page.locator(".reader-word-row").first().waitFor();
  if(!mobile) {
    await page.locator("aside").getByRole("button",{name:"笔记",exact:true}).click();
    const files=page.locator("aside .rich-note-editor input[type=file]");
    await files.setInputFiles({name:"note.md",mimeType:"text/markdown",buffer:Buffer.from("**Test Markdown**")});
    await page.locator("aside .tiptap-note-content strong").filter({hasText:"Test Markdown"}).waitFor();
    await files.setInputFiles("public/memory-images/hydrosphere-a74301fa009a.webp");
    await page.locator("aside .tiptap-note-content img").waitFor();
    await click("学习中心");
    await click("返回词汇");
    await page.locator("aside .tiptap-note-content img").waitFor();
    console.log("PASS Markdown and note image autosave");
  }
  await click("学习中心");
  await page.getByRole("button",{name:"调整目标"}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click("记忆卡");
  await click("评当前词");
  await click("查看答案");
  await page.getByRole("button",{name:/记得 ·/}).click();
  await page.getByText("本组完成",{exact:true}).waitFor();
  await click("阅读");
  await page.locator("textarea").fill("The atmosphere contains oxygen.");
  await page.locator(".study-passage span").filter({hasText:"oxygen"}).click();
  await page.locator(".study-lookup").getByText("加入生词本").click();
  await click("阅读测验");
  await page.locator(".studio-grid button").first().click();
  await click("下一题");
  if(await button("暂停并保存").isVisible())await click("暂停并保存");
  await click("备份");
  const down=page.waitForEvent("download");
  await click("导出完整 ZIP");
  const file=await down;
  await page.locator('input[accept=".zip"]').setInputFiles(await file.path());
  await button("导入已核验备份").waitFor();
  await click("今日");
  await page.getByText("本书掌握度与启动偏好",{exact:true}).click();
  await page.getByLabel("下次打开先看学习中心").check();
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole("button",{name:"调整目标"}).waitFor();
  await click("记忆卡");
  // “记得” enters review state 2 at stage 1, shown as 熟练.
  await page.locator(".study-studio").getByText(/atmosphere.*阶段 1\/5.*熟练/).waitFor();
  await click("返回词汇");
  assert.deepEqual(errors,[]);
  console.log("PASS",width,"card, lookup, favorites, quiz, ZIP, homepage and reload");
  await page.close();
 }
}finally{await browser.close();}
