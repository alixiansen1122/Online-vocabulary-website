// Shared wire format. No account identifier, word IDs or event records cross this boundary.
export const queries = ["getLearningStats","getWrongWords","getDueReviews"];
export const actions = [...queries,"buildPlan"];
export function check(ok) {
  if (!ok) throw Error("无效的教练请求或响应");
}
export function shape(o, names) {
  check(o && typeof o === "object" && !Array.isArray(o) &&
    Object.keys(o).length === names.length && names.every(n=>Object.hasOwn(o,n)));
}
export function line(s, max) {
  check(typeof s === "string" && s.trim() && s.length <= max);
  return s;
}
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
export function validateCall(call, filters) {
  shape(call,["callId","tool","args"]);
  check(/^[\w-]{1,96}$/.test(line(call.callId,96)) && actions.includes(call.tool));
  const {args,tool} = call;
  if (tool === "buildPlan") {
    shape(args,["scope","minutes","candidates","due"]);
    check(args.scope === filters.scope && args.minutes === filters.minutes &&
      args.due === "d1" && args.candidates === ({wrong:"w1",book:"book",due:"d1"})[filters.scope]);
  } else shape(args,[]);
  return call;
}
export function validatePlan(input) {
  shape(input, ["mode","request","filters","results","profile"]);
  check(input.mode === "plan");
  line(input.request,300);
  const {filters:f, results, profile} = input;
  shape(f,["scope","days","minimum","minutes"]);
  check(["wrong","due","book"].includes(f.scope) && integer(f.days,1,30) &&
    integer(f.minimum,1,99) && integer(f.minutes,1,60));
  if (profile !== null) {
    shape(profile,["goal","interest"]);
    for (const s of Object.values(profile)) check(typeof s === "string" && s.length <= 60);
  }
  check(Array.isArray(results) && results.length <= 5);
  for (const item of results) {
    shape(item,["tool","count"]);
    check(queries.includes(item.tool) && integer(item.count,0,1e8));
  }
}

export function validateActivity(input) {
  shape(input,["mode","terms","topic","turns"]);
  check(["dialogue","reading","sentences"].includes(input.mode));
  check(Array.isArray(input.terms) && input.terms.length > 0 && input.terms.length <= 5);
  input.terms.forEach(t=>line(t,60));
  line(input.topic,60);
  check(Array.isArray(input.turns) && input.turns.length <= (input.mode === "dialogue" ? 8 : 0));
  input.turns.forEach(t=>line(t,500));
}

export function validateContent(mode, value, terms=[]) {
  if(mode==="sentences"){
    shape(value,["examples"]);
    check(terms.length>0 && Array.isArray(value.examples) && value.examples.length===terms.length);
    value.examples.forEach((item,i)=>{
      shape(item,["en","zh"]);
      line(item.en,350);line(item.zh,350);
      const term=terms[i].toLowerCase();
      const sentence=item.en.toLowerCase();
      check(/[一-鿿]/.test(item.zh) && new RegExp("(^|[^a-z])"+term.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?=$|[^a-z])","i").test(sentence));
    });
    return value;
  }
  if (mode === "dialogue") {
    shape(value,["reply"]);
    line(value.reply,500);
  } else {
    check(mode === "reading");
    shape(value,["passage","question","choices","answer"]);
    line(value.passage,3000);
    line(value.question,300);
    check(Array.isArray(value.choices) && value.choices.length === 3 &&
      new Set(value.choices).size === 3 && integer(value.answer,0,2));
    value.choices.forEach(c=>line(c,150));
  }
  return value;
}
