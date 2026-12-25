import {readFile} from "node:fs/promises";
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {resolve,sep} from "node:path";

const browser=await chromium.launch({channel:process.env.TEST_BROWSER||"msedge",headless:true,args:["--mute-audio"]});
const root=resolve("dist-tencent");
try {
 for(const width of [1365,390,320]){
  const mobile=width<1024;
  const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:"block",hasTouch:mobile,isMobile:mobile});
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
  if(!process.env.JOURNAL_SITE) await page.route("**/*",route=>{
    const u=new URL(route.request().url());
    if(u.origin!=="http://127.0.0.1:58405") return route.abort();
    if(u.pathname.startsWith("/api/"))return route.fulfill({json:{examples:[]}});
    const path=resolve(root,u.pathname==="/"?"index.html":"."+u.pathname);
    if(!path.startsWith(root+sep))return route.abort();
    return route.fulfill({path});
  });
  const button=name=>page.getByRole("button",{name,exact:true}).first();
  const click=name=>button(name).click();
  await page.addLocatorHandler(button("关闭提示"),locator=>locator.click(),{noWaitAfter:true});
  await page.goto(process.env.JOURNAL_SITE || "http://127.0.0.1:58405/");await click("仅在本机学习");
  const panel=page.locator(mobile?".reader-detail-sheet":"aside");
  await page.locator(".reader-word-row").first().waitFor();


  await click("设置");
  await click("主题与字体");
  await page.getByRole("button",{name:/深海来信/}).click();
  const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await fits();
  const font=page.locator(".study-studio select").first();
  await font.selectOption("Verdana");
  await page.getByText("已保存到此浏览器").waitFor();
  await page.locator('input[accept^="image/jpeg"]').setInputFiles({name:"sample.png",mimeType:"image/png",buffer:await page.screenshot()});
  await button("移除背景").waitFor();
  await click("返回词汇");
  if(mobile)await click("单词详情");
  await panel.locator(".reader-detail-scroll").first().waitFor();
  assert.ok(await panel.locator(".reader-detail-scroll").first().evaluate(el=>getComputedStyle(el).backgroundImage.includes('data:image/png')&&getComputedStyle(el).getPropertyValue('--term-font').includes('Verdana')));
  await panel.getByRole("button",{name:"求大佬赞助"}).click();
  const afdian=page.getByRole("link",{name:"去爱发电赞助"});
  assert.equal(await afdian.getAttribute("href"),"https://ifdian.net/a/ciyaQWQ");
  assert.equal(await afdian.getAttribute("target"),"_blank");
  await fits();
  await click("登记赞助 · 查看感谢墙");
  await page.getByText(/登录后可登记/).waitFor();await fits();
  await click("打卡");
  await click("蓝调夜读");
  const f=page.waitForEvent("download");await click("下载海报");await (await f).saveAs(".cache/poster-"+width+".png");
  await fits();
  await click("报告");
  for(const name of ["近 7 天","近 30 天","本年度"]){await click(name);await page.getByText("浏览趋势").waitFor();await fits();}
  await click("主题");await click("恢复默认字体与背景");await button("移除背景").waitFor({state:"hidden"});
  assert.deepEqual(errors,[]);
  console.log("PASS",width,"theme, font, wallpaper, support, poster, report");
  await page.close();
 }
}finally{await browser.close()}
