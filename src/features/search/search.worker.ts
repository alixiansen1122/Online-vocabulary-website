import type { Chapter } from "../../core/model.ts";
import { searchPage } from "./searchEngine.ts";

let chapters: Chapter[] = [];
self.onmessage = ({ data }: MessageEvent<{ chapters?: Chapter[]; query?: string }>) => {
  if (data.chapters) {
    chapters = data.chapters;
    searchPage(chapters, "");
  }
  if (data.query) self.postMessage({ query: data.query, page: searchPage(chapters, data.query) });
};
