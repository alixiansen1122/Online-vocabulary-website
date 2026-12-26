// Stage an event function in a fresh directory. Never copy local environment files or credentials.
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

mkdirSync(".cache",{recursive:true});
const root = mkdtempSync(".cache/cloudbase-agent-");
const name = "reader-agent";
const dir = join(root,"functions",name);
mkdirSync(dir,{recursive:true});
for (const path of ["index.js","service.js","protocol.js","package.json","package-lock.json"]) {
  copyFileSync(join("cloudfunctions",name,path),join(dir,path));
}
const result = spawnSync(process.platform==="win32" ? "npm.cmd" : "npm",
  ["ci","--omit=dev","--no-fund","--no-audit","--ignore-scripts"],
  {cwd:dir,stdio:"inherit",shell:process.platform==="win32"});
if (result.status!==0) throw Error("安装云函数依赖失败");
const {main} = await import(pathToFileURL(resolve(dir,"index.js")));
if (typeof main!=="function") throw Error("无法加载云函数入口");
writeFileSync(join(root,"cloudbaserc.json"),JSON.stringify({
  functionRoot:"functions",
  functions:[{name,runtime:"Nodejs24.11",handler:"index.main",timeout:20,memorySize:256,installDependency:false}]
},null,2));
console.log(root);
