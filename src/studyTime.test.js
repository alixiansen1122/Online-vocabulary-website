import test from "node:test";
import assert from "node:assert/strict";
import {record,hours,duration} from "./features/studio/studyTime.js";

test("study time splits at Beijing midnight, isolates accounts and ignores sleep",()=>{
  const values=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)
  }});
  const midnight=Date.parse("2026-12-25T16:00:00Z");
  record("a",midnight-2000,midnight+3000);
  record("a",midnight+3000,midnight+90000);
  record("a",midnight+4000,midnight+2000);
  assert.equal(hours("a","2026-12-25")[23],2000);
  assert.equal(hours("a","2026-12-26")[0],3000);
  assert.equal(hours("b","2026-12-26")[0],0);
  assert.equal(duration(59999),"59 秒");
  assert.equal(duration(3660000),"1 时 1 分");
});
