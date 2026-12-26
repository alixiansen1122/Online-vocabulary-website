// Stage an event function in a fresh directory. Never copy local environment files or credentials.
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { writeLibrary } from "./agent-library.mjs";
import { build } from "esbuild";

mkdirSync(".cache",{recursive:true});
const root = mkdtempSync(".cache/cloudbase-agent-");
const name = "reader-agent";
const dir = join(root,"source");
const output = join(root,"functions",name);
mkdirSync(output,{recursive:true});
mkdirSync(dir,{recursive:true});
for (const path of ["index.js","service.js","meter.js","studio.js","chat.js","relay.js","protocol.js","package.json","package-lock.json"]) {
  copyFileSync(join("cloudfunctions",name,path),join(dir,path));
}
writeLibrary(dir);
const result = spawnSync(process.platform==="win32" ? "npm.cmd" : "npm",
  ["ci","--omit=dev","--no-fund","--no-audit","--ignore-scripts"],
  {cwd:dir,stdio:"inherit",shell:process.platform==="win32"});
if (result.status!==0) throw Error("安装云函数依赖失败");
// Node.js 24 requires client-side dependency installation. Upload only the bundled function.
const entry = resolve(output,"index.js");
await build({
  entryPoints:[join(dir,"index.js")],outfile:entry,
  platform:"node",target:"node24",format:"cjs",bundle:true,minify:true
});
writeFileSync(join(output,"package.json"),JSON.stringify({name,private:true,type:"commonjs"}));
const {main} = createRequire(import.meta.url)(entry);
if (typeof main!=="function") throw Error("无法加载云函数入口");
writeFileSync(join(root,"cloudbaserc.json"),JSON.stringify({
  functionRoot:"functions",
  functions:[{name,runtime:"Nodejs24.11",handler:"index.main",timeout:60,memorySize:1024,installDependency:false}]
},null,2));
console.log(root);
