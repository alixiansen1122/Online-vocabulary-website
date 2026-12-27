// Build first with the test env and publishable key documented in README.
// Intercept every request. Real SDK, fake OTP service, real PostgreSQL engine.
import { localSteps } from "../src/agent/run.ts";
import { localActivity } from "../src/agent/activities.js";
import {relay} from "../cloudfunctions/reader-agent/relay.js";
import {checkChat} from "../cloudfunctions/reader-agent/chat.js";
import { chromium } from "playwright-core";
import { readFileSync, existsSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";
import { fixtureDB } from "./cloudbase-fixture.mjs";
const { db, client, asUser } = await fixtureDB();
await db.exec(readFileSync("cloudbase/reader-art.sql","utf8"));
await db.exec(readFileSync("cloudbase/studio.sql","utf8"));
await db.exec("create table auth.users(sub text,type text,email text,username text);insert into auth.users values ('alice','external','alice@example.test','alice')");
await db.exec(readFileSync("cloudbase/learning.sql","utf8"));
await db.exec(readFileSync("cloudbase/support.sql","utf8"));
await db.exec(readFileSync("cloudbase/membership.sql","utf8"));
await db.exec(readFileSync("cloudbase/wallpaper.sql","utf8"));
await db.exec("insert into public.studio_operators values ('alice')");
const verifySocial = process.env.VERIFY_SOCIAL === "1";
const verifySms = process.env.VERIFY_SMS === "1";
const phones = new Map();
const socialOnly = process.env.VERIFY_SOCIAL === "only";
const verifyCoach = process.env.VERIFY_COACH === "1";
if (verifyCoach) await db.exec(readFileSync("cloudbase/coach-profile.sql","utf8"));
const agentCalls = [];
const chats=[],chunks=new Map();
const browser = await chromium.launch({ ...(existsSync("/usr/bin/chromium") ? {executablePath:"/usr/bin/chromium"} : {channel:"chrome"}), headless: true, args: ["--mute-audio"] });
const root = resolve(process.env.VERIFY_DIST || "dist-tencent");
const errors = [];
let orderChecks=0;
const registered = new Set();
const button = (page, name) => page.getByRole("button", { name, exact: true }).first();
const click = async (page,name)=>{
  if(["支持者中心","运营管理","主题","阅读","打卡","报告","公告与词书","反馈","备份","记忆卡","测验"].includes(name)&&!await button(page,name).isVisible()&&await button(page,"全部工具").isVisible()){
    if(await button(page,"全部工具").getAttribute("aria-expanded")!=="true")await button(page,"全部工具").click();
  }
  return button(page,name).click();
};
const ready = page => page.getByText("所有学习数据已保存到云端").waitFor();
async function device(width, storageState, restoredEmail, social) {
  const p = await browser.newPage({ storageState, viewport: { width, height: 890 }, serviceWorkers: "block" });
  p.setDefaultTimeout(8500);
  if(!verifyCoach || width!==1365)await p.addLocatorHandler(button(p,"关闭详情面板"),el=>el.dispatchEvent("click"));
  p.on("pageerror", error => errors.push(error.message));
  let email = restoredEmail, uid = email?.split('@')[0];
  let phoneChallenge, verifiedPhone;
  await p.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === "http://127.0.0.1:53812") {
      if (url.pathname === "/api/examples") return route.fulfill({ json: { examples: [] } });
      const file = resolve(root, url.pathname === "/" ? "index.html" : "." + url.pathname);
      if (file.startsWith(root + sep) && existsSync(file)) return route.fulfill({ path: file });
      return route.abort();
    }
    if (social && ["graph.qq.com","open.weixin.qq.com"].includes(url.hostname)) {
      const callback = new URL("http://127.0.0.1:53812/");
      callback.searchParams.set("state", social.tamper ? "readerWrong" : url.searchParams.get("state"));
      callback.searchParams.set(social.cancel ? "error" : "code", social.cancel ? "access_denied" : "test-code");
      return route.fulfill({contentType:"text/html",body:"<script>location.replace("+JSON.stringify(callback.href)+")</script>"});
    }
    if (url.hostname !== "local-test-123456.api.tcloudbasegateway.com") {
      errors.push("Unexpected host " + url.hostname);
      return route.abort();
    }
    const input = request.postData() ? request.postDataJSON() : {};
    const respond = (json, status = 200) => route.fulfill({ json, status, headers: { "access-control-allow-origin": "*" } });
    if (social && url.pathname === "/auth/v1/provider/uri") {
      social.provider = url.searchParams.get("provider_id");
      assert.equal(url.searchParams.get("redirect_uri"),"http://127.0.0.1:53812/");
      assert.match(url.searchParams.get("state"),/^reader[a-f0-9]{32}$/);
      const host = {qq:"graph.qq.com",wx_open:"open.weixin.qq.com"}[social.provider];
      return respond({uri:encodeURIComponent("https://"+host+"/authorize?state="+url.searchParams.get("state"))});
    }
    if (social && url.pathname === "/auth/v1/provider/token") {
      social.exchanges++;
      assert.deepEqual(input,{provider_id:social.provider, provider_code:"test-code",provider_redirect_uri:"http://127.0.0.1:53812/"});
      return respond({provider_token:"test-provider-token"});
    }
    if (social && url.pathname === "/auth/v1/signin/with/provider") {
      assert.equal(input.provider_token,"test-provider-token");
      uid = social.linked.get(social.provider);
      if (!uid) return respond({error:"not_found"},404);
      email = uid === "socialreader" ? undefined : uid+"@example.test";
      return respond({access_token:"fixture-"+uid, token_type:"Bearer",refresh_token:"fixture",expires_in:3600});
    }
    if (social && url.pathname === "/auth/v1/user/provider") {
      return respond({data:Array.from(social.linked,([id,owner])=>({id,bind:owner===uid}))});
    }
    if (social && url.pathname === "/auth/v1/user/provider/bind") {
      assert.equal(input.provider_token,"test-provider-token");
      assert.equal(uid,"linkedreader");
      social.linked.set(social.provider,uid);
      return respond({});
    }
    if (verifyCoach && url.pathname.endsWith("/rpc/reader_chat_receive")) {
      if(input.p_stop)chunks.delete(input.p_id);
      return respond({chunk:chunks.get(input.p_id)||null});
    }
    if (verifyCoach && url.pathname.endsWith("/rpc/reader_coach_profile")) {
      const result=await asUser(uid,"select public.reader_coach_profile($1,$2,$3::jsonb) as data",
        [input.p_uid,input.p_action,JSON.stringify(input.p_input)]);
      return respond(result.rows[0].data);
    }
    if (verifyCoach && (JSON.stringify(input).includes("reader-agent") || url.pathname.includes("reader-agent"))) {
      const payload = typeof input.request_data==="string" ? JSON.parse(input.request_data) : input.request_data ?? input;
      if (!payload) { errors.push("Unexpected invocation fields "+Object.keys(input).join(",")); return route.abort(); }
      const reply=result=>respond(input.mode?result:{data:{response_data:JSON.stringify(result)}});
      if(payload.mode==="status")return reply({allowed:true,caps:[5,1,1],used:[0,0,0]});
      if(payload.mode==="metrics")return reply({day:"2026-01-01",calls:1,users:1,ok:1,failed:0,cached:0,tokens:10,ms:1000});
      agentCalls.push(payload.mode);
      if(payload.mode==="chat"){
        checkChat(payload);chats.push(payload);
        if(payload.question==="请慢点"){
          const pipe=relay(payload.stream,async(_,e)=>{chunks.set(e.id,e.body);return {ok:true};},uid,"fixture");
          await pipe.push("正在逐段输出");
          await new Promise(resolve=>setTimeout(resolve,2500));
          return reply({content:{text:"迟到回复"}});
        }
        return reply({content:{text:"**例子**\n\n| Word | 用法 |\n|---|---|\n| atmosphere | 氛围 |\n\n<img src=x>"}});
      }
      if(payload.mode==="tutor")return reply({content:{title:"测试搭配",body:"学习要点",example:"I read.",translation:"我读书。"}});
      if(payload.mode==="brief")return reply({content:{advice:"先复习五张卡"}});
      if(payload.mode==="article")return reply({content:{passage:payload.terms.join(" and ")+".",translation:"阅读译文",
        questions:[{question:"Which?",choices:["One","Two","Three"],answer:0,explanation:"阅读解析"}]}});
      if(payload.mode==="essay")return reply({content:{feedback:"练习反馈",revision:"She learns.",corrections:[]}});
      const response = payload.mode==="sentences" ? {content:{examples:payload.terms.map(term=>({en:"I learned about "+term+".",zh:"我学了这个词。"}))}}
        : payload.request==="本书练习2分钟" ? {error:"BUSY"} : payload.mode==="plan" ? {call:localSteps(payload.filters)[payload.results.length]}
        : {content:localActivity(payload)};
      return respond(input.mode ? response : {data:{response_data:JSON.stringify(response)}});
    }
    if(JSON.stringify(input).includes("reader-afdian")||url.pathname.includes("reader-afdian")){orderChecks++;return respond({data:{response_data:'{"synced":true}'}});}
    if (url.pathname === "/auth/v1/verification") {
      phoneChallenge = input.phone_number;
      verifiedPhone = null;
      if (phoneChallenge) {
        assert.ok(verifySms);
        assert.match(phoneChallenge,/^\+86 1\d{10}$/);
        assert.ok(!input.email);
      } else email = input.email;
      return respond({ verification_id: "fixture", expires_in: 300 });
    }
    if (url.pathname === "/auth/v1/verification/verify") {
      if (input.verification_code !== "123456") return respond({ error: "invalid_code" }, 400);
      verifiedPhone = phoneChallenge;
      return respond({ verification_token: "test", is_user: verifiedPhone ? phones.has(verifiedPhone) : registered.has(email) });
    }
    if (verifySms && url.pathname === "/auth/v1/user/basic/edit") {
      assert.equal(uid,"phonebound");
      assert.equal(input.phone,verifiedPhone);
      assert.ok(verifiedPhone && !phones.has(verifiedPhone));
      phones.set(verifiedPhone, uid);
      verifiedPhone = null;
      return respond({});
    }
    if (url.pathname === "/auth/v1/reset") {
      assert.equal(input.new_password,"TestReader007!");
      return respond({});
    }
    if (url.pathname === "/auth/v1/signin" || url.pathname === "/auth/v1/signup") {
      if (input.password) {
        assert.equal(input.password,"TestReader007!");
        email = input.username || input.email;
      }
      if (verifiedPhone && !input.password) {
        uid = phones.get(verifiedPhone) || "phoneonly";
        phones.set(verifiedPhone, uid);
        email = uid === "phoneonly" ? undefined : uid + "@example.test";
        verifiedPhone = null;
      } else {
        registered.add(email);
        uid = email.split("@")[0];
      }
      return respond({ access_token: "fixture-" + uid, token_type: "Bearer", refresh_token: "fixture", expires_in: 3600 });
    }
    if (url.pathname === "/auth/v1/user/me") return respond({ uid, sub: uid, email, id: uid, user_id: uid,
      phone_number:[...phones].find(([,owner])=>owner===uid)?.[0] });
    if (url.pathname === "/auth/v1/revoke") { uid = null; return respond({}); }
    if (url.pathname.endsWith("/rpc/reader_learning")) {
      const result=await asUser(uid,"select public.reader_learning($1,$2::jsonb) as data",[input.p_uid,JSON.stringify(input.p)]);
      return respond(result.rows[0].data);
    }
    for(const name of ["reader_studio","reader_art_api","reader_billing","reader_wallpaper"]) if(url.pathname.endsWith("/rpc/"+name)) {
      const result=await asUser(uid,"select public."+name+"($1,$2::jsonb) as data",[input.p_uid,JSON.stringify(input.p_input)]);
      return respond(result.rows[0].data);
    }
    if (url.pathname.endsWith("/rpc/reader_sync")) {
      try {
        const result = await client(uid).rpc("reader_sync", input);
        return respond(result.data);
      } catch (error) {
        errors.push(error.message);
        return respond({ message: error.message }, 400);
      }
    }
    errors.push("Unexpected path " + url.pathname);
    return route.abort();
  });
  await p.addLocatorHandler(button(p, "关闭提示"), locator => locator.click(), { noWaitAfter: true });
  await p.goto("http://127.0.0.1:53812/");
  return p;
}
async function acknowledgeVoice(p) {
  const notice=p.getByRole("dialog",{name:"单词发音升级啦"});
  await notice.waitFor();
  await p.keyboard.press("Escape");
  await p.mouse.click(2,2);
  assert.ok(await notice.isVisible());
  assert.equal(await notice.locator("img").count(),0);
  await click(p,"开始学习");
  await notice.waitFor({state:"hidden"});
}
async function login(p, name, wrong = false) {
  await click(p, verifySms ? "邮箱验证码" : "验证码登录");
  await p.getByLabel("电子邮箱").fill(name + "@example.test");
  await click(p, "获取验证码");
  const input = p.getByLabel("邮箱验证码");
  if (wrong) {
    await input.fill("222222");
    await click(p, "验证并登录");
    await p.getByRole("alert").waitFor();
    assert.equal(await p.locator(".reader-word-list").count(), 0);
  }
  await input.fill("123456");
  await click(p, "验证并登录");
  if (wrong || name === "bob") await acknowledgeVoice(p);
  await click(p, "设置");
  await ready(p);
}
async function snapshot(p) {
  const dl = p.waitForEvent("download");
  await click(p, "导出备份");
  return JSON.parse(readFileSync(await (await dl).path(), "utf8"));
}
async function checkSocial() {
  await db.exec("insert into auth.users values ('socialreader','external',null,'socialreader'),('linkedreader','external','linkedreader@example.test','linkedreader')");
  const social = {linked:new Map([["qq","socialreader"]]),exchanges:0,tamper:true};
  const p = await device(375,undefined,undefined,social);
  p.setDefaultTimeout(16000);
  await button(p,"QQ登录").waitFor();
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click(p,"QQ登录");
  await p.getByText(/与当前标签页不匹配/).waitFor();
  social.tamper=false;
  social.cancel=true;
  await click(p,"微信登录");
  await p.getByText(/微信授权已取消/).waitFor();
  assert.equal(social.exchanges,0);
  social.cancel=false;
  await p.getByLabel("保持登录").uncheck();
  await click(p,"QQ登录");
  await acknowledgeVoice(p);
  assert.equal(p.url(),"http://127.0.0.1:53812/");
  await click(p,"设置");
  await ready(p);
  await p.getByText(/学习账号 · reader/).waitFor();
  assert.equal(await button(p,"设置密码").count(),0);
  assert.ok(!JSON.stringify(await p.context().storageState()).includes("fixture-socialreader"));
  await p.reload();
  await click(p,"设置");
  await ready(p);
  await p.getByRole("link",{name:"退出"}).click();
  await click(p,"微信登录");
  await p.getByRole("alert").waitFor();
  await login(p,"linkedreader",true);
  await click(p,"登录方式");
  await click(p,"绑定微信");
  await p.getByText(/微信已绑定，之后/).waitFor();
  await button(p,"微信已绑定").waitFor();
  await click(p,"关闭登录方式");
  await click(p,"设置");
  await ready(p);
  await p.getByRole("link",{name:"退出"}).click();
  await click(p,"微信登录");
  await click(p,"设置");
  await ready(p);
  await p.getByText("linkedreader@example.test",{exact:true}).first().waitFor();
  assert.equal(social.exchanges,4);
  assert.deepEqual(errors,[]);
  console.log("PASS QQ and WeChat redirects, cancellation, state check, no-email login, tab session and linking to the same email UID");
}

