import { defineConfig, loadEnv } from "vite";
import process from "node:process";
import base from "./vite.standalone.config.js";

export default defineConfig(({mode}) => {
  // Tencent production ships the coach. Keep explicit off switches for rollback.
  const env=loadEnv(mode,process.cwd(),"VITE_");
  const flags=["VITE_READER_COACH","VITE_READER_AGENT","VITE_COACH_PROFILE_SYNC"];
  const defaults=mode==="production"?Object.fromEntries(flags.filter(k=>env[k]===undefined)
    .map(k=>["import.meta.env."+k,JSON.stringify("true")])):{};
  return {
  ...base,
  define:{...base.define,...defaults},
  plugins: [...base.plugins, {
    name: "tencent-reader",
    transformIndexHtml: {
      order: "pre",
      handler: html => html.replace("/src/main.jsx", "/src/cloudbase/main.jsx"),
    },
  }],
  build: { ...base.build, outDir: "dist-tencent" },
  };
});
