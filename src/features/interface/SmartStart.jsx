import {Sparkles} from "lucide-react";
import {useInterface} from "./preferences.js";
import {prepareSmart} from "./smart.js";
export function SmartStart({owner,book,stored,start}){
  const {notify}=useInterface();
  return <button type="button" className="primary leaf-smart" onClick={()=>{
    const error=prepareSmart(owner,book,stored);
    if(error)notify(error);else start();
  }}><Sparkles size={16}/>智能复习</button>;
}
