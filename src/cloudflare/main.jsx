import { Suspense } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import "../reader-theme.css";
import "../mobile.css";
import "./account.css";
import { AccountReader } from "./AccountReader.jsx";

createRoot(document.getElementById("root")).render(<Suspense fallback={<div className="grid min-h-dvh place-items-center" role="status">正在打开词书…</div>}><AccountReader /></Suspense>);