async function checkSms() {
  await db.exec("insert into auth.users values ('phoneonly','external',null,'phoneonly'),('phonebound','external','phonebound@example.test','phonebound')");
  const p = await device(375,undefined,undefined,{linked:new Map()});
  p.setDefaultTimeout(16000);
  await login(p,"phonebound",true);
  await click(p,"登录方式");
  await p.locator("input[type=tel]").fill("13800000001");
  await click(p,"获取短信验证码");
  await p.locator("input[autocomplete=one-time-code]").fill("123456");
  await click(p,"确认绑定手机号");
  await p.getByText(/手机号已绑定 · 尾号 0001/).waitFor();
  await click(p,"关闭登录方式");
  assert.equal(phones.get("+86 13800000001"),"phonebound");
  await p.getByRole("link",{name:"退出"}).click();
  for (const fresh of [false,true]) {
    const q=await device(360,undefined,undefined,{linked:new Map()});
    await click(q,"短信验证码");
    assert.equal(await q.locator("input[type=email],input[type=password]").count(),0);
    await q.locator("input[type=tel]").fill("1234");
    await click(q,"获取验证码");
    await q.getByText(/请填写正确/).waitFor();
    await q.locator("input[type=tel]").fill(fresh ? "13900000002" : "+86 138-0000-0001");
    await click(q,"获取验证码");
    const code = q.locator("input[autocomplete=one-time-code]");
    await code.fill("111111");
    await click(q,"验证并登录");
    await q.getByRole("alert").waitFor();
    assert.equal(await q.locator(".reader-word-list").count(),0);
    assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await code.fill("123456");
    await click(q,"验证并登录");
    if (fresh) await acknowledgeVoice(q);
    await click(q,"设置");
    await ready(q);
    if (fresh) {
      assert.equal(await button(q,"设置密码").count(),0);
      await q.getByText(/学习账号 · neonly/).waitFor();
    } else await q.getByText("phonebound@example.test",{exact:true}).first().waitFor();
    await click(q,"登录方式");
    await q.getByText(fresh ? /尾号 0002/ : /尾号 0001/).waitFor();
    assert.equal(await q.locator("input[type=tel]").count(),0);
    await q.context().close();
  }
  assert.deepEqual(errors,[]);
  console.log("PASS phone validation, OTP rejection, sign-up, same UID after binding and SMS login on a second device");
}

