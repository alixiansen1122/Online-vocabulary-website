import test from "node:test";
import assert from "node:assert/strict";
import { beginSocial, checkedUrl, finishSocial, providers, takeCallback } from "./cloudbase/social.js";
import { makeHandler } from "../cloudfunctions/reader-qq/index.mjs";

const [qq, wechat] = providers;
const site = "https://reader.example.test/";
async function redirect(provider = qq, uid = "") {
  const cache = new Map();
  const page = {
    location:{origin:new URL(site).origin,pathname:"/",href:site,assign:href=>{page.destination=href;}},
    sessionStorage:{setItem:(k,v)=>cache.set(k,v),getItem:k=>cache.get(k),removeItem:k=>cache.delete(k)},
    history:{replaceState:(_,__,href)=>{page.location.href=href;}},
  };
  const auth = {genProviderRedirectUri:async ({provider_id,provider_redirect_uri,state})=>{
    assert.equal(provider_id,provider.id);
    assert.equal(provider_redirect_uri,site);
    return {uri:encodeURIComponent("https://"+provider.host+"/authorize?state="+state)};
  }};
  await beginSocial({env:"demo",storage:{choose:v=>assert.equal(v,false)},auth},provider,{remember:false,uid},page);
  page.location.href=site+"?code=synthetic&state="+new URL(page.destination).searchParams.get("state")+"&coach=1";
  return {page,cache};
}

test("仅允许指定平台的 HTTPS 授权地址，保留已编码的回调参数",()=>{
  const url="https://graph.qq.com/oauth2.0/authorize?redirect_uri=https%3A%2F%2Freader.example.test";
  assert.equal(checkedUrl(url,qq),url);
  assert.equal(checkedUrl(encodeURIComponent(url),qq),url);
  for (const bad of ["http://graph.qq.com/","https://graph.qq.com.evil.test/","https://evil@graph.qq.com/","javascript:alert(1)","https://open.weixin.qq.com/"]) {
    assert.throws(()=>checkedUrl(bad,qq));
  }
});

test("QQ 和微信授权状态限定标签页、身份源、环境和回调，且只能使用一次",async()=>{
  for (const provider of providers) {
    const {page,cache}=await redirect(provider);
    const original=page.location.href;
    assert.ok(!JSON.stringify([...cache]).includes("synthetic"));
    const request=takeCallback("demo",providers,page);
    assert.equal(request.provider.id,provider.id);
    assert.equal(request.code,"synthetic");
    assert.equal(page.location.href,site+"?coach=1");
    assert.equal(cache.size,0);
    page.location.href=original;
    assert.ok(takeCallback("demo",providers,page).error);
  }
  for (const change of [
    ({page})=>{page.location.href+="&provider=wx_open";},
    ({page})=>{page.location.href+="&state=other";},
    ({page})=>{page.location.href+="&code=other";},
    ({page})=>{page.location.href=page.location.href.replace("/?","/other?");},
    ({cache})=>{cache.clear();},
    ({cache})=>{for (const [k,v] of cache) cache.set(k,JSON.stringify({...JSON.parse(v),created:Date.now()-600001}));}
  ]) {
    const context=await redirect();
    change(context);
    assert.ok(takeCallback("demo",providers,context.page).error);
  }
  assert.ok(takeCallback("demo",[wechat],(await redirect()).page).error);
  assert.ok(takeCallback("other",providers,(await redirect()).page).error);
});

test("账号切换或匿名登录不允许绑定，授权被拒绝时不兑换令牌",async()=>{
  for (const users of [[{id:"other"}],[{id:"owner",is_anonymous:true}],[{id:"owner"},{id:"other"}]]) {
    const {page}=await redirect(wechat,"owner");
    let binds=0;
    const answer=await finishSocial({
      getSession:async()=>({data:{session:{user:users.shift()}}}),
      grantProviderToken:async()=>({provider_token:"fake"}),
      bindWithProvider:()=>{binds++;},
    },takeCallback("demo",providers,page));
    assert.equal(binds,0);
    assert.ok(answer.error);
    assert.equal(users.length,0);
  }
  const {page}=await redirect();
  page.location.href+="&error=access_denied";
  assert.match((await finishSocial({},takeCallback("demo",providers,page))).error,/取消/);
});

const config={QQ_APP_ID:"123456",QQ_APP_KEY:"fixture-app-key",QQ_BRIDGE_SECRET:"a".repeat(40),QQ_REDIRECT_URI:site};
const token="X".repeat(32);
const identity={client_id:"123456",openid:"B".repeat(32)};
const tokenInput={client_id:"123456",client_secret:config.QQ_BRIDGE_SECRET,grant_type:"authorization_code",code:"fixture",redirect_uri:site};
const headers={"content-type":"application/x-www-form-urlencoded",authorization:"Bearer "+token};
async function call(handler,url,fields,requestHeaders=headers) {
  const req={method:fields?"POST":"GET",url,headers:requestHeaders,
    async *[Symbol.asyncIterator](){yield new URLSearchParams(fields).toString();}};
  const res={writeHead(status,values){this.status=status;this.headers=values;return this;},end(text){this.body=JSON.parse(text);}};
  await handler(req,res);
  assert.equal(res.headers["Cache-Control"],"no-store");
  return res;
}

test("QQ 服务端按授权码换取令牌，仅以本应用的 OpenID 作为 sub",async()=>{
  const calls=[];
  const handler=makeHandler(config,async(url,options)=>{
    assert.equal(url.origin,"https://graph.qq.com");
    assert.equal(options.redirect,"error");
    calls.push(url.pathname);
    if (url.pathname==="/oauth2.0/token") {
      assert.equal(url.searchParams.get("client_secret"),config.QQ_APP_KEY);
      assert.equal(url.searchParams.get("redirect_uri"),site);
      return new Response("access_token="+token+"&expires_in=120&refresh_token=should-not-forward");
    }
    assert.equal(url.searchParams.get("access_token"),token);
    return new Response("callback( "+JSON.stringify(identity)+" );");
  });
  const result=await call(handler,"/api/reader-qq/token",tokenInput);
  assert.deepEqual(result.body,{access_token:token,token_type:"Bearer",expires_in:120});
  const profile=await call(handler,"/userinfo");
  assert.deepEqual(profile.body,{sub:identity.openid,name:"QQ 用户"});
  assert.deepEqual(calls,["/oauth2.0/token","/oauth2.0/me"]);
});

test("QQ 服务端拒绝未知客户端、错误回调、跨应用标识、畸形数据和重定向",async()=>{
  let requests=0;
  const handler=makeHandler(config,async()=>{requests++;throw Error(config.QQ_APP_KEY);});
  assert.equal((await call(handler,"/token",{...tokenInput,client_secret:"bad"})).status,401);
  assert.equal((await call(handler,"/token",{...tokenInput,redirect_uri:site+"other"})).status,400);
  assert.equal((await call(handler,"/userinfo?access_token="+token)).status,404);
  assert.equal((await call(handler,"/userinfo",null,{})).status,401);
  assert.equal(requests,0);
  assert.deepEqual((await call(handler,"/token",tokenInput)).body,{error:"temporarily_unavailable"});
  assert.equal((await call(makeHandler({}),"/token",tokenInput)).status,503);
  for(const response of [Response.json({...identity,client_id:"999999"}),Response.json({openid:"bad"}),new Response("not JSON"),Response.redirect(site)]) {
    const result=await call(makeHandler(config,async()=>response),"/userinfo");
    assert.ok(result.status>=400);
    assert.ok(!result.body.sub);
  }
});
