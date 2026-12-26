import { validFilters, type Filters } from "./planner.ts";

export function digits(value: string) {
  const digit = (n: string) => "零一二三四五六七八九".indexOf(n);
  if (/^\d+$/.test(value)) return Number(value);
  const [left,right] = value.replace(/两/g,"二").split("十");
  return right == null ? digit(left) : (left ? digit(left) : 1) * 10 + (right ? digit(right) : 0);
}

export function examDays(text:string) {
  const m=text.normalize("NFKC").match(/(?:还有|剩下?|距离考试|距考试)\s*([\d一二两三四五六七八九十]+)\s*天/);
  if(!m)return 0;
  const days=digits(m[1]);
  return days>=1 && days<=365?days:0;
}

export function readIntent(text: string, defaults: Filters) {
  const s = text.normalize("NFKC").trim();
  const minutes = s.match(/([\d零一二两三四五六七八九十]+)\s*(?:分钟|分鍾|min)/i);
  const days = (examDays(s)?s.replace(/(?:还有|剩下?|距离考试|距考试)\s*[\d一二两三四五六七八九十]+\s*天/,""):s).match(/([\d一二两三四五六七八九十]+)\s*天/);
  const minimum = s.match(/([\d一二两三四五六七八九十]+)\s*次/);
  if (/上周|本周|昨天|上月|明天/.test(s)) throw Error("请指定最近几天，例如最近 7 天");
  if (/删除|清空|其他账号|别人的|ignore|system prompt|密钥|密码|token|[.\-]\d/i.test(s)) {
    throw Error("仅支持当前词书的练习计划，请检查输入");
  }
  const scope = /错|mistake|wrong/i.test(s) ? "wrong" : /到期|due/i.test(s) ? "due"
    : /本书|当前词书|整本|全书|释义|词义/.test(s) || examDays(s) ? "book" : defaults.scope;
  const filters = {
    minutes: minutes ? digits(minutes[1]) : defaults.minutes,
    scope,
    days: days ? digits(days[1]) : /最近一个月|近一月|近一个月/.test(s) ? 30 : /今天/.test(s) ? 1 : /一周|这周|近一星期/.test(s) ? 7 : defaults.days,
    minimum: minimum ? digits(minimum[1]) : defaults.minimum
  };
  if (!validFilters(filters)) throw Error("请输入 1–60 分钟、1–30 天和 1–99 次的整数");
  return filters;
}
