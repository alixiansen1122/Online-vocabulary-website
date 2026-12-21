import { env } from "cloudflare:workers";


export function getD1() {
  if (!env.DB) throw new Error("云端数据库暂时不可用");
  return env.DB;
}

export function getBooksBucket() {
  if (!env.BOOKS) throw new Error("云端词书存储暂时不可用");
  return env.BOOKS;
}

export function resultRows(result) {
  return result?.results || [];
}
