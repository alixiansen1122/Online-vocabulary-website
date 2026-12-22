// CloudBase HTTP function. Package only the public example providers and this handler.
import { createServer } from "node:http";
import { GET } from "./app/api/examples/route.js";

const origin = process.env.READER_ORIGIN;
if (!origin) throw Error("Set READER_ORIGIN to the reader website origin");
const cache = new Map();
const pending = new Map();

async function lookup(term, definition) {
  const word=(definition?"lookup:":"examples:")+term;
  const cached = cache.get(word);
  if (cached?.expires > Date.now()) return cached;
  if (pending.has(word)) return pending.get(word);
  if (pending.size >= 24) return { status: 429, body: '{"examples":[]}' };
  const task = (async () => {
    const response = await GET(new Request("https://reader.local/api/examples?word=" + encodeURIComponent(term) + (definition ? "&mode=lookup" : "")));
    const policy = response.headers.get("cache-control") || "no-store";
    const ttl = Number(policy.match(/max-age=(\d+)/)?.[1] || 0);
    const result = { status: response.status, policy, body: await response.text(), expires: Date.now() + ttl * 1000 };
    if (response.ok && ttl) {
      if (cache.size >= 512) cache.delete(cache.keys().next().value);
      cache.set(word, result);
    }
    return result;
  })();
  pending.set(word, task);
  try { return await task; }
  finally { pending.delete(word); }
}

createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Vary", "Origin");
  if (req.headers.origin !== origin) return res.writeHead(403).end('{"examples":[]}');
  // The CloudBase gateway adds the CORS header after checking its trusted domain list.
  if (req.method !== "GET") return res.writeHead(405).end('{"examples":[]}');
  try {
    const params=new URL(req.url, "http://localhost").searchParams;
    const word = params.get("word")?.trim().toLowerCase() || "";
    const result = await lookup(word, params.get("mode")==="lookup");
    res.setHeader("Cache-Control", result.policy || "no-store");
    res.writeHead(result.status).end(result.body);
  } catch {
    res.writeHead(502).end('{"examples":[]}');
  }
}).listen(9000, "0.0.0.0");
