// Offline interaction test. Only fixture responses are available to the browser.
import {chromium} from "playwright-core";
import {build} from "esbuild";
import {readFileSync,readdirSync} from "node:fs";
import assert from "node:assert/strict";

const {outputFiles}=await build({
  stdin:{resolveDir:process.cwd(),loader:"jsx",contents:`
    import React from "react";
    import {createRoot} from "react-dom/client";
    import SponsorButton from "./src/features/vocabulary/SponsorButton.jsx";
    let paid=false;
    const drafts=[];
    const transport=async (_,options)=>{
      const data=JSON.parse(options.body);
      let result={};
      if(data.action==="support.info")result={
        goal:10000,total:2000,count:1,month:"测试",wall:[{id:1,alias:"读者",message:"谢谢"}],
        mine:drafts,tier:paid?"lifetime":"free",member:paid,lifetime:paid,
        today:"2026-12-26",orders:paid?[{id:"fixture",sku:"lifetime",channel:"爱发电",granted:new Date()}]:[]
      };
      if(data.action==="support.checkout")result={id:"fixture",code:"DEMO-CODE",validUntil:new Date(Date.now()+86400000),sku:data.sku,cents:1990};
      if(data.action==="support.submit"){
        if(data.suffix!=="012345"||data.cents!==690||data.sku!=="monthly"||data.visible)throw Error("提交内容不符");
        drafts.push({id:"claim",paid:data.paid,cents:data.cents,result:"pending"});
        result={saved:true};
      }
      return {ok:true,json:async()=>result};
    };
    const user={userId:location.search||"demo",transport};
    window.simulatePayment=()=>{paid=true;};
    createRoot(document.getElementById("app")).render(<SponsorButton access={{receive:()=>{}}} user={user}/>);
  `},
  define:{"process.env.NODE_ENV":'"production"'},
  plugins:[{name:"test-scenery",setup(b){
    b.onLoad({filter:/appearance\.js$/},args=>({contents:readFileSync(args.path,"utf8").replace(/const landscapes=.*/, "const landscapes={};")}));
  }}],
  loader:{".png":"dataurl",".css":"empty"},jsx:"automatic",bundle:true,write:false
});
const dir="dist-tencent/assets/";
const css=readdirSync(dir).filter(n=>n.endsWith(".css")).map(n=>readFileSync(dir+n,"utf8")).join("\n");
const browser=await chromium.launch({channel:"msedge",headless:true});
try{
  for(const width of [360,1280]){
    const page=await browser.newPage({viewport:{width,height:780}});
    page.setDefaultTimeout(3500);
    const errors=[];
    page.on("pageerror",e=>errors.push(String(e)));
    await page.route("**/*",r=>r.request().resourceType()==="document"?r.fulfill({contentType:"text/html",body:'<!doctype html><style>'+css+'</style><div class="reader-theme" id="app"></div>'}):r.abort());
    const button=name=>page.getByRole("button",{name,exact:typeof name==="string"}).first();
    const click=name=>button(name).click();
    const open=async owner=>{
      await page.goto("https://fixture.test/?"+owner);
      await page.addScriptTag({content:outputFiles[0].text});
      await click("支持本站");
      await page.getByText("免费学习",{exact:true}).waitFor();
    };
    const inView=async locator=>{
      await locator.waitFor();
      const rect=await locator.boundingBox();
      assert.ok(rect.y>=0&&rect.y+rect.height<=780,JSON.stringify(rect));
    };
    await open("first");
    await inView(button("继续学习"));
    await click(/永久支持者/);await click("选择永久支持者");
    await inView(page.locator("code"));
    assert.ok(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes("DEMO-CODE"));
    await page.evaluate(()=>{
      Object.defineProperty(navigator,"clipboard",{value:{writeText:async()=>{throw Error("denied");}}});
      window.open=()=>{window.redirected=true;};
    });
    await click("复制绑定码并前往爱发电");
    await page.getByText(/请手动选中并复制/).waitFor();
    assert.equal(await page.evaluate(()=>Boolean(window.redirected)),false);
    await click("微信");await click("已付款，登记一下");
    await page.locator("input[name=suffix]").fill("012345");
    await page.locator("select[name=sku]").selectOption("monthly");
    assert.equal(await page.locator("input[name=suffix]").inputValue(),"012345");
    await open("other");
    assert.equal(await button("有未提交的登记草稿 ›").count(),0);
    await open("first");
    await click(/我的订单/);await click("继续填写登记");
    assert.equal(await page.locator("input[name=suffix]").inputValue(),"012345");
    await click("提交登记");
    await inView(page.getByText("感谢支持，登记已收到"));
    await click("查看登记记录");
    await page.getByText(/待核实/).waitFor();
    await click("继续查看订单");
    await page.evaluate(()=>window.simulatePayment());
    await click("爱发电");await click("我已付款，核对订单");
    await inView(page.getByText("感谢支持，权益已开通"));
    await click("查看我的订单");
    assert.equal(await button("继续查看订单").count(),0);
    assert.deepEqual(errors,[]);
    console.log("PASS",width,"support checkout, draft isolation, resume, claim and settlement");
    await page.close();
  }
}finally{await browser.close();}
