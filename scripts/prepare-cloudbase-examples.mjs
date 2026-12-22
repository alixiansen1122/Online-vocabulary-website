import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
const origin = new URL(process.argv[2]).origin;
if (!origin.startsWith("https://")) throw Error("Expected an HTTPS website origin");
const root = ".cache/cloudbase";
const name = "reader-examples";
const dir = join(root, "functions", name);
for (const path of ["src/examples.js", "app/api/examples/route.js", "app/api/examples/providers.js", "app/api/examples/dictionary.js"]) {
  const target = join(dir, path);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(path, target);
}
copyFileSync("cloudbase/examples.mjs", join(dir, "index.mjs"));
writeFileSync(join(dir,"package.json"), JSON.stringify({ type: "module", private: true }));
writeFileSync(join(dir,"scf_bootstrap"), "#!/bin/bash\nexec node index.mjs\n", { mode: 0o755 });
writeFileSync(join(root, "cloudbaserc.json"), JSON.stringify({
  functionRoot: "functions",
  functions: [{ name, type: "HTTP", runtime: "Nodejs24.11", memorySize: 1024, timeout: 12, envVariables: { READER_ORIGIN: origin } }]
}, null, 2));
