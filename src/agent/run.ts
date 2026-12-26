import { bounded } from "./bounded.ts";
import { buildPlan, type Filters } from "./planner.ts";
import { queryHistory, getDueReviews, getLearningStats, getWrongWords, type Context } from "./queries.ts";
import { validateCall, validatePlan } from "../../cloudfunctions/reader-agent/protocol.js";

type Tool = "getLearningStats" | "getWrongWords" | "getDueReviews" | "buildPlan";
type Call = {callId: string; tool: Tool; args: Record<string, unknown>};
type Answer = {call: Call; additional?: Call[]; model?: string; tokens?: number};
type Step = { model?: string; tool: Tool; count: number; ms: number; modelMs: number; tokens?: number };
type Options = {
  request: string; filters: Filters; signal: AbortSignal;
  profile?: {goal: string; interest: string} | null;
  invoke?: (payload: unknown) => Promise<Answer>;
  onStep?: (step: Step) => void;
};

export function localSteps(f: Filters): Call[] {
  const names: Tool[] = ["getLearningStats"];
  if (f.scope === "wrong") names.push("getWrongWords");
  names.push("getDueReviews");
  return [
    ...names.map(tool=>({callId:tool,tool,args:{}})),
    { callId:"plan", tool:"buildPlan", args:{
      scope:f.scope, minutes:f.minutes, due:"d1", candidates:({wrong:"w1",due:"d1",book:"book"})[f.scope]
    }}
  ];
}

export async function run(context: Context, options: Options) {
  const { request, filters, invoke, profile=null, signal, onStep } = options;
  const steps: Step[] = [];
  const seen = new Set<string>();
  const data = queryHistory(context,filters.days);
  const local = localSteps(filters);
  const results: {tool:Tool; count:number}[] = [];
  const pending: Call[] = [];
  let wrong: ReturnType<typeof getWrongWords> | undefined;
  let due: string[] | undefined;
  for (let i=0; i<6; i++) {
    signal.throwIfAborted();
    const payload = {mode:"plan",request,filters,results:[...results],profile};
    const start = performance.now();
    if (invoke) validatePlan(payload);
    // Once the candidate sets exist, budgeting is deterministic. No extra inference is needed.
    const ready = due && (filters.scope !== "wrong" || wrong);
    const queued = pending.shift();
    const answer: Answer = queued ? {call:queued}
      : !invoke ? {call:local[i]} : ready ? {call:local.at(-1)!}
      : await bounded(invoke(payload),signal);
    if (answer.additional?.length) {
      if (answer.additional.length>2) throw Error("本轮工具请求过多");
      for(const call of answer.additional) pending.push(validateCall(call,filters) as Call);
    }
    signal.throwIfAborted();
    const {callId,tool} = validateCall(answer.call,filters) as Call;
    const begin = performance.now();
    if (seen.has(callId) || results.some(item=>item.tool===tool)) throw Error("工具重复调用，已停止");
    seen.add(callId);
    let count: number;
    let plan;
    if (tool === "getLearningStats") count = getLearningStats(data).attempts;
    else if (tool === "getWrongWords") {
      wrong = getWrongWords(data, filters.minimum);
      count = wrong.length;
    } else if (tool === "getDueReviews") {
      due = getDueReviews(data);
      count = due.length;
    } else {
      if (!due || (filters.scope==="wrong" && !wrong)) throw Error("尚未取得本轮候选词");
      const dueSet = new Set(due);
      const rows = (filters.scope==="wrong" ? wrong! : data.rows).map(row=>({...row,due:dueSet.has(row.id)}));
      plan = buildPlan({...data,rows},filters);
      count = plan.items.length;
    }
    const step = {tool, count, ms:performance.now()-begin, modelMs:begin-start, model:answer.model, tokens:answer.tokens};
    steps.push(step);
    onStep?.(step);
    if (plan) return {plan, steps, stats:getLearningStats(data), from:data.from, to:data.to,
      earliest:data.earliest, online:!!invoke};
    results.push({tool,count});
  }
  throw Error("已达到工具调用上限");
}
