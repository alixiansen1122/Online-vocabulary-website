import mammoth from "mammoth/mammoth.browser";
import { parseWordBookText } from "./parseWordBook.js";

self.onmessage = async ({ data: { file, name } }) => {
  try {
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    self.postMessage({ book: parseWordBookText(value, name) });
  } catch (error) {
    self.postMessage({ error: error.message || "Word 词书读取失败" });
  }
};
