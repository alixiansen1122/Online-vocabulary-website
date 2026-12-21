import { readerData } from "./build/reader-data.js";
import vinext from "vinext";
import { defineConfig } from "vite";
import hostingConfig from "./.openai/hosting.json" with { type: "json" };
import { sites } from "./build/sites-vite-plugin.js";

const { d1, r2 } = hostingConfig;
const PLACEHOLDER_DATABASE_ID = "00000000-0000-4000-8000-000000000000";

const localBindingConfig = {
  main: "./worker/index.js",
  compatibility_flags: ["nodejs_compat"],
  d1_databases: d1
    ? [{
        binding: d1,
        database_name: "medicine-app-d1",
        database_id: PLACEHOLDER_DATABASE_ID,
      }]
    : [],
  r2_buckets: r2
    ? [{
        binding: r2,
        bucket_name: "medicine-app-r2",
      }]
    : [],
};

export default defineConfig(async () => {
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  const { cloudflare } = await import("@cloudflare/vite-plugin");

  return {
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [{ name: "reader-storage", test: /node_modules[\\/](dexie|zod)[\\/]/ }],
              },
            },
          },
        },
      },
    },
    plugins: [
      readerData(),
      vinext(),
      sites(),
      cloudflare({
        viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
        config: localBindingConfig,
      }),
    ],
  };
});
