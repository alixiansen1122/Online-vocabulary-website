// Isolated guest sessions only. Run after either account build.
import {chromium} from "playwright-core";
import {createServer} from "node:http";
import {readFile, mkdir} from "node:fs/promises";
import {extname,resolve,sep} from "node:path";
import assert from "node:assert/strict";
import {once} from "node:events";
const tencent = process.argv[2] === "tencent";
const root = resolve(tencent ? "dist-tencent" : "dist-cloudflare");
const types = {".js":"text/javascript",".html":"text/html",".css":"text/css",".webp":"image/webp",".json":"application/json",".svg":"image/svg+xml"};
await mkdir(".cache",{recursive:true});
const server = createServer(async(req,res)=>{
  const {pathname} = new URL(req.url,"http://localhost");
  if (pathname==="/api/me") return res.writeHead(200,{"content-type":"application/json"}).end('{"user":null}');
  if (pathname.startsWith("/api/")) return res.writeHead(200,{"content-type":"application/json"}).end('{"examples":[]}');
  const f = resolve(root, pathname==="/"?"index.html":"."+pathname);
  if (!f.startsWith(root+sep)) return res.writeHead(404).end();
  try {
    const content = await readFile(f);
    res.writeHead(200,{"Content-Type":types[extname(f)] || "application/octet-stream","Cache-Control":"no-store"});
    res.end(content);
  } catch {res.writeHead(404).end();}
});
server.listen(0,"127.0.0.1");
await once(server,"listening");
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({channel:process.env.TEST_BROWSER || "chrome",headless:true,args:["--mute-audio"]});
try {
  for(const width of [390,900,1365]) {
    const mobile=width===390;
    const page=await browser.newPage({viewport:{width,height:width===900?590:850},hasTouch:width<1000,isMobile:mobile});
    await page.route("**/*",route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
    page.setDefaultTimeout(8500);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(()=>{
      if (innerWidth===1365) Object.defineProperty(window,"DecompressionStream",{value:undefined});
      window.heard=[];
      addEventListener("reader-speech-start",e=>window.heard.push(e.detail));
      window.speechSynthesis.getVoices=()=>["en-US","en-GB"].map(lang=>({lang,localService:true}));
      window.SpeechSynthesisUtterance=class{constructor(text){this.text=text;}};
      window.speechSynthesis.speak=u=>{u.onstart();setTimeout(()=>u.onend(),50);};
    });
    const button=name=>page.getByRole("button",{name,exact:true}).first();
    await page.addLocatorHandler(button("关闭提示"),el=>el.click(),{noWaitAfter:true});
    const shot=label=>page.screenshot({path:".cache/new-"+width+"-"+label+".png"});
    try {
      await page.goto(origin);
      await button("仅在本机学习").waitFor();
      const initial=await page.evaluate(()=>performance.getEntriesByType("resource").filter(r=>r.name.startsWith(location.origin)));
      assert.ok(!initial.some(r=>/\/(?:vocabulary-|index\.esm-|App-)/.test(r.name)));
      console.log(width,"login resource bytes",initial.reduce((n,r)=>n+r.transferSize,0));
      await button("仅在本机学习").click();
      await page.locator(".reader-word-row").first().waitFor();
      if(mobile)await button("单词详情").click();
      const client=page.locator(mobile?".reader-detail-sheet":"aside");
      await client.locator(".voice-badge").click();
      await client.getByText("英美对比",{exact:true}).click();
      await page.waitForFunction(()=>heard.length===2);
      assert.deepEqual(await page.evaluate(()=>heard.map(h=>[h.accent,h.source])),[["us","browser"],["uk","leda"]]);
      await client.getByLabel("本词英音来源").selectOption("browser");
      await button("试听英音").click();
      await page.waitForFunction(()=>heard.at(-1)?.accent==="uk" && heard.at(-1)?.source==="browser");
      await client.locator(".reader-detail-scroll").evaluate(el=>el.scrollTop=0);
      await shot("voice");
      assert.ok(await client.locator(".voice-panel").evaluate(el=>el.clientWidth>=265 && el.scrollWidth<=el.clientWidth+1));
      if(mobile)await button("关闭详情面板").click();
      await button("设置").click();
      await page.getByRole("searchbox",{name:"搜索设置"}).waitFor();
      await shot("settings");
      await page.getByRole("searchbox",{name:"搜索设置"}).fill("Leda");
      await page.getByLabel("离线内容").waitFor();
      await page.waitForFunction(()=>navigator.serviceWorker.controller);
      // Simulate a saved chapter from the preceding voice release.
      await page.evaluate(async () => {
        const cache=await caches.open("reader-leda-v1");
        const other="/leda/us/00000000000000000001.bin";
        const current="/leda/uk/00000000000000000002.bin";
        for (const url of [other,current]) await cache.put(url,new Response("old"));
        await cache.put("/leda/directory.json",Response.json({atmosphere:[null,[current,0,3]],incidentally:[[other,0,3],null]}));
      });
      await page.getByLabel("离线内容").selectOption("both");
      await button("下载词表和录音").click();
      await page.getByText(/词表和录音已保存/).waitFor();
      const state=()=>page.locator(".voice-download progress").evaluate(el=>[el.value,el.max]);
      assert.deepEqual(await state(),[32,32]);
      assert.deepEqual(await page.evaluate(async()=>{
        const cache=await caches.open("reader-leda-v1");
        const directory=await (await cache.match("/leda/directory.json")).json();
        return [directory.incidentally[0][0],!!await cache.match("/leda/uk/00000000000000000002.bin")];
      }),["/leda/us/00000000000000000001.bin",false]);
      await page.locator(".voice-settings summary").click();
      await page.getByLabel("离线内容").waitFor({state:"hidden"});
      await page.locator(".voice-settings summary").click();
      await page.getByLabel("离线内容").selectOption("uk");
      await button("已保存").waitFor();
      assert.deepEqual(await state(),[16,16]);
      await button("移除所选录音").click();
      await button("确认清理").click();
      await page.getByText(/已移除所选/).waitFor();
      assert.deepEqual(await state(),[0,16]);
      await page.getByLabel("离线内容").selectOption("us");
      await button("已保存").waitFor();
      assert.deepEqual(await state(),[16,16]);
      await button("操作").click();
      await page.getByLabel("单词详情底栏").waitFor();
      await page.getByRole("switch",{name:"单手模式"}).click();
      await page.getByRole("switch",{name:"左右滑动切词"}).click();
      await page.getByLabel("单词详情底栏").selectOption("meaning");
      await button("返回词汇").click();
      if(mobile){
        await button("单词详情").click();
        await client.locator(".thumb-action").click();
        await client.locator(".field-meaning").waitFor();
        assert.ok(await client.locator(".reader-sheet-actions[data-one-hand]").isVisible());
        await client.locator(".field-entry").evaluate(el=>{
          const touch=x=>new Touch({target:el,identifier:1,clientX:x,clientY:100});
          el.dispatchEvent(new TouchEvent("touchstart",{touches:[touch(300)],bubbles:true}));
          el.dispatchEvent(new TouchEvent("touchend",{changedTouches:[touch(50)],bubbles:true}));
        });
        assert.equal(await client.locator("h2 button").getAttribute("aria-label"),"atmosphere");
      }
      if (mobile) {
        await page.setViewportSize({width:900,height:590});
        await page.waitForFunction(()=>document.body.style.overflow !== "hidden");
        await page.locator("aside .voice-badge").waitFor();
      }
      assert.deepEqual(errors,[]);
      console.log("PASS",width,"comparison, source, controls, persisted packs and selective removal");
    } catch(error) { await shot("failure");console.error(errors);throw error; }
    finally {await page.close();}
  }
} finally {await browser.close();server.closeAllConnections();server.close();}
