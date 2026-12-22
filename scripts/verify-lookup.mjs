import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {resolve,sep} from "node:path";

const browser=await chromium.launch({channel:"chrome",headless:true,args:["--mute-audio"]});
const root=resolve("dist-spa");
try {
  for(const width of [1365,390,320]) {
    const mobile=width<1024;
    const page=await browser.newPage({viewport:{width,height:860},serviceWorkers:"block",hasTouch:mobile,isMobile:mobile});
    const errors=[],queries=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.message);});
    page.setDefaultTimeout(6500);
    await page.route("**/*",route=>{
      const url=new URL(route.request().url());
      if(url.origin!=="http://127.0.0.1:58405")return route.abort();
      if(url.pathname==="/api/examples"){
        if(url.searchParams.get("mode")==="lookup"){
          const term=url.searchParams.get("word");
          queries.push(term);
          if(term==="xyzunknown")return route.abort();
          return route.fulfill({json:{entry:{source:"有道词典",meaning:term==="red card"?"红牌":"为了"}}});
        }
        return route.fulfill({json:{examples:[{en:"He was shown a red card for a rough tackle. Xyzunknown",zh:"他因为粗暴抢断被红牌罚下。"}]}});
      }
      const path=resolve(root,url.pathname==="/"?"index.html":"."+url.pathname);
      if(!path.startsWith(root+sep))return route.abort();
      return route.fulfill({path});
    });
    const btn=(name,scope=page)=>scope.getByRole("button",{name,exact:true}).first();
    const click=(name,scope)=>btn(name,scope).click();
    await page.addLocatorHandler(btn("关闭提示"),el=>el.click(),{noWaitAfter:true});
    await page.goto("http://127.0.0.1:58405/");
    await click("设置");
    for(const name of ["例句摘录","重点词"]){
      await click("新建生词本");
      await page.getByLabel("生词本名称").fill(name);
      await click("创建");
    }
    const example=page.getByLabel("例句生词默认加入"), list=page.getByLabel("单词列表收藏默认加入");
    const [a]=await example.selectOption({label:"例句摘录"});
    const [b]=await list.selectOption({label:"重点词"});
    assert.notEqual(a,b);
    assert.ok(await page.locator(".field-dashboard").evaluate(el=>el.scrollWidth<=el.clientWidth));
    await click("返回词汇");
    await click("收藏到重点词",page.locator(".reader-word-list"));
    if(mobile)await click("单词详情");
    const pane=page.locator(mobile?".reader-detail-sheet":"aside");
    await click("查看释义",pane);
    const sentence=pane.locator(".study-sentence").filter({hasText:"rough tackle"});
    await sentence.getByText("for",{exact:true}).click();
    const box=pane.getByRole("region",{name:"选词释义"});
    await box.getByText("为了",{exact:true}).waitFor();
    assert.ok(queries.includes("for"));
    assert.equal(await box.getByRole("combobox").inputValue(),a);
    await click("加入词书",box);
    await btn("已加入",box).waitFor();
    const layout=await box.evaluate(el=>{
      const p=el.parentElement;
      const button=el.querySelector(".lookup-save button");
      return [el.clientWidth,p.clientWidth,el.scrollWidth,button.offsetHeight,el.getBoundingClientRect().bottom<=p.querySelector("p:not([lang])").getBoundingClientRect().top+1];
    });
    assert.ok(layout[0]>layout[1]*.68 && layout[2]<=layout[0]+1 && layout[3]<60 && layout[4],JSON.stringify(layout));
    assert.equal(await box.getByText("为了",{exact:true}).count(),1);
    await page.waitForTimeout(300);
    await box.screenshot({path:".cache/word-lookup-"+width+".png"});
    await click("关闭查词",box);
    await sentence.evaluate(el=>{
      const words=el.querySelectorAll("span"),range=document.createRange();
      range.setStartBefore(words[4]);range.setEndAfter(words[5]);
      const s=window.getSelection();s.removeAllRanges();s.addRange(range);
      el.dispatchEvent(new MouseEvent("mouseup",{bubbles:true}));
    });
    await box.getByText("红牌",{exact:true}).waitFor();
    assert.ok(queries.includes("red card"));
    await click("加入词书",box);
    await click("关闭查词",box);
    await sentence.getByText("Xyzunknown",{exact:true}).click();
    await box.getByLabel("手填释义").fill("手填测试");
    await click("加入词书",box);
    await btn("已加入",box).waitFor();
    if(mobile)await click("关闭详情面板");
    await click("设置");
    await btn("例句摘录 · 3").waitFor();
    await page.reload();
    await click("设置");
    assert.equal(await example.inputValue(),a);
    assert.equal(await list.inputValue(),b);
    await btn("重点词 · 1").waitFor();
    await click("例句摘录 · 3");
    await page.locator(".reader-word-row").getByText("red card",{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    console.log("PASS",width,"lookup, phrase selection, network failure, separate books and persistence");
    await page.close();
  }
} finally {await browser.close();}
