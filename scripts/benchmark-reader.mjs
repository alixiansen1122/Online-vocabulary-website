// Compare two production Vite browser entries. No production account or remote API is used.
import { build } from "vite";
import react from "@vitejs/plugin-react";
import JSZip from "jszip";
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { gzipSync } from "node:zlib";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve, extname } from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { cpus } from "node:os";

const count = Number(process.env.RUNS || 7);
const work = resolve(".cache/phase6");
const baseline = "2475f4c";
const before = join(work, "before-" + baseline);
const native = process.argv.includes("--native");
const cpu = native ? 1 : 4;
const latency = native ? 0 : 25;
const bandwidth = native ? null : 10_000_000 / 8;
assert.ok(Number.isInteger(count) && count > 0, "RUNS must be a positive integer");
const wordCount = 3000;
mkdirSync(before, { recursive: true });
if (!existsSync(join(before, "src/App.tsx"))) {
  const archive = join(work, "before.tar");
  execFileSync("git", ["archive", "-o", archive, baseline, "--", "src", "index.html", "app/globals.css", "package.json", "tsconfig.json", "postcss.config.js", "tailwind.config.js"]);
  execFileSync("tar", ["-xf", archive, "-C", before]);
}

async function buildReader(root, label) {
  const plugin = join(root, "build/reader-data.js");
  const plugins = [react()];
  if (existsSync(plugin)) plugins.push((await import(pathToFileURL(plugin))).readerData());
  const outDir = join(work, label + "-site");
  await build({
    configFile: false, root, plugins, publicDir: false, logLevel: "error",
    build: { outDir, emptyOutDir: true, target: "es2022" },
  });
  return outDir;
}

const fixture = {
  "/api/state?profile=1": { userId: "benchmark", email: "test@example.invalid", displayName: "测试用户" },
  "/api/state": { owner: "benchmark", protocol: 2, version: 0, state: null, hasState: false, meta: { writers: {}, favorites: {} } },
  "/api/examples": { examples: [] },
};
const mime = { ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".html": "text/html", ".svg": "image/svg+xml" };
async function serve(dir) {
  const assets = new Map();
  const server = createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    if (path.startsWith("/api/")) {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      return res.end(JSON.stringify(fixture[req.url] || fixture[path] || {}));
    }
    const file = path === "/" ? "/index.html" : path;
    if (!assets.has(file)) {
      const item = join(dir, file);
      if (file.endsWith("/") || !existsSync(item)) { res.writeHead(404); return res.end(); }
      assets.set(file, gzipSync(readFileSync(item)));
    }
    const body = assets.get(file);
    res.writeHead(200, { "Content-Type": mime[extname(file)] || "application/octet-stream", "Content-Encoding": "gzip", "Content-Length": body.length });
    res.end(body);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return {
    server, url: "http://127.0.0.1:" + server.address().port,
    switchBuild(next) { dir = next; assets.clear(); },
  };
}

