import {chromium} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
const app=path.resolve('dist-tencent')
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--mute-audio','--disable-background-networking']})
try{
for(const [width,height] of [[390,844],[1280,850],[320,700]]){
const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'})
p.setDefaultTimeout(9000)
await p.route("**/*",async r=>{
const u=new URL(r.request().url())
if(u.origin!=='https://vocab.test')return r.abort()
const name=path.resolve(app,'.'+(u.pathname==='/'?'/index.html':u.pathname))
if(!name.startsWith(path.resolve(app)+path.sep)||!fs.existsSync(name))return r.fulfill({status:404,body:''})
return r.fulfill({path:name})
})
const wait=n=>p.waitForTimeout(n)
const b=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first(),tap=async n=>{
 if(["学习日历","成长花园","学习搭子","智能词本","定制导航"].includes(n)&&!await b(n).isVisible())await b("全部工具").click();
 return b(n).click();
}

await p.goto('https://vocab.test/');await wait(650);await tap('仅在本机学习');await wait(710);

const errors=[];p.on("pageerror",e=>errors.push(e.message))

const check=async label=>{await wait(200);const result=await p.evaluate(()=>[document.documentElement.scrollWidth,document.querySelector(".study-studio")?.scrollWidth]);if(result[0]>width+2)throw Error(label+width+" overflow "+result)}
await tap("学习中心")
await b("混合复习").waitFor();await check("home")
if(width<740){await tap("全部工具");await tap("收起工具")}
await tap("混合复习")
await p.getByText(/^自定义练习 ·/).click()
await p.getByLabel("专项题型").selectOption("meaning")
await tap("开始专项练习")
await tap("暂时不会");await tap("记录并继续 →")
await tap("暂停并返回")
await tap("学习日历");await check("calendar")
await tap("混合复习")
await tap(/^继续第 2/)
await tap("暂停并返回")
await tap("成长花园");await check("garden")
await tap("学习搭子");await check("partners")
await tap("智能词本");await p.getByPlaceholder("搜索单词或释义").fill("atmosphere")
await tap(/^选中前/)
await p.getByPlaceholder("标签名").fill("自然")
await tap("添加标签")
await p.getByLabel("筛选标签").selectOption({label:"自然"})
await check("shelf")
await tap("图书馆")
await p.getByLabel("文章正文").fill("The oxygen in the atmosphere is important. ".repeat(46))
await tap("保存并阅读")
await tap("下一页")
await p.getByLabel("本页笔记").fill("留存检查")
await tap("返回图书馆")
await tap(/第 2 页/)
if(await p.getByLabel("本页笔记").inputValue()!=="留存检查")throw Error("notes")
await tap("沉浸阅读");await check("library");await tap("退出沉浸")
await tap("分析长难句")
await p.getByRole("dialog",{name:"AI 自习室"}).waitFor()
if(!(await p.getByLabel("提问或输入学习指令").inputValue()).includes("主干"))throw Error("prompt")
await tap("记忆与同步")
await p.getByLabel("学习记忆").fill("先给英文，再解释")
await p.getByLabel("问答时带上记忆").check()
await tap("返回对话")
await tap("关闭自习室")
await tap("听说训练");await check("listen")
await tap("开始录音");await b("停止录音").waitFor();await wait(450);await tap("停止录音");await tap("删除录音")
await tap("定制导航");await p.getByLabel(/极简模式/).check();await tap("完成")
await tap("定制导航");await p.getByLabel(/极简模式/).uncheck();await tap("完成")
await tap("今日");await tap(/^新学单词/)
await tap("暂停并保存");await tap(/^继续上次记忆卡/);await tap("查看答案")
if(errors.length)throw Error(errors.join(", "));console.log("PASS garden",width)
await p.close()
}
}finally{await browser.close()}
