// Stage only the three public files. Set server credentials in CloudBase after deployment.
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";

mkdirSync(".cache",{recursive:true});
const root=mkdtempSync(".cache/qq-");
const name="reader-qq";
const dir=join(root,"functions",name);
mkdirSync(dir,{recursive:true});
for (const file of ["index.mjs","scf_bootstrap","package.json"]) {
  copyFileSync(join("cloudfunctions",name,file),join(dir,file));
}
chmodSync(join(dir,"scf_bootstrap"),0o755);
writeFileSync(join(root,"cloudbaserc.json"),JSON.stringify({
  functionRoot:"functions",
  functions:[{name,type:"HTTP",runtime:"Nodejs24.11",memorySize:1024,timeout:12,installDependency:false}]
},null,2));
console.log(root);
