// Build the SPA and run wrangler deploy --dry-run --outdir .cache/cf/bundle first.
// All users, sessions, Turnstile responses and data in this test are local fixtures.
import JSZip from "jszip";
import { recordingFor } from "../src/services/leda.js";
import { chromium } from "playwright-core";
import { Miniflare, Response } from "miniflare";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { maintain } from "../worker/history.js";

const cfg = JSON.parse(readFileSync("wrangler.reader.jsonc"));
const mock = new Miniflare({
  modules: true, scriptPath: ".cache/cf/bundle/reader.js", compatibilityDate: cfg.compatibility_date,
  d1Databases: ["DB"], r2Buckets: ["BOOKS"], host: "127.0.0.1",
  ratelimits: Object.fromEntries(cfg.ratelimits.map(r => [r.name, { simple: r.simple }])),
  bindings: { TURNSTILE_SITE_KEY: "fixture", TURNSTILE_SECRET_KEY: "fixture", AUTH_SECRET: crypto.randomUUID() },
  outboundService: async request => {
    assert.equal(request.url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const action = (await request.formData()).get("response");
    return Response.json({ success: true, hostname: "127.0.0.1", action });
  },
});
const origin = (await mock.ready).origin;
const db = await mock.getD1Database("DB");
for (const sql of ["0001_reader","0002_memory_art","0003_studio"].flatMap(file => readFileSync("cloudflare/migrations/"+file+".sql", "utf8").split(";"))) {
  if (sql.trim()) await db.prepare(sql).run();
}
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio"] });
const button = (page, name) => page.getByRole("button", { name, exact: true }).first();
const errors = [];
const password = crypto.randomUUID();
async function open(login, create, mobile = false) {
  const page = await browser.newPage({ serviceWorkers: "block", viewport: mobile ? { width:390,height:844 } : { width:1365,height:900 } });
  page.setDefaultTimeout(8000);
  page.on("pageerror", e => { errors.push(e.message); console.error(e.message); });
  page.on("response", async r => { if (r.status() >= 400 && r.url().includes("/api/")) errors.push([r.url(),r.status(),(await r.text()).slice(0,100)]); });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname === "challenges.cloudflare.com") return route.fulfill({
      contentType: "application/javascript", body: "window.turnstile={render:(el,opt)=>{opt.callback(opt.action);return 1}, remove:()=>{}}",
    });
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/examples") return route.fulfill({ json: { examples: [] } });
    if (url.pathname.startsWith("/api/")) return route.continue();
    return route.fulfill({ path: "dist-cloudflare" + (url.pathname === "/" ? "/index.html" : url.pathname) });
  });
  await page.addLocatorHandler(button(page, "关闭提示"), locator => locator.click(), { noWaitAfter:true });
  await page.goto(origin);
  if (create) await button(page, "注册账号").click();
  await page.locator("[name=login]").fill(login);
  await page.locator("[name=password]").fill(password);
  if (create) await page.locator("[name=confirm]").fill(password);
  await button(page, create ? "注册并登录" : "登录").click();
  await page.locator(".reader-word-row").first().waitFor();
  return page;
}
async function snapshot(page) {
  const download = page.waitForEvent("download");
  await button(page, "导出备份").click();
  return JSON.parse(readFileSync(await (await download).path(), "utf8"));
}
const headers = { "content-type": "application/json", Origin: origin };
try {
  assert.equal((await fetch(origin+"/api/state")).status,401);
  const invalid = {login:"reader",proof:"a".repeat(64),token:"wrong-action"};
  assert.equal((await fetch(origin+"/api/register",{method:"POST",headers,body:JSON.stringify(invalid)})).status,403);
  const a = await open("Reader", true);
  assert.equal((await a.request.get(origin+"/api/admin")).status(),403);
  assert.equal((await a.request.put(origin+"/api/state",{headers,data:{protocol:2,owner:"different",version:0}})).status(),403);
  await button(a,"设置").click();
  const bundle = await snapshot(a);
  for (const name of ["expandMemoryImages","hideShortcutHints","quickTheme","savedColors"]) delete bundle.data[name];
  bundle.data.customBooks = [{ id:"practice",title:"测试词书",chapters:[{id:"one",words:[{id:"my-word",term:"tide"}]}] }];
  bundle.data.favorites = ["my-word"];
  bundle.studyEvents = [{id:"imported",wordId:"my-word",type:"word_viewed",occurredAt:Date.now()}];
  a.once("dialog",dialog=>dialog.accept());
  const saved = a.waitForResponse(r=>r.url().endsWith("/api/stats") && r.request().method()==="POST");
  await a.locator('input[accept=".json,application/json"]').setInputFiles({ name:"legacy.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(bundle)) });
  assert.ok((await saved).ok());
  const devicePage=a;
  const clickLookup=name=>button(a,name).click();
  await clickLookup("新建生词本");
  await devicePage.getByLabel("生词本名称").fill("跨端摘录");
  await clickLookup("创建");
  const [notebookId]=await devicePage.getByLabel("例句生词默认加入").selectOption({label:"跨端摘录"});
  await clickLookup("学习中心");
  await clickLookup("阅读");
  await devicePage.locator(".study-studio textarea").fill("Zzztestword");
  await devicePage.locator(".study-passage span").first().click();
  await devicePage.getByLabel("手填释义").fill("跨端核验");
  await clickLookup("加入词书");
  await devicePage.getByRole("button",{name:"已加入",exact:true}).waitFor();
  await clickLookup("设置");
  await a.getByText("学习设置",{exact:true}).click();
  await a.locator(".voice-settings summary").click();
  await a.getByLabel("美音来源").selectOption("leda");
  await a.getByLabel("英音来源").selectOption("browser");
  await a.locator(".voice-settings summary").click();
  await a.getByRole("switch",{name:"直接显示释义"}).click();
  await a.getByRole("switch",{name:"拼写分隔",exact:true}).click();
  await a.getByRole("switch",{name:"默认展开联想记忆图"}).click();
  await a.locator("#quick-book").selectOption("practice");
  await a.getByRole("switch",{name:"拼对后自动切到下一个词"}).click();
  await a.getByText("快捷键",{exact:true}).click();
  await a.getByRole("button",{name:/下一个单词/}).first().click();
  await a.keyboard.press("F8");
  await button(a,"返回词汇").click();
  await button(a,"更改背景颜色").click();
  await button(a,"添加自定义颜色").click();
  await a.locator("#reader-background-hex").fill("#CDDFEE");
  await button(a,"保存并使用").click();
  await button(a,"夜林").click();
  await button(a,"关闭背景颜色设置").click({position:{x:2,y:2}});
  await button(a,"切换英美发音").click();
  await button(a,"隐藏快捷键提示").click();
  await a.keyboard.press("F8");
  await a.keyboard.press("F8");
  await a.locator('aside h2 [aria-label="lithosphere"]').waitFor();
  await button(a,"设置").click();
  await a.getByRole("link",{name:"退出"}).click();
  await button(a,"登录").waitFor();
  assert.equal((await a.request.get(origin+"/api/state")).status(),401);
  const b = await open("reader",false,true);
  await b.locator('[role="dialog"] h2 [aria-label="lithosphere"]').waitFor();
  assert.equal(await b.locator(".reader-theme").first().getAttribute("data-theme"),"dark");
  const cloud = await (await b.request.get(origin+"/api/state")).json();
  assert.equal(cloud.state.shortcutKeys.next,"F8");
  assert.equal(cloud.state.accent,"uk");
  assert.equal(cloud.state.autoAdvance,true);
  assert.equal(cloud.state.notebooks[notebookId],"跨端摘录");
  assert.equal(cloud.state.exampleBookId,notebookId);
  assert.equal(cloud.state.lookupWords["lookup:zzztestword"].meaning,"跨端核验");
  assert.equal(cloud.state.bookMarks[JSON.stringify([notebookId,"lookup:zzztestword"])],true);
  assert.equal(cloud.state.directMeanings,true);
  assert.equal(cloud.state.usWordVoice,"leda");
  assert.equal(cloud.state.ukWordVoice,"browser");
  assert.equal(cloud.state.spellingSeparated,false);
  await b.locator(".reader-detail-sheet .field-meaning").waitFor();
  assert.deepEqual(cloud.state.savedColors,["#CDDFEE"]);
  assert.equal(cloud.state.expandMemoryImages,false);
  assert.equal(cloud.state.hideShortcutHints,true);
  assert.equal(cloud.state.bookNavigation.targetId,"practice");
  assert.deepEqual(cloud.state.customBooks,bundle.data.customBooks);
  assert.deepEqual(cloud.state.favorites,bundle.data.favorites);
  console.log("PASS account, old backup, logout flush, mobile resume, theme, shortcut, preferences and R2 book");
  await b.context().setOffline(true);
  await button(b,"下一个").click();
  await b.locator('[role="dialog"] h2 [aria-label="oxygen"]').waitFor();
  const reconnected = b.waitForResponse(r=>r.url().endsWith("/api/state") && r.request().method()==="PUT");
  await b.context().setOffline(false);
  assert.ok((await reconnected).ok());
  const c = await open("another",true);
  await button(c,"设置").click();
  const other = await snapshot(c);
  assert.deepEqual(other.studyEvents,[]);
  assert.deepEqual(other.data.favorites,[]);
  assert.equal(other.data.accent,"us");
  assert.deepEqual(other.data.savedColors,[]);
  await b.waitForFunction(async () => (await (await fetch("/api/stats?after=0")).json()).events.length === 4);
  const bucket = await mock.getR2Bucket("BOOKS");
  await maintain({DB:db,BOOKS:bucket},Date.now()+9*86400000);
  const archived = await db.prepare("SELECT * FROM history WHERE user_id=?").bind(cloud.owner).first();
  assert.ok(archived.object_key && !archived.events);
  await db.prepare("UPDATE accounts SET admin=1 WHERE user_id=?").bind(cloud.owner).run();
  await db.prepare("INSERT INTO studio_operators VALUES (?)").bind(cloud.owner).run();
  const d = await open("reader",false);
  await d.locator('aside h2 [aria-label="oxygen"]').waitFor();
  await button(d,"学习中心").click();
  await button(d,"备份").click();
  await button(d,"查询历史版本").click();
  await button(d,"合并此版").waitFor();
  await button(d,"运营管理").click();
  await d.getByText("本站概况",{exact:true}).waitFor();
  const clip = await recordingFor("oxygen","us");
  const buffer = readFileSync("public"+clip.pack.url).subarray(clip.start,clip.end);
  await d.getByLabel("选择校正录音").setInputFiles({name:"oxygen.mp3",mimeType:"audio/mpeg",buffer});
  d.once("dialog",dlg=>dlg.accept());
  await button(d,"发布校正录音").click();
  await d.getByText("校正录音已发布",{exact:true}).waitFor();
  await d.getByPlaceholder("标题").fill("studio fixture");
  await d.getByPlaceholder("正文").fill("notice content");
  d.once("dialog",dlg=>dlg.accept());
  await button(d,"确认发布").click();
  await d.getByText("已发布",{exact:true}).waitFor();
  await button(d,"返回词汇").click();
  await d.locator("aside .voice-badge").click();
  await button(d,"试听美音").click();
  await d.locator("aside .voice-panel [role=status]").filter({hasText:"美音 · 校正录音"}).waitFor();
  await button(d,"发音纠错").click();
  assert.match(await d.getByLabel("发音问题").inputValue(),/oxygen.*美音.*校正录音/);
  await button(d,"提交纠错").click();
  await d.getByText("已提交发音纠错").waitFor();
  console.log("PASS signed studio admin, audio replacement, playback and feedback");
  await button(d,"设置").click();
  await d.getByText("管理员 · 存储与活跃度").waitFor();
  await d.getByText("记忆图管理与离线学习",{exact:true}).click();
  await button(d,"管理公共图库").click();
  const imagePath="public"+JSON.parse(readFileSync("src/data/memory-images.json","utf8")).hydrosphere.src;
  const upload=async (page,action)=>{
    const archive=new JSZip();
    archive.file("chapter/hydrosphere.webp",readFileSync(imagePath));
    await page.getByLabel("批量导入图片").setInputFiles(action==="确认公共发布"?{
      name:"gallery.zip", mimeType:"application/zip", buffer:await archive.generateAsync({type:"nodebuffer"})
    }:imagePath);
    await page.locator('[aria-label="匹配单词 1"]').waitFor();
    assert.equal(await page.locator('[aria-label="匹配单词 1"]').inputValue(),"hydrosphere");
    if(action==="确认公共发布"){
      await button(page,"OCR 核对英文与释义").click();
      await page.getByText(/文字识别完成/).waitFor({timeout:30000});
      console.log("PASS OCR in local worker");
    }
    page.once("dialog",dialog=>dialog.accept());
    await button(page,action).click();
    await page.getByText("图片已同步",{exact:true}).waitFor();
  };
  await upload(d,"确认公共发布");
  await c.getByText("记忆图管理与离线学习",{exact:true}).click();
  await button(c,"刷新图册").click();
  const listRow=c.locator(".image-library li").filter({hasText:"hydrosphere"});
  await listRow.getByText("公共",{exact:true}).waitFor();
  assert.equal(await button(c,"管理公共图库").count(),0);
  await upload(c,"保存我的图片");
  await listRow.getByText("个人",{exact:true}).waitFor();
  const otherDevice=await open("another",false);
  await button(otherDevice,"设置").click();
  await otherDevice.getByText("记忆图管理与离线学习",{exact:true}).click();
  const remoteRow=otherDevice.locator(".image-library li").filter({hasText:"hydrosphere"});
  await remoteRow.getByText("个人",{exact:true}).waitFor();
  await remoteRow.locator("img[src^='data:image/webp']").waitFor();
  otherDevice.once("dialog",dialog=>dialog.accept());
  await remoteRow.getByText("恢复默认",{exact:true}).click();
  await remoteRow.getByText("公共",{exact:true}).waitFor();
  await otherDevice.close();
  console.log("PASS publish, personal override, second device read and public fallback");
  const copy = await snapshot(d);
  assert.equal(copy.studyEvents.length,4);
  assert.deepEqual(copy.data.savedColors,["#CDDFEE"]);
  assert.ok(copy.studyEvents.some(e=>e.id==="imported"));
  assert.equal((await bucket.list({prefix:"users/"+encodeURIComponent(cloud.owner)+"/snapshots/"})).objects.length,1);
  await button(d,"返回词汇").click();
  await d.keyboard.press("]");
  await d.locator('aside h2 [aria-label="tide"]').waitFor();
  await d.keyboard.press("]");
  await d.locator('aside h2 [aria-label="oxygen"]').waitFor();
  await d.keyboard.press("]");
  await button(d,"设置").click();
  await d.getByRole("link",{name:"退出"}).click();
  await button(d,"登录").waitFor();
  const e = await open("reader",false);
  await e.locator('aside h2 [aria-label="tide"]').waitFor();
  await e.locator("aside .field-meaning").waitFor();
  await e.keyboard.press("]");
  await e.locator('aside h2 [aria-label="oxygen"]').waitFor();
  await e.locator("aside .field-meaning").waitFor();
  const rejected = await d.request.post(origin+"/api/login",{headers,data:{...invalid,token:"login"}});
  assert.equal(rejected.status(),401);
  let status;
  for(let i=0;i<11;i++) {
    status = (await d.request.post(origin+"/api/register",{headers,data:invalid})).status();
    if (status===429) break;
  }
  assert.equal(status,429);
  assert.deepEqual(errors,[]);
  console.log("PASS offline reconnect, isolation, rate limit, per-book positions, archived history, automatic snapshots, admin permissions and desktop resume");
} finally {
  await browser.close();
  await mock.dispose();
}
