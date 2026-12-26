import {plans} from "./plans.js";

export const channels=["爱发电","微信","支付宝"];
export const receiptStates={pending:"待核实",approved:"已核实",rejected:"未通过",void:"已作废"};
export const money=cents=>"¥"+(cents/100).toFixed(2);
export const date=value=>new Date(value).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false});
export const emptyDraft={sku:"",channel:"微信",amount:"",paid:"",suffix:"",alias:"",message:"",visible:false};

// Never persist the checkout binding code. The authenticated server reissues it for the same SKU.
export function readSupport(owner) {
  let cache;
  try { cache=JSON.parse(localStorage.getItem("support-v1:"+owner)); } catch { /* storage unavailable */ }
  const pending=Array.isArray(cache?.pending)?cache.pending.filter(p=>p?.id&&Object.hasOwn(plans,p.sku)&&
    channels.includes(p.channel)&&Date.parse(p.validUntil)>Date.now()):[];
  const draft=cache?.draft;
  return {pending,draft:draft&&channels.includes(draft.channel)&&(!draft.sku||Object.hasOwn(plans,draft.sku))
    ?{...emptyDraft,...draft}:null};
}

export function persistSupport(owner,state){
  try{
    if(state.pending.length||state.draft)localStorage.setItem("support-v1:"+owner,JSON.stringify(state));
    else localStorage.removeItem("support-v1:"+owner);
    return true;
  }catch{return false;}
}

export function rememberOrder(pending,order,channel){
  const {id,sku,validUntil}=order;
  return [{id,sku,validUntil,channel},...pending.filter(p=>p.sku!==sku)];
}

export function outstanding(pending,orders,now){
  return pending.filter(p=>Date.parse(p.validUntil)>now&&!orders.some(o=>o.id===p.id));
}
