import { defineConfig } from "vite";
import base from "./vite.standalone.config.js";

export default defineConfig({
  ...base,
  plugins: [...base.plugins, {
    name: "tencent-reader",
    transformIndexHtml: {
      order: "pre",
      handler: html => html.replace("/src/main.jsx", "/src/cloudbase/main.jsx"),
    },
  }],
  build: { ...base.build, outDir: "dist-tencent" },
});
