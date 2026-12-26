import {useState} from "react";
import {read,write} from "./progress.js";
export function useSaved(key,initial){
  const [value,change]=useState(()=>read(key,initial));
  const [error,warn]=useState(false);
  function save(next){
    const ok=write(key,next);
    warn(!ok);change(next);
    return ok;
  }
  return [value,save,error?"本机存储空间不足，改动仅在当前页面有效，请先备份。":""];
}
