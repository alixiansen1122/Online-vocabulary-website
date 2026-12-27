// Server-to-server OAuth endpoints for CloudBase. QQ's /me returns an app-scoped
// OpenID, not the standard "sub" field. Never accept an OpenID from the browser.
import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

const validToken = token => typeof token === "string" && /^[A-Za-z0-9._~-]{16,512}$/.test(token);
const equal = (a,b) => typeof a === "string" && Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a),Buffer.from(b));

async function graph(request, endpoint, params) {
  const url = new URL(endpoint, "https://graph.qq.com/oauth2.0/");
  url.search = new URLSearchParams({...params,fmt:"json"});
  const response = await request(url, { redirect:"error", signal:AbortSignal.timeout(7500) });
  if (!response.ok) throw Error();
  const text = (await response.text()).trim();
  if (text.length>8192) throw Error();
  // QQ may also return a form-encoded token response or a callback-wrapped object.
  const wrapped = text.match(/^callback\s*\(\s*(\{[\s\S]*\})\s*\)\s*;?$/);
  if (wrapped) return JSON.parse(wrapped[1]);
  if (endpoint==="token" && text.startsWith("access_token=")) return Object.fromEntries(new URLSearchParams(text));
  return JSON.parse(text);
}

export function makeHandler(config, request=fetch) {
  const {QQ_APP_ID:id, QQ_APP_KEY:key, QQ_REDIRECT_URI:redirect, QQ_BRIDGE_SECRET:secret} = config;
  return async (req,res) => {
    const reply=(status,data)=>res.writeHead(status,{
      "Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","Pragma":"no-cache"
    }).end(JSON.stringify(data));
    if (!/^\d{5,20}$/.test(id||"") || !key || !redirect?.startsWith("https://") || !(secret?.length>=32)) {
      return reply(503,{error:"temporarily_unavailable"});
    }
    // Depending on the CloudBase gateway, the configured route prefix may be preserved.
    const path=req.url.replace(/^\/api\/reader-qq\//,"/");
    try {
      if (req.method==="POST" && path==="/token") {
        if (!req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded")) {
          return reply(415,{error:"invalid_request"});
        }
        let body="";
        for await (const chunk of req) {
          body+=chunk;
          if (body.length>8192) return reply(413,{error:"invalid_request"});
        }
        const input = new URLSearchParams(body);
        if (input.get("client_id")!==id || !equal(input.get("client_secret"),secret)) {
          return reply(401,{error:"invalid_client"});
        }
        const code = input.get("code");
        if (input.get("grant_type")!=="authorization_code" || input.get("redirect_uri")!==redirect ||
            !code || code.length>2048 || input.getAll("code").length!==1) {
          return reply(400,{error:"invalid_request"});
        }
        const data=await graph(request,"token",{
          grant_type:"authorization_code",client_id:id,client_secret:key,code,redirect_uri:redirect
        });
        if (data.error || !validToken(data.access_token)) return reply(400,{error:"invalid_grant"});
        return reply(200,{access_token:data.access_token,token_type:"Bearer",expires_in:Number(data.expires_in)||300});
      }
      if (req.method==="GET" && path==="/userinfo") {
        const token=req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
        if (!validToken(token)) return reply(401,{error:"invalid_token"});
        const data=await graph(request,"me",{access_token:token});
        if (data.error || String(data.client_id)!==id || !/^[0-9a-f]{32}$/i.test(data.openid||"")) {
          return reply(401,{error:"invalid_token"});
        }
        return reply(200,{sub:data.openid,name:"QQ 用户"});
      }
      return reply(404,{error:"invalid_request"});
    } catch {
      // Upstream exceptions can contain request URLs with credentials.
      return reply(502,{error:"temporarily_unavailable"});
    }
  };
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  createServer(makeHandler(process.env)).listen(9000,"0.0.0.0");
}
