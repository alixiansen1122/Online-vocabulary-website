import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readerData } from "./build/reader-data.js";

// The workers.dev deployment has no identity provider or cloud learning store.
export default defineConfig({
  plugins: [react(), readerData()],
  define: { "import.meta.env.VITE_STANDALONE": "true" },
  build: {
    outDir: "dist-spa",
    target: "es2022",
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "vocabulary", test: /reader-builtin|[\\/]core[\\/]vocabulary\.js$/ },
            { name: "reader-storage", test: /node_modules[\\/](dexie|zod)[\\/]/ },
            { name: "framework", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
  },
});
