import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve, extname, sep } from "node:path";
import { once } from "node:events";
import manifest from "../src/data/word-audio.json" with { type: "json" };

const root = resolve("dist-spa");
const types = { ".html":"text/html; charset=utf-8", ".js":"application/javascript", ".css":"text/css", ".mp3":"audio/mpeg", ".webp":"image/webp", ".svg":"image/svg+xml" };
const requests = new Map();
let offline = false;
const server = createServer(async (req,res) => {
  if (offline) return req.destroy();
  const { pathname } = new URL(req.url,"http://localhost");
  if (pathname === "/api/examples") {
    res.writeHead(200, {"Content-Type":"application/json"});
    res.end(JSON.stringify({examples:[{en:"You can see the atmosphere.",zh:"你能看到大气层。"}]}));
    return;
  }
  const file = resolve(root, "."+(pathname === "/" ? "/index.html" : pathname));
  if(!file.startsWith(root+sep)) return res.writeHead(404).end();
  if (pathname.startsWith("/word-audio/")) requests.set(pathname,(requests.get(pathname)||0)+1);
  try {
    const data = await readFile(file);
    res.writeHead(200, {"Content-Type":types[extname(file)]||"application/octet-stream","Cache-Control":"no-store"});
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
server.listen(0,"127.0.0.1");
await once(server,"listening");
const url = "http://127.0.0.1:"+server.address().port+"/";
const browser = await chromium.launch({channel:"chrome",headless:true,args:["--mute-audio"]});
try {
  for (const width of [1365,390]) {
    const mobile = width < 1000;
    const page = await browser.newPage({viewport:{width,height:900},isMobile:mobile,hasTouch:mobile});
    const errors = [];
    page.on("pageerror",err=>errors.push(err.message));
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => {
      window.played = [];
      window.audioErrors = [];
      window.spoken = [];
      const start = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function() {
        this.addEventListener("playing",()=>window.played.push([this.src.slice(0,5),this.playbackRate,this.duration]),{once:true});
        this.addEventListener("error",()=>window.audioErrors.push([this.src.slice(0,20),this.error?.message]),{once:true});
        return start.call(this).catch(e=>{window.audioErrors.push(e.message);throw e});
      };
      speechSynthesis.speak = u=>window.spoken.push([u.text,u.lang,u.rate]);
    });
    const button = name=>page.getByRole("button",{name,exact:true}).first();
    const settings = async () => {
      await button("设置").click();
      await page.getByText("学习设置",{exact:true}).click();
      await page.locator(".voice-settings summary").click();
      await page.getByLabel("离线下载范围").waitFor();
    };
    const clips = async n=>page.waitForFunction(count=>window.played.length >= count,n);
    const cached = async path=>page.waitForFunction(async p=>(await (await caches.open("reader-kokoro-v1")).match(p)) !== undefined, path);
    requests.clear();
    try {
      await page.goto(url);
      await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
      await cached("/word-audio/us/"+manifest.hydrosphere[0]+".mp3");
      if (mobile) await button("单词详情").click();
      const pane = page.locator(mobile?".reader-detail-sheet":"aside");
      await pane.locator(".field-pronunciation button").click();
      await clips(1);
      assert.equal(requests.get("/word-audio/us/"+manifest.atmosphere[0]+".mp3"),1);
      if (mobile) await button("关闭详情面板").click();
      await settings();
      await button("英音 · Emma").click();
      await button("2 次").click();
      await page.getByLabel("单词语速",{exact:true}).press("ArrowLeft");
      await page.locator(".voice-preview").click();
      await clips(3);
      assert.equal(requests.get("/word-audio/uk/"+manifest.atmosphere[2]+".mp3"),1);
      assert.ok(await page.evaluate(()=>played.slice(-2).every(p=>p[0]==="blob:" && Math.abs(p[1]-.9)<.001 && p[2]>.5)));
      await page.locator(".voice-settings").screenshot({path:".cache/word-voice-"+width+".png"});
      assert.ok(await page.locator(".voice-settings").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await button("1 次").click();
      await page.getByRole("switch",{name:"切词时自动发音",exact:true}).click();
      await page.getByLabel("离线下载口音").selectOption("both");
      await page.waitForFunction(()=>document.querySelector(".voice-download progress")?.max===482);
      await page.locator(".voice-download .primary").click();
      if (!mobile) {
        await button("暂停下载").click();
        await button("继续下载").click();
      }
      await page.getByText("已全部缓存",{exact:true}).waitFor({timeout:80000});
      await button("返回词汇").click();
      if(mobile) await button("单词详情").click();
      await pane.getByRole("button",{name:"查看释义",exact:true}).first().click();
      await pane.getByRole("button",{name:"朗读例句 1",exact:true}).click();
      assert.equal(await page.evaluate(()=>spoken[0][1]),"en-GB");
      assert.equal(await page.evaluate(()=>spoken[0][2]),1);
      offline = true;
      await page.context().setOffline(true);
      await pane.locator(".field-pronunciation button").click();
      await clips(4);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.getByRole("searchbox").fill("lithosphere");
      await button("英音").click();
      await clips(1);
      await button("美音").click();
      await clips(2);
      offline = false;
      await page.context().setOffline(false);
      await page.goto(url);
      await settings();
      assert.equal(await button("英音 · Emma").getAttribute("aria-pressed"),"true");
      assert.equal(await page.getByLabel("单词语速",{exact:true}).inputValue(),"0.9");
      assert.equal(await page.getByRole("switch",{name:"切词时自动发音",exact:true}).isChecked(),false);
      await button("清理缓存").click();
      await button("确认清理").click();
      await page.getByText("本机发音缓存已清理。").waitFor();
      assert.equal(await page.evaluate(()=>caches.has("reader-kokoro-v1")),false);
      assert.deepEqual(errors,[]);
      console.log("PASS",width,"real MP3s, Heart/Emma, prefetch, replay, speed, 482 clips, Web Speech examples, offline launch, settings, clear");
    } catch (e) {
      console.error(e.message.slice(0,170),errors,await page.evaluate(()=>({body:document.body.innerText.slice(0,160), audioErrors,played,spoken,ui:document.querySelector(".voice-settings")?.innerText})));
      throw e;
    } finally { await page.close(); }
  }
} finally { server.closeAllConnections(); server.close(); await browser.close(); }
