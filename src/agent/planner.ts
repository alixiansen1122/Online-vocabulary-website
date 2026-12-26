import { getWrongWords, type HistorySummary } from "./queries.ts";

export type Filters = { scope: "wrong" | "due" | "book"; minutes: number; days: number; minimum: number };
export function validFilters(f: Filters) {
  return ["wrong","due","book"].includes(f.scope) &&
    Number.isInteger(f.minutes) && f.minutes >= 1 && f.minutes <= 60 &&
    Number.isInteger(f.days) && f.days >= 1 && f.days <= 30 &&
    Number.isInteger(f.minimum) && f.minimum >= 1 && f.minimum <= 99;
}

export function buildPlan(data: HistorySummary, filters: Filters) {
  if (!validFilters(filters) || filters.days !== data.days) throw Error("请检查分钟、日期和错误次数");
  const {scope, minutes, minimum} = filters;
  const eligible = scope === "wrong" ? getWrongWords(data, minimum)
    : data.rows.filter(row => scope === "book" || row.due);
  eligible.sort((a,b) => Number(b.due) - Number(a.due) || b.errors - a.errors ||
    b.lastWrongAt - a.lastWrongAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const items = eligible.slice(0, Math.min(40, minutes * 2));
  return { items, total: eligible.length, remaining: eligible.length - items.length,
    seconds: items.length * 30, filters };
}
