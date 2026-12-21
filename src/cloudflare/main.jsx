import { createRoot } from "react-dom/client";
import "../index.css";
import "../reader-theme.css";
import "../mobile.css";
import "./account.css";
import { AccountReader } from "./AccountReader.jsx";

createRoot(document.getElementById("root")).render(<AccountReader />);