async function docx() {
  const zip = new JSZip();
  const words = JSON.parse(readFileSync("src/data/bbdc-yszch.json")).chapters.flatMap(ch => ch.words)
    .filter(w => /^[A-Za-z][A-Za-z '-]*$/.test(w.term)).slice(0, wordCount);
  assert.equal(words.length, wordCount);
  const paragraphs = words.map((w,i) => '<w:p><w:r><w:t>' + (i+1) + ' ' + w.term + ' n. 示例释义</w:t></w:r></w:p>').join("");
  zip.file("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + paragraphs + '</w:body></w:document>');
  return { name: "3000.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }) };
}

async function measure(browser, url, file) {
  const context = await browser.newContext({ viewport: { width: 1365, height: 890 }, serviceWorkers: "block", locale: "zh-CN" });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const workers = [];
    page.on("worker", worker => workers.push(new URL(worker.url()).pathname.split("/").pop()));
    const devtools = await context.newCDPSession(page);
    await devtools.send("Network.enable");
    await devtools.send("Network.setCacheDisabled", { cacheDisabled: true });
    if (!native) await devtools.send("Network.emulateNetworkConditions", {
      offline: false, latency, downloadThroughput: bandwidth, uploadThroughput: bandwidth,
    });
    if (!native) await devtools.send("Emulation.setCPUThrottlingRate", { rate: cpu });
    await page.addInitScript(() => {
      const observe = new MutationObserver(() => {
        if (document.querySelector(".reader-word-row")) {
          window.firstWord = performance.now();
          observe.disconnect();
        }
      });
      observe.observe(document, { childList: true, subtree: true });
      window.tasks = [];
      new PerformanceObserver(list => window.tasks.push(...list.getEntries().map(e => ({ at: e.startTime, ms: e.duration })))).observe({ type: "longtask" });
    });
    await page.goto(url);
    await page.locator(".reader-word-row").first().waitFor({ timeout: 12000 });
    await page.waitForTimeout(500);
    const startup = await page.evaluate(() => {
      const scripts = performance.getEntriesByType("resource").filter(entry => /\.js$/.test(entry.name));
      return {
        firstWord: window.firstWord, fcp: performance.getEntriesByName("first-contentful-paint")[0].startTime,
        jsBytes: scripts.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
        gzipBytes: scripts.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
      };
    });
    const search = await page.evaluate(async () => {
      function time(action, ready) {
        return new Promise((resolve, reject) => {
          const begin = performance.now();
          const observer = new MutationObserver(() => {
            if (ready()) { observer.disconnect(); clearTimeout(timeout); resolve(performance.now() - begin); }
          });
          const timeout = setTimeout(() => { observer.disconnect(); reject(Error("interaction timeout: " + document.querySelector("main")?.textContent?.slice(0,130))); }, 6000);
          observer.observe(document.body, { subtree: true, childList: true, characterData: true });
          action();
        });
      }
      const open = () => time(() => document.querySelector('button[aria-label="搜索"]').click(),
        () => document.querySelector('main input[placeholder^="搜索"]'));
      const query = term => time(() => {
        const input = document.querySelector("main input");
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, term);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }, () => document.querySelector("main section .divide-y button span")?.textContent === term);
      const openMs = await open();
      const firstQuery = await query("atmosphere");
      const queries = [];
      for (let i = 0; i < 3; i++) for (const term of ["abandon", "oxygen", "hydrosphere", "atmosphere"]) queries.push(await query(term));
      await time(() => document.querySelector('button[aria-label="返回词汇"]').click(), () => document.querySelector(".reader-word-row"));
      const reopenMs = await open();
      await time(() => document.querySelector('button[aria-label="返回词汇"]').click(), () => document.querySelector(".reader-word-row"));
      const tab = name => [...document.querySelectorAll(".reader-detail-tabs button")].find(b => b.textContent === name);
      const reveal = () => time(() => document.querySelector('button[aria-label="显示释义"]').click(),
        () => document.querySelector('button[aria-label="编辑象意"]'));
      const family = () => time(() => tab("派生").click(), () => document.querySelector(".family-row"));
      const synonyms = () => time(() => tab("近义").click(),
        () => document.querySelector(".reader-detail-tabs + div")?.textContent.includes("对应义项"));
      const settle = () => new Promise(resolve => setTimeout(resolve, 180));
      await settle();
      const imageryMs = await reveal();
      await settle();
      const familyMs = await family();
      await settle();
      const synonymsMs = await synonyms();
      await settle();
      const familyAgainMs = await family();
      return { openMs, firstQuery, reopenMs, queries, imageryMs, familyMs, synonymsMs, familyAgainMs };
    });
    await page.waitForTimeout(200);
    await page.getByRole("button", { name: "仪表盘", exact: true }).click();
    const input = page.locator('input[accept*=".docx"]');
    await input.evaluate(el => el.addEventListener("change", () => {
      window.startImport = performance.now();
      const observer = new MutationObserver(() => {
        if (document.querySelector("main").textContent.includes("已导入 3000 词")) {
          window.endImport = performance.now();
          observer.disconnect();
        }
      });
      observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    }, { capture: true }));
    await input.setInputFiles(file);
    await page.waitForFunction(() => window.endImport > 0, null, { timeout: 20000 });
    await page.waitForTimeout(150);
    const importing = await page.evaluate(() => {
      const tasks = window.tasks.filter(task => task.at + task.ms > window.startImport && task.at < window.endImport);
      return { importMs: window.endImport - window.startImport,
        maxTask: Math.max(0, ...tasks.map(t => t.ms)),
        blocking: tasks.reduce((total, task) => total + Math.max(0, task.ms - 50), 0) };
    });
    assert.deepEqual(errors, []);
    return { ...startup, ...search, ...importing, workers };
  } finally { await context.close(); }
}

const oldSite = await buildReader(before, "before");
const newSite = await buildReader(process.cwd(), "after");
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome", headless: true, args: ["--mute-audio"] });
async function runBenchmark(sources) {
  const file = await docx();
  const results = { baseline, runs: count, cpu: cpus()[0].model, browser: browser.version(), node: process.version, throttle: cpu, latency, bandwidth, wordCount, samples: {} };
  for (let i = 0; i <= count; i++) {
    const sides = Object.keys(sources);
    if (i % 2) sides.reverse();
    for (const side of sides) {
      const data = await measure(browser, sources[side].url, file);
      if (side === "after") assert.ok(data.workers.some(url => url.startsWith("docx.worker-")), "Missing DOCX worker");
      console.log(i || "warmup", side, data.firstWord.toFixed(1), data.importMs.toFixed(1), data.maxTask, data.workers);
      if (i) (results.samples[side] ??= []).push(data);
    }
  }
  const median = numbers => {
    numbers.sort((a, b) => a - b);
    const mid = Math.floor(numbers.length / 2);
    return Number(((numbers[mid] + numbers[numbers.length - 1 - mid]) / 2).toFixed(2));
  };
  results.medians = {};
  for (const [side, samples] of Object.entries(results.samples)) {
    results.medians[side] = Object.fromEntries(Object.keys(samples[0]).filter(key => key !== "workers")
      .map(key => [key, median(samples.flatMap(s => s[key]))]));
    results.medians[side].openAndQuery = median(samples.map(s => s.openMs + s.firstQuery));
  }
  console.table(results.medians);
  writeFileSync(join(work, native ? "native-results.json" : "results.json"), JSON.stringify(results, (_, v) => typeof v === "number" ? Number(v.toFixed(2)) : v, 2) + "\n");
}
const sources = {};
try {
  sources.before = await serve(oldSite);
  if (process.argv.includes("--verify")) {
    const { verifyReader } = await import("./verify-reader.mjs");
    await verifyReader(browser, sources.before, before, oldSite, newSite);
  } else {
    sources.after = await serve(newSite);
    await runBenchmark(sources);
  }
} finally {
  for (const { server } of Object.values(sources)) server.close();
  await browser.close();
}
