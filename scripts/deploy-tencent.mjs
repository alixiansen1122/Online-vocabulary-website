import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const root = resolve(process.cwd());
const distDir = join(root, "dist-tencent");
const cacheDir = join(root, ".cache");
const manifestPath = join(cacheDir, "tcb-deploy-manifest.json");
const deltaDir = join(cacheDir, "tcb-delta");

function readEnvId() {
  if (process.env.VITE_CLOUDBASE_ENV_ID) return process.env.VITE_CLOUDBASE_ENV_ID.trim();
  const envFile = join(root, ".env.production.local");
  if (!existsSync(envFile)) return "";
  for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*VITE_CLOUDBASE_ENV_ID\s*=\s*(.+?)\s*$/);
    if (match) return match[1].replace(/^['"]|['"]$/g, "");
  }
  return "";
}

function walkFiles(dir, base = dir, out = {}) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, base, out);
    } else if (entry.isFile()) {
      const rel = relative(base, full).replaceAll("\\", "/");
      out[rel] = createHash("sha256").update(readFileSync(full)).digest("hex");
    }
  }
  return out;
}

function findCachedTcb() {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return null;
  const npxDir = join(localAppData, "npm-cache", "_npx");
  if (!existsSync(npxDir)) return null;
  for (const dir of readdirSync(npxDir)) {
    const candidate = join(npxDir, dir, "node_modules", "@cloudbase", "cli", "dist", "standalone", "cli.js");
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function runTcb(args) {
  const cached = findCachedTcb();
  const result = cached
    ? spawnSync(process.execPath, [cached, ...args], { stdio: "inherit" })
    : spawnSync(process.platform === "win32" ? "npx.cmd" : "npx", ["--yes", "-p", "@cloudbase/cli", "tcb", ...args], { stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const envId = readEnvId();
if (!envId) {
  console.error("缺少 VITE_CLOUDBASE_ENV_ID，请在 .env.production.local 或环境变量中配置。");
  process.exit(1);
}
if (!existsSync(distDir)) {
  console.error("未找到 dist-tencent，请先运行 npm run build。");
  process.exit(1);
}

const args = new Set(process.argv.slice(2));
const current = walkFiles(distDir);
const allManifests = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
const previous = allManifests[envId] || null;

if (args.has("--seed")) {
  mkdirSync(cacheDir, { recursive: true });
  allManifests[envId] = current;
  writeFileSync(manifestPath, JSON.stringify(allManifests, null, 2));
  console.log(`已记录 ${Object.keys(current).length} 个文件的部署指纹 (${envId})。`);
  process.exit(0);
}

const changed = previous
  ? Object.entries(current).filter(([file, hash]) => previous[file] !== hash).map(([file]) => file)
  : null;

if (!args.has("--full") && changed && changed.length === 0) {
  console.log("dist-tencent 与上次部署完全一致，无需上传。");
  process.exit(0);
}

if (args.has("--full") || !changed || changed.length > 80) {
  const reason = args.has("--full") ? "指定全量发布" : !changed ? "首次建立部署指纹" : `变动文件较多 (${changed.length})`;
  console.log(`${reason}，执行全量上传 (${Object.keys(current).length} 个文件)…`);
  runTcb(["hosting", "deploy", distDir, "-e", envId, "--verify"]);
} else {
  console.log(`增量部署：仅上传 ${changed.length} 个变动文件（跳过 ${Object.keys(current).length - changed.length} 个未变文件）：`);
  for (const file of changed) console.log(`  + ${file}`);
  rmSync(deltaDir, { recursive: true, force: true });
  for (const file of changed) {
    const dest = join(deltaDir, file);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(distDir, file), dest);
  }
  try {
    runTcb(["hosting", "deploy", deltaDir, "-e", envId]);
  } finally {
    rmSync(deltaDir, { recursive: true, force: true });
  }
}

mkdirSync(cacheDir, { recursive: true });
allManifests[envId] = current;
writeFileSync(manifestPath, JSON.stringify(allManifests, null, 2));
console.log("增量部署清单已更新。");
