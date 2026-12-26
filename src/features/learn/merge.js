import {defaultTeacher} from "../../agent/chatLibrary.js";
const prefix=(a,b)=>a.length<=b.length&&a.every((t,i)=>t.question===b[i].question&&t.reply===b[i].reply);
export function mergeHistory(local,remote){
  if(!Array.isArray(remote?.threads))throw Error("云端历史格式不兼容");
  const threads=local.threads.slice();
  for(const t of remote.threads){
    if(!t||typeof t.id!=="string"||!Array.isArray(t.turns)||!t.turns.every(m=>m&&typeof m.reply==="string"&&typeof m.question==="string"&&typeof (m.teacher??"")==="string"))throw Error("对话不完整，已取消读取");
    const i=threads.findIndex(x=>x.id===t.id);
    if(i<0)threads.push(t);
    else if(prefix(threads[i].turns,t.turns))threads[i]={...t,star:!!(threads[i].star||t.star)};
    else if(!prefix(t.turns,threads[i].turns)&&!threads.some(x=>prefix(t.turns,x.turns)))threads.push({...t,id:crypto.randomUUID()});
  }
  return {...local,threads,active:local.active||threads.find(t=>t.id===remote.active)?.id||""};
}
export function validTeachers(v){
  return v&&Number.isInteger(v.active)&&Array.isArray(v.list)&&v.list.length<=10&&!!v.list[v.active]&&v.list.every(t=>t&&Object.keys(defaultTeacher).every(k=>typeof t[k]==="string"));
}
