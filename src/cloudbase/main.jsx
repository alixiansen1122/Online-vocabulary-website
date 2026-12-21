import { loginStorage } from "./loginStorage.js";
import { createRoot } from "react-dom/client";
import "../index.css";
import "../reader-theme.css";
import "../mobile.css";
import AccountGate from "./AccountGate.jsx";

const env = import.meta.env.VITE_CLOUDBASE_ENV_ID?.trim();
const accessKey = import.meta.env.VITE_CLOUDBASE_PUBLISHABLE_KEY?.trim();
const region = import.meta.env.VITE_CLOUDBASE_REGION?.trim() || "ap-shanghai";

async function initialize() {
  if (!env || !accessKey) return null;
  const { default: cloudbase } = await import("@cloudbase/js-sdk");
  const storage = loginStorage(env);
  const app = cloudbase.init({ storage, env, region, accessKey, persistence: "local" });
  return { storage, auth: app.auth(), db: app.rdb() };
}

const client = await initialize().catch(() => null);
createRoot(document.getElementById("root")).render(<AccountGate env={env} client={client} />);
