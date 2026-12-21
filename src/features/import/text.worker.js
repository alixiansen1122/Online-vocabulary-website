import { parseWordBookText } from "./parseWordBook.js";

self.onmessage = ({ data: { text, name } }) => {
  try {
    self.postMessage({ book: parseWordBookText(text, name) });
  } catch (error) {
    self.postMessage({ error: error.message || "词书解析失败" });
  }
};