try {
  if (verifySms) await checkSms();
  if (verifySocial || socialOnly) await checkSocial();
  if (!socialOnly) await checkReader();
} catch (error) {
  console.error(errors, await Promise.all(browser.contexts().map(async c => (await c.pages()[0].locator("body").innerText()).slice(0,210))));
  throw error;
} finally {
  await browser.close();
  await db.close();
}
async function checkReader() {
  const p = await device(1365);
  await p.getByLabel("电子邮箱").waitFor();
  await click(p, "仅在本机学习");
  await p.locator(".reader-word-row").getByText("hydrosphere", { exact: true }).click();
  await p.locator("aside").getByRole("button", { name: "收藏到生词本" }).click();
  await click(p, "设置");
  const guest = await snapshot(p);
  assert.equal(guest.data.favorites.length, 1);
  await click(p, verifySocial || verifySms ? "账号登录" : "邮箱登录");
  await login(p, "alice", true);
  if (verifyCoach) {
    await click(p,"学习中心");
    await click(p,"AI 教练");
    const coach=p.locator("section.coach").filter({has:p.getByLabel("告诉教练你的计划")});
    await coach.getByLabel("告诉教练你的计划").fill("本书练习1分钟");
    await coach.getByLabel(/使用云端 AI/).check();
    await click(p,"生成计划");
    await coach.getByText(/模型调度/).waitFor();
    await coach.getByText(/情景对话与阅读/).click();
    await coach.getByLabel(/同意发送以上/).check();
    await click(p,"开始情景对话");
    await coach.getByLabel("英文回答").waitFor();
    await click(p,"返回选题");
    await click(p,"阅读与答题");
    await coach.locator(".coach-text").waitFor();
    assert.deepEqual(agentCalls,["plan","plan","dialogue","reading"]);
    await coach.getByText(/学习偏好 ·/).click();
    await coach.getByLabel("每日分钟").fill("18");
    await click(p,"上传并覆盖云端偏好");
    await coach.getByText("已上传当前偏好").waitFor();
    await coach.getByLabel("每日分钟").fill("14");
    await click(p,"读取云端偏好");
    await coach.getByText(/已载入草稿/).waitFor();
    assert.equal(await coach.getByLabel("每日分钟").inputValue(),"18");
    await click(p,"删除云端偏好");
    await coach.getByText("已删除云端偏好").waitFor();
    await click(p,"取消计划");
    await coach.getByLabel("告诉教练你的计划").fill("本书练习2分钟");
    await click(p,"生成计划");
    await coach.getByText(/已按相同条件在本机生成词单/).waitFor();
    await coach.getByLabel("告诉教练你的计划").fill("用最近错词造句");
    await click(p,"筛选目标词");
    await coach.getByText(/没有符合条件的单词/).waitFor();
    await coach.getByLabel("告诉教练你的计划").fill("本书练习1分钟造句");
    await click(p,"筛选目标词");
    await coach.getByText(/逐词造句/).waitFor();
    assert.ok(await button(p,"生成双语例句").isDisabled());
    assert.equal(agentCalls.at(-1),"plan");
    await coach.getByLabel(/同意发送以上/).check();
    await click(p,"生成双语例句");
    await coach.getByText("我学了这个词。").first().waitFor();
    assert.equal(agentCalls.at(-1),"sentences");
    await click(p,"取消计划");
    await click(p,"设置");
    console.log("PASS coach via CloudBase JS SDK with simulated function responses and PostgreSQL profiles");
  }
  const voice=(await snapshot(p)).data;
  assert.deepEqual([voice.usWordVoice,voice.ukWordVoice,voice.ledaNotice],["leda","leda",2]);
  await click(p, "学习中心");
  if(verifyCoach){
    await click(p,"AI 教练");
    await p.getByText(/通用 5/).first().waitFor();
    await click(p,"生成今日建议");
    await p.getByText("先复习五张卡").waitFor();
    const desktop=p.viewportSize();
    await p.setViewportSize({width:375,height:812});
    await click(p,"生成阅读练习");
    await click(p,"One");
    await p.getByText(/回答正确 · 阅读解析/).waitFor();
    assert.ok(await p.locator("section.coach").evaluateAll(nodes=>nodes.every(node=>node.scrollWidth<=node.clientWidth+2)));
    await click(p,"保存到本机");
    await p.setViewportSize(desktop);
    await click(p,"作文批改");
    await p.getByLabel("英文作文").fill("She learn.");
    await click(p,"批改作文");
    await p.getByText("练习反馈").waitFor();
    await p.getByLabel("告诉教练你的计划").fill("还有30天考雅思，每天40分钟，只复习释义");
    await click(p,"生成计划");
    await click(p,"记住备考目标");
    await click(p,"删除目标");
    await click(p,"只复习释义");
    await click(p,"暂停并保存");
    await click(p,"AI 教练");
    await p.locator("summary").filter({hasText:"本机阅读收藏"}).click();
    await p.getByRole("button",{name:/继续阅读 ·/}).click();
    await p.getByText(/回答正确 · 阅读解析/).waitFor();
    await click(p,"返回词汇");
    await p.locator(".tutor-trigger:visible").first().click();
    await click(p,"单词精讲");
    const original=p.viewportSize();
    const bounds=async(selector)=>p.locator(selector).first().evaluate(el=>el.scrollWidth<=el.clientWidth+2);
    assert.ok(await bounds("dialog.tutor-pane"));
    await click(p,"关闭单词助手");
    const explain=p.locator(".tutor-explain:visible").first();
    if(await explain.count()){
      const sentence=await explain.locator("xpath=../..").locator("p[lang=en]").first().textContent();
      await explain.click();
      assert.equal(await p.getByLabel("向助手提问").inputValue(),sentence);
      await click(p,"关闭单词助手");
    }
    await p.setViewportSize({width:375,height:812});
    await p.locator(".reader-word-row").getByText("hydrosphere", { exact: true }).click();
    await click(p,"单词详情");
    await p.locator(".tutor-trigger:visible").first().click();
    await click(p,"单词精讲");
    assert.ok(await bounds("dialog.tutor-pane:visible"));
    await click(p,"生成讲解");
    await p.getByText("测试搭配").waitFor();
    await p.getByLabel("向助手提问").fill("为什么？");
    await click(p,"追问");
    await click(p,"追加到笔记");
    await p.getByText("已追加到本词笔记").waitFor();
    assert.ok(await bounds("dialog.tutor-pane"));
    await click(p,"关闭单词助手");
    await click(p,"关闭详情面板");
    await p.addLocatorHandler(button(p,"关闭详情面板"),el=>el.dispatchEvent("click"));
    await p.setViewportSize(original);
    if(!await button(p,"打开 AI 自习室").isVisible())await click(p,"AI 助手");
    await click(p,"打开 AI 自习室");
    const chat=p.getByRole("dialog",{name:"AI 自习室"});
    await click(chat,"老师设置");
    await click(chat,"新建老师");
    await chat.getByLabel("老师名称").fill("模拟外教");
    await chat.getByLabel("自定义指令").fill("先问再答");
    await click(chat,"保存并使用");
    await click(chat,"资料");
    await click(chat,"当前词");
    await click(chat,"使用所选资料");
    const send=async text=>{
      await chat.getByLabel("提问或输入学习指令").fill(text);
      await click(chat,"发送");
    };
    await send("举一个例子");
    assert.equal(chats.length,0);
    await click(chat,"确认发送");
    await chat.getByRole("cell",{name:"氛围"}).waitFor();
    assert.equal(await chat.locator(".talk-markdown img").count(),0);
    assert.match(chats[0].teacher,/先问再答/);
    assert.ok(chats[0].materials);
    await send("为什么？");
    await chat.getByRole("cell",{name:"氛围"}).nth(1).waitFor();
    assert.equal(chats[1].history.length,1);
    assert.equal(chats[1].materials,"");
    await click(chat,"记忆与同步");
    await chat.getByLabel("学习记忆").fill("例句浅显");
    const sync=chat.locator(".garden-cloud").first();
    await sync.locator("summary").click();
    await click(sync,"查看云端版本");
    p.once("dialog",d=>d.accept());
    await click(sync,"上传本机版本");
    await sync.getByText("已上传").waitFor();
    await click(sync,"读取云端版本");
    await sync.getByText("已读取到本机").waitFor();
    assert.equal(chats.length,2);
    await click(chat,"返回对话");
    console.log("PASS opt-in history sync through CloudBase SDK and isolated PostgreSQL");
    await p.setViewportSize({width:360,height:800});
    await send("请慢点");
    await click(chat,"确认发送");
    await chat.getByText("正在逐段输出").waitFor();
    await click(chat,"停止");
    await chat.getByText("已停止",{exact:true}).waitFor();
    assert.ok(await bounds("dialog.talk"));
    await click(chat,"历史对话");
    await click(chat,"收藏对话");
    await click(chat,"新建对话");
    await click(chat,"历史对话");
    await click(chat,"举一个例子");
    await p.waitForTimeout(1750);
    assert.equal(await chat.getByText("迟到回复").count(),0);
    await click(chat,"重新生成");
    await click(chat,"确认发送");
    await chat.getByRole("cell",{name:"氛围"}).waitFor();
    assert.deepEqual(chats.at(-1).history,[]);
    await click(chat,"历史对话");
    assert.equal(await chat.getByRole("button",{name:"举一个例子"}).count(),2);
    await click(chat,"返回对话");
    await click(chat,"编辑");
    await send("请改成表格");
    await chat.getByRole("cell",{name:"氛围"}).waitFor();
    await click(chat,"记笔记");
    await chat.getByText(/确认后追加/).waitFor();
    await click(chat,"返回对话");
    await click(chat,"存生词");
    await chat.getByText("回答中的词库单词").waitFor();
    await click(chat,"关闭自习室");
    await p.setViewportSize(original);
    console.log("PASS tutor profiles, private material consent, safe Markdown, multi-turn, streamed text, stop and history");
    await click(p,"学习中心");
    console.log("PASS coach diary, reading archive, goals, essay and word tutor");
  }
  await click(p,"支持者中心");
  await click(p,"权益预览");
  await click(p,"预览打卡海报");
  await click(p,"金色年轮 · 预览");
  assert.ok(await button(p,"下载海报").isDisabled());
  await click(p,"支持者中心");
  const pro=()=>p.getByRole("button",{name:/AI Pro 通用/}).click();
  await pro();
  await click(p,"年卡 ¥59.9");
  await click(p,"选择AI Pro 年卡");
  await p.locator(".support-pay code").waitFor();
  assert.match(await p.locator(".support-pay code").textContent(),/^CIYA[0-9A-F]{32}$/);
  await p.setViewportSize({width:360,height:800});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.locator(".membership").screenshot({path:".cache/membership-small.png"});
  await click(p,"微信");
  await click(p,"已付款，登记一下");
  assert.equal(await p.locator('[name="amount"]').inputValue(),"59.90");
  await click(p,"返回支持首页");
  await click(p,"权益预览");
  await p.setViewportSize({width:1365,height:890});
  await click(p,"试用动态主题");
  await click(p,"咖啡日记");
  await p.getByText(/动态预览剩余/).waitFor();
  await click(p,"夏日溪谷");
  await p.locator('.reader-theme[data-wall="summer"] .pixel-view canvas').waitFor();
  const trialStart=async()=>String((await db.query("select trial_start from reader_wallpapers where who='alice'")).rows[0].trial_start);
  const started=await trialStart();
  await click(p,"雾湖松影");
  await p.locator('.reader-theme[data-wall="mist"]').waitFor();
  assert.equal(await trialStart(),started);
  await db.exec("update reader_wallpapers set trial_start=clock_timestamp()-interval '58 seconds' where who='alice'");
  await p.evaluate(()=>window.dispatchEvent(new Event("online")));
  await p.locator(".pixel-view").waitFor({state:"detached"});
  if((await db.query("select (trial_start at time zone 'Asia/Shanghai')::date=(now() at time zone 'Asia/Shanghai')::date as same from reader_wallpapers where who='alice'")).rows[0].same){
    assert.ok(await button(p,"海风小憩").isDisabled());
  }
  console.log("PASS daily wallpaper limit across scenes and automatic restore");
  assert.equal(await p.locator(".reader-theme[data-skin]").count(),0);
  await click(p,"支持者中心");
  await p.locator(".membership").screenshot({path:".cache/membership.png"});
  if(verifyCoach){
    await click(p,"权益预览");
    await click(p,"免费领取 1 次");
    await p.getByText(/已增加 1 次今日额度/).waitFor();
    await click(p,"返回支持首页");
  }
  await pro();
  await click(p,"选择AI Pro 月卡");
  const orderCode=await p.locator(".support-pay code").textContent();
  const now=new Date(Date.now()+28800000).toISOString().slice(0,10);
  await db.exec("insert into public.af_config(singleton,digest) values(true,sha256('simulation'::bytea)) on conflict do nothing");
  await db.query("select reader_af_import('simulation',$1)",[JSON.stringify([{code:orderCode,ref:"f".repeat(64),cents:690,suffix:"563901",paid:now}])]);
  await click(p,"我已付款，核对订单");
  await p.getByText(/感谢支持，权益已开通/).waitFor();
  await click(p,"返回支持首页");
  await pro();
  await button(p,"续期AI Pro 月卡").waitFor();
  await click(p,"运营管理");
  await p.locator("summary").filter({hasText:"订单授权记录"}).click();
  p.once("dialog",dialog=>dialog.accept());
  await click(p,"撤销本笔");
  await p.getByText("已撤销该笔授权").first().waitFor();
  await click(p,"支持者中心");
  await pro();
  await button(p,"选择AI Pro 月卡").waitFor();
  console.log("PASS membership checkout, simulated paid order, entitlement refresh and cancellation");
  await click(p,"返回支持首页");
  await click(p,"感谢墙");
  await click(p,"登记并留言");
  await p.locator('[name="sku"]').selectOption("");
  await p.locator('[name="channel"]').selectOption("爱发电");
  await p.locator('[name="channel"]').selectOption("微信");
  await p.locator('[name="amount"]').fill("3.50");
  await p.locator('[name="suffix"]').fill("123456");
  await p.getByLabel(/核实后在感谢墙/).check();
  await p.getByLabel("公开昵称",{exact:true}).fill("测试同学");
  assert.ok(orderChecks>0,"SDK should request order sync");
  await click(p,"提交登记");
  await p.getByText(/感谢支持，登记已收到/).waitFor();
  await click(p, "运营管理");
  p.once("dialog",dialog=>dialog.accept());
  await click(p,"确认到账");
  p.once("dialog",dialog=>dialog.accept());
  await click(p,"授予永久支持者");
  await button(p,"撤销永久支持者").waitFor();
  await click(p,"支持者中心");
  await click(p,"感谢墙");
  await p.getByText("♡ 测试同学",{exact:true}).waitFor();
  await click(p,"打卡");
  await click(p,"金色年轮 · 支持者");
  await click(p,"主题");
  for(const [id,label] of Object.entries({summer:"夏日溪谷",mist:"雾湖松影",coast:"海风小憩",snow:"雪夜灯火",station:"夏末电车站"})){
    await click(p,label);
    await p.locator('.reader-theme[data-wall="'+id+'"] .pixel-view img').evaluate(el=>el.decode());
    const view=p.locator(".pixel-view[data-motion]");
    await view.waitFor();
    await click(p,"返回词汇");
    const pane=p.locator("aside .reader-detail-scroll");
    await pane.waitFor();
    assert.equal(await pane.evaluate(el=>getComputedStyle(el).backgroundImage),"none","solid reader background obscures the wallpaper");
    await click(p,"学习中心");await click(p,"主题");
    // Check live frames even with WebGL's non-preserved drawing buffer.
    const moving=await view.evaluate(async el=>{
      const end=performance.now()+5000;
      const canvas=el.querySelector("canvas"),video=el.querySelector("video");
      let first;
      while(performance.now()<end){
        await new Promise(resolve=>requestAnimationFrame(resolve));
        if(el.dataset.motion==="video"){
          if(!video.paused&&video.currentTime>0.12)return true;
          continue;
        }
        const gl=canvas.getContext("webgl2");
        if(!gl||gl.isContextLost())continue;
        const bytes=new Uint8Array(64*16*4);
        gl.readPixels(canvas.width*.5,canvas.height*.65,64,16,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        if(!bytes.some((v,i)=>i%4!==3&&v))continue;
        if(first&&first.some((v,i)=>v!==bytes[i]))return true;
        first=bytes;
      }
      return false;
    });
    assert.ok(moving,"no motion for "+id);
    assert.equal(await p.locator(".pixel-clock").count(),0);
  }
  await click(p,"恢复原背景");
  await p.locator(".pixel-view").waitFor({state:"detached"});
  console.log("PASS five moving backgrounds with membership");
  for(const [i,name] of ["樱花来信","深海来信","秋日书房","午夜星河","抹茶拿铁","水墨江南","咖啡日记"].entries()){
    await p.getByRole("button",{name:new RegExp(name)}).click();
    await p.locator('.reader-theme[data-skin="'+(i+1)+'"]').waitFor();
    await p.locator(".vista-preview img").evaluate(el=>el.decode());
  }
  const preview=p.locator(".vista-preview img");
  const animation=()=>preview.evaluate(el=>getComputedStyle(el).animationName);
  await preview.evaluate(el=>el.decode());
  assert.equal(await animation(),"none");
  await click(p,"动态");
  await p.getByRole("button",{name:"动态",pressed:true}).waitFor();
  assert.equal(await animation(),"vista-light");
  await p.emulateMedia({reducedMotion:"reduce"});
  assert.equal(await animation(),"none");
  await p.emulateMedia({reducedMotion:"no-preference"});
  await click(p,"樱花来信");
  assert.equal(await animation(),"none");
  await preview.evaluate(el=>el.decode());
  await p.setViewportSize({width:360,height:800});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.locator(".landscapes").screenshot({path:".cache/landscape-mobile.png"});
  await p.setViewportSize({width:1365,height:890});
  await p.locator(".landscapes").screenshot({path:".cache/landscape-menu.png"});
  await click(p,"返回词汇");
  await p.locator("aside .reader-detail-header").waitFor();
  await p.evaluate(()=>document.fonts.ready);
  await p.screenshot({path:".cache/landscape-word.png"});
  await click(p,"学习中心");
  await click(p,"主题");
  await click(p,"咖啡日记");
  assert.equal(await animation(),"vista-light");
  await click(p,"静态");
  await p.getByRole("button",{name:"静态",pressed:true}).waitFor();
  await p.locator(".study-studio select").first().selectOption("Verdana");
  await p.getByText("已保存到此浏览器").waitFor();
  await p.locator('input[accept^="image/jpeg"]').setInputFiles({name:"sample.png",mimeType:"image/png",buffer:await p.screenshot()});
  await button(p,"移除背景").waitFor();
  await click(p,"动态");
  await p.getByRole("button",{name:"动态",pressed:true}).waitFor();
  await click(p,"自定义");
  await p.getByRole("button",{name:"自定义",pressed:true}).waitFor();
  await click(p,"打卡");
  await click(p,"金色年轮 · 支持者");
  const poster=p.waitForEvent("download");
  await click(p,"下载海报");
  assert.ok(readFileSync(await (await poster).path()).length>10000);
  await click(p,"报告");
  await click(p,"本年度");
  await p.getByRole("switch",{name:/学习时段/}).check();
  await p.locator(".hours-chart").waitFor();
  await p.getByText("浏览趋势").waitFor();
  await click(p,"运营管理");
  p.once("dialog",dialog=>dialog.accept());
  await click(p,"撤销永久支持者");
  await button(p,"授予永久支持者").waitFor();
  await click(p,"主题");
  await p.getByText(/点选主题可动态预览/).waitFor();
  assert.ok(await p.locator('.landscapes button[aria-pressed=false]').first().isDisabled());
  assert.equal(await p.locator(".reader-theme[data-skin]").count(),0);
  await click(p,"运营管理");
  p.once("dialog",dialog=>dialog.accept());
  await click(p,"授予永久支持者");
  await button(p,"撤销永久支持者").waitFor();
  await click(p,"主题");
  await button(p,"移除背景").waitFor();
  await click(p,"运营管理");
  console.log("PASS supporter themes, local assets, early access, revoke and restore");
  console.log("PASS pledge submission, approval, member, wall, PNG and annual report");
  await p.getByText("本站概况",{exact:true}).waitFor();
  await click(p,"设置");
  await ready(p);
  assert.deepEqual((await snapshot(p)).data.favorites, []);
  p.once("dialog", d => d.dismiss());
  await click(p, "合并本机记录");
  await p.getByText("已取消恢复").waitFor();
  assert.deepEqual((await snapshot(p)).data.favorites, []);
  p.once("dialog", d => d.accept());
  await click(p, "合并本机记录");
  await p.getByText(/已合并到本机/).waitFor();
  await ready(p);
  await click(p, "设置密码");
  await p.getByLabel("新密码", {exact:true}).fill("TestReader007!");
  await click(p,"获取验证码");
  await p.getByLabel("邮箱验证码").fill("123456");
  await click(p,"确认设置密码");
  await p.getByRole("dialog",{name:"设置密码"}).waitFor({state:"hidden"});
  await ready(p);
  assert.equal((await snapshot(p)).data.favorites.length,1);
  await p.getByRole("link", {name:"退出"}).click();
  const passLogin = async page => {
    await page.getByLabel("电子邮箱").fill("alice@example.test");
    await page.getByLabel("密码",{exact:true}).fill("TestReader007!");
    await click(page,"登录");
    await click(page,"设置");
    await ready(page);
    assert.equal((await snapshot(page)).data.favorites.length,1);
  };
  await passLogin(p);
  const persisted = await p.context().storageState();
  assert.ok(!JSON.stringify(persisted).includes("TestReader007!"));
  const reopened = await device(1280, persisted, "alice@example.test");
  await click(reopened,"设置");
  await ready(reopened);
  assert.equal((await snapshot(reopened)).data.favorites.length,1);
  const reset = await device(390);
  await click(reset, "设置 / 忘记密码？");
  await reset.getByLabel("电子邮箱").fill("alice@example.test");
  await reset.getByLabel("新密码",{exact:true}).fill("TestReader007!");
  await click(reset, "获取验证码");
  await reset.getByLabel("邮箱验证码").fill("123456");
  await click(reset, "确认设置密码");
  await click(reset, "设置");
  await ready(reset);
  assert.equal((await snapshot(reset)).data.favorites.length,1);
  const tab = await device(390);
  await tab.getByLabel("保持登录").uncheck();
  await passLogin(tab);
  const clean = await device(390, await tab.context().storageState());
  await clean.getByRole("button",{name:"登录",exact:true}).waitFor();
  await click(clean,"注册新账号");
  await clean.getByLabel("电子邮箱").fill("new@example.test");
  await clean.getByLabel("新密码",{exact:true}).fill("TestReader007!");
  await click(clean,"获取验证码");
  await clean.getByLabel("邮箱验证码").fill("123456");
  await click(clean,"验证并注册");
  await acknowledgeVoice(clean);
  await click(clean,"设置");
  await ready(clean);
  assert.equal((await snapshot(clean)).data.favorites.length,0);
  console.log("PASS password, reset, original account data, persistence, tab-only, registration");
  const phone = await device(390);
  await login(phone, "alice");
  const onPhone = await snapshot(phone);
  if(verifyCoach)assert.match(JSON.stringify(onPhone.data.notes),/测试搭配/);
  assert.deepEqual(onPhone.data.favorites, guest.data.favorites);
  assert.deepEqual(onPhone.data.bookNavigation, guest.data.bookNavigation);
  assert.equal(onPhone.studyEvents.length, guest.studyEvents.length);
  const devicePage=p;
  const clickLookup=name=>click(p,name);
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
  await p.getByText("学习设置",{exact:true}).click();
  await p.locator(".voice-settings summary").click();
  await p.getByLabel("美音来源").selectOption("leda");
  await p.getByLabel("英音来源").selectOption("browser");
  await p.locator(".voice-settings summary").click();
  await p.getByRole("switch",{name:"直接显示释义"}).click();
  await p.getByRole("switch",{name:"拼写分隔",exact:true}).click();
  await click(p, "返回词汇");
  await p.locator("aside .field-meaning").waitFor();
  await p.context().setOffline(true);
  await p.locator(".reader-word-row").getByText("lithosphere", { exact: true }).click();
  await p.locator("aside").getByRole("button", { name: "收藏到生词本" }).click();
  await click(p, "设置");
  await p.getByText(/离线/).first().waitFor();
  await p.context().setOffline(false);
  await ready(p);
  await phone.reload();
  await click(phone, "设置");
  await ready(phone);
  const resumed = await snapshot(phone);
  assert.equal(resumed.data.favorites.length, 2);
  assert.equal(resumed.data.notebooks[notebookId],"跨端摘录");
  assert.equal(resumed.data.exampleBookId,notebookId);
  assert.equal(resumed.data.lookupWords["lookup:zzztestword"].meaning,"跨端核验");
  assert.equal(resumed.data.bookMarks[JSON.stringify([notebookId,"lookup:zzztestword"])],true);
  assert.equal(resumed.data.directMeanings,true);
  assert.equal(resumed.data.usWordVoice,"leda");
  assert.equal(resumed.data.ukWordVoice,"browser");
  assert.equal(resumed.data.spellingSeparated,false);
  assert.ok(resumed.studyEvents.length > onPhone.studyEvents.length);
  await phone.getByRole("link", { name: "退出" }).click();
  await login(phone, "bob");
  const other=await snapshot(phone);
  if(verifyCoach)assert.doesNotMatch(JSON.stringify(other.data.notes),/测试搭配/);
  assert.deepEqual(other.data.favorites, []);
  assert.equal(other.data.directMeanings,false);
  assert.deepEqual(other.data.notebooks,{});
  await p.getByRole("link", { name: "退出" }).click();
  await click(p, "仅在本机学习");
  await click(p, "设置");
  assert.deepEqual((await snapshot(p)).data.favorites, guest.data.favorites);
  assert.deepEqual(errors, []);
  console.log("PASS real CloudBase SDK with mock OTP, guest merge/cancel, PostgreSQL, mobile session, offline reconnect, sign-out and account isolation");
}
