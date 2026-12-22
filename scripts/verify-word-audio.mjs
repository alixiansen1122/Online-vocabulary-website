import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve, extname, sep } from "node:path";
import { once } from "node:events";

const root = resolve("dist-spa");
const types = { ".html":"text/html; charset=utf-8", ".js":"application/javascript", ".css":"text/css", ".mp3":"audio/mpeg", ".webp":"image/webp", ".svg":"image/svg+xml" };
const requests = new Map();
let offline = false, failAudio = false;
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
  if (pathname.startsWith("/leda/")) {
    requests.set(pathname,(requests.get(pathname)||0)+1);
    if(failAudio)return res.writeHead(503).end();
  }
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
      window.spoken = [];
      window.played = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){
        this.addEventListener("playing",()=>played.push([this.src.slice(0,5),this.playbackRate,this.duration]),{once:true});
        return play.call(this);
      };
      const synth = window.speechSynthesis;
      const voices = [{lang:"en-US",localService:false},{lang:"en-GB",localService:true},{lang:"en-US",localService:true}];
      synth.getVoices = () => voices;
      // Use a plain object to allow mock voices without platform-specific voice IDs.
      window.SpeechSynthesisUtterance = class { constructor(text){ this.text=text; } };
      synth.speak = u => {
        window.spoken.push([u.text,u.lang,u.rate,u.voice?.localService]);
        u.onstart?.();
        setTimeout(()=>u.onend?.({type:"end"}),50);
      };
      if (!sessionStorage.seeded) {
        sessionStorage.seeded = "1";
        caches.open("reader-kokoro-v1").then(c=>c.put("/obsolete",new Response("old audio")));
      }
    });
    const button = name=>page.getByRole("button",{name,exact:true}).first();
    const settings = async () => {
      await button("设置").click();
      await page.getByText("学习设置",{exact:true}).click();
      await page.locator(".voice-settings summary").click();
      await page.getByLabel("离线下载范围").waitFor();
    };
    requests.clear();
    try {
      await page.goto(url);
      await page.waitForFunction(()=>navigator.serviceWorker.controller);
      await page.waitForFunction(async()=>!(await caches.has("reader-kokoro-v1")));
      if (mobile) await button("单词详情").click();
      const pane = page.locator(mobile?".reader-detail-sheet":"aside");
      await pane.locator(".field-pronunciation button").click();
      assert.deepEqual(await page.evaluate(()=>spoken.at(-1)),["atmosphere","en-US",1,true]);
      if (mobile) await button("关闭详情面板").click();
      await settings();
      await page.getByText(/已检测到本机美音、英音/).waitFor();
      const us = page.getByLabel("美音来源"), uk = page.getByLabel("英音来源");
      const preview = page.locator(".voice-preview");
      const accents = page.locator(".voice-accents button");
      assert.equal(await us.inputValue(),"browser");
      assert.equal(await uk.inputValue(),"leda");
      assert.equal(requests.size,0);
      await accents.last().click();
      await button("2 次").click();
      await page.getByLabel("单词语速",{exact:true}).press("ArrowLeft");
      await preview.click();
      await page.waitForFunction(()=>played.length>=2);
      assert.ok(await page.evaluate(()=>played.every(p=>p[0]==="blob:"&&Math.abs(p[1]-.9)<.001&&p[2]>.5)));
      assert.equal(await page.evaluate(()=>spoken.length),1);
      assert.equal(requests.size,1);
      assert.ok([...requests.keys()][0].startsWith("/leda/uk/"));
      await button("1 次").click();
      await uk.selectOption("browser");
      await preview.click();
      await page.waitForFunction(()=>spoken.length===2);
      assert.equal(await page.evaluate(()=>spoken.at(-1)[1]),"en-GB");
      assert.equal(await page.evaluate(()=>played.length),2);
      await us.selectOption("leda");
      await accents.first().click();
      failAudio=true;
      await preview.click();
      await page.waitForFunction(()=>spoken.length===3);
      assert.equal(await page.evaluate(()=>spoken.at(-1)[1]),"en-US");
      failAudio=false;
      await preview.click();
      await page.waitForFunction(()=>played.length===3);
      assert.ok([...requests.keys()].some(path=>path.startsWith("/leda/us/")));
      await accents.last().click();
      await uk.selectOption("leda");
      await us.selectOption("browser");
      await button("一键下载词表").click();
      await page.getByText("241 / 241 词",{exact:true}).waitFor();
      await page.getByLabel("离线下载范围").selectOption("book");
      await button("一键下载词表").click();
      await page.getByText("3631 / 3631 词",{exact:true}).waitFor();
      await page.getByLabel("离线内容").selectOption("both");
      await button("下载词表和录音").click();
      if(!mobile){
        await button("暂停下载").click();
        await page.getByText(/已暂停/).waitFor();
        await button("下载词表和录音").click();
      }
      await page.getByText(/词表和录音已保存/).waitFor({timeout:60000});
      assert.equal(requests.size,454);
      assert.equal(await us.inputValue(),"browser");
      assert.equal(await uk.inputValue(),"leda");
      await page.locator(".voice-settings").screenshot({path:".cache/leda-settings-"+width+".png"});
      assert.ok(await page.locator(".voice-settings").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await button("返回词汇").click();
      if(mobile) await button("单词详情").click();
      await pane.getByRole("button",{name:"查看释义",exact:true}).first().click();
      await pane.getByRole("button",{name:"朗读例句 1",exact:true}).click();
      assert.deepEqual(await page.evaluate(()=>spoken.at(-1).slice(1)),["en-GB",1,true]);
      offline=true;
      await page.context().setOffline(true);
      await pane.locator(".field-pronunciation button").click();
      await page.waitForFunction(()=>played.length===4);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.getByRole("searchbox").fill("tub");
      const row=page.locator("article").filter({has:page.getByText("tub",{exact:true})});
      await row.getByText("美音 · 浏览器").click();
      await row.getByText("英音 · 浏览器").click();
      assert.deepEqual(await page.evaluate(()=>spoken.map(p=>[p[0],p[1],p[3]])),[["tub","en-US",true],["tub","en-GB",true]]);
      await page.evaluate(()=>{speechSynthesis.getVoices=()=>[{lang:"en-GB",localService:false}];speechSynthesis.dispatchEvent(new Event("voiceschanged"))});
      await page.getByText(/未检测到本地英语语音/).waitFor();
      assert.equal(await row.getByRole("button").count(),2);
      await row.getByText("美音 · Leda").click();
      await page.waitForFunction(()=>played.length===1);
      await row.getByText("英音 · Leda").click();
      await page.waitForFunction(()=>played.length===2);
      assert.ok(await page.evaluate(()=>played.every(p=>p[2]>.3)));
      offline=false;
      await page.context().setOffline(false);
      await page.goto(url);
      await settings();
      assert.equal(await accents.last().getAttribute("aria-pressed"),"true");
      assert.equal(await us.inputValue(),"browser");
      assert.equal(await uk.inputValue(),"leda");
      await uk.selectOption("browser");
      await us.selectOption("leda");
      await page.reload();
      await settings();
      assert.equal(await us.inputValue(),"leda");
      assert.equal(await uk.inputValue(),"browser");
      await button("清理缓存").click();
      await button("确认清理").click();
      await page.getByText(/已清理本机离线词表/).waitFor();
      assert.equal(await page.evaluate(()=>caches.has("reader-offline-words-v1")),false);
      assert.equal(await page.evaluate(()=>caches.has("reader-leda-v1")),false);
      assert.deepEqual(errors,[]);
      console.log("PASS",width,"Leda and browser per accent, repeats, speed, examples, fallback, offline tub both, 454 packs and clear");
    } catch (e) {
      console.error(e.message.slice(0,220),errors,await page.evaluate(()=>({body:document.body.innerText.slice(0,160),ui:document.querySelector(".voice-settings")?.innerText})));
      throw e;
    } finally { await page.close(); }
  }
} finally { server.closeAllConnections(); server.close(); await browser.close(); }
