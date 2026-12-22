// Run from either worktree. Authentication, hosting and transport stay platform-specific.
import fs from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
const other=process.argv[2];
assert.ok(other,"Pass the other reader worktree");
function shared(dir) {
  return fs.readdirSync(join(dir,"src"),{recursive:true,withFileTypes:true})
    .filter(x=>x.isFile())
    .map(x=>join(x.parentPath,x.name).slice(join(dir,"src").length+1).replaceAll("\\","/"))
    .filter(name=>!/^cloud(base|flare)/.test(name)).sort();
}
const files=shared(".");
assert.deepEqual(shared(other),files);
for (const file of ["public/sw.js", ...files.map(name=>"src/"+name)]) {
  const text=path=>fs.readFileSync(path,"utf8").replaceAll("\r\n","\n");
  assert.ok(text(file)===text(join(other,file)),file+" differs");
}
console.log("Common sources match:",files.length,"plus service worker");
