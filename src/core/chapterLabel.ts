import type { Chapter } from "./model.ts";

export function chapterLabel(chapter: Chapter, index: number) {
  if (chapter.id === "favorites") return "生词本";

  const pageMatch = String(chapter.id || "").match(/page-(\d+)/i);
  const count = chapter.declaredCount || chapter.words?.length || 0;

  if (pageMatch) return `第 ${Number(pageMatch[1])} 页  ${count}词`;
  return `${chapter.title || `Chapter ${index + 1}`}  ${count}词`;
}
