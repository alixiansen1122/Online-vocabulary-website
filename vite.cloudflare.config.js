import { defineConfig } from "vite";
import base from "./vite.standalone.config.js";

export default defineConfig({
  ...base,
  define: { "import.meta.env.VITE_STANDALONE": "false" },
  plugins: [...base.plugins, {
    name: "cloudflare-reader",
    transformIndexHtml: {
      order: "pre",
      handler: html => html.replace("/src/main.jsx", "/src/cloudflare/main.jsx"),
    },
  }],
  build: { ...base.build, outDir: "dist-cloudflare" },
});
