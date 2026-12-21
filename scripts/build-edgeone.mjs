// Only public browser configuration. Pin the content and never execute remote code.
import { createHash } from "node:crypto";
import { build } from "vite";

const response = await fetch("https://conscious-caribou-d3dzpr55e45210-1301361865.tcloudbaseapp.com/reader-client.json", {
  signal: AbortSignal.timeout(30000),
});
if (!response.ok) throw new Error("CloudBase client configuration unavailable");
const text = await response.text();
if (createHash("sha256").update(text).digest("hex") !== "572fd75a940e869190e41b8fc163991dc90ef93f48d55b37f43fd395b192aeec") {
  throw new Error("CloudBase client configuration changed. Verify the Web Publishable Key before updating its digest.");
}
const { env, region, publishableKey } = JSON.parse(text);
process.env.VITE_CLOUDBASE_ENV_ID = env;
process.env.VITE_CLOUDBASE_REGION = region;
process.env.VITE_CLOUDBASE_PUBLISHABLE_KEY = publishableKey;
process.env.VITE_EXAMPLES_URL = "/api/examples";
await build({ configFile: "vite.tencent.config.js" });
