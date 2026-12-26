const {createHash}=require("node:crypto");
const hash=(s,alg="sha256")=>createHash(alg).update(s).digest("hex");
async function query([user_id,token],page){
  const params=JSON.stringify({page}),ts=Math.floor(Date.now()/1000);
  const sign=hash(token+"params"+params+"ts"+ts+"user_id"+user_id,"md5");
  const r=await fetch("https://afdian.com/api/open/query-order",{method:"POST",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify({user_id,ts,params,sign}),signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error("HTTP "+r.status);
  const {ec,data}=await r.json();
  if(ec!==200||!Array.isArray(data?.list))throw Error("API "+Number(ec));
  return data;
}
exports.query=query;

function normalize(o){
  if(Number(o.status)!==2 || Number(o.product_type)!==0)return null;
  const id=String(o.out_trade_no),amount=String(o.total_amount);
  if(!/^[0-9]{16,64}$/.test(id)||!/^\d{1,6}(\.\d{1,2})?$/.test(amount))throw Error("Unexpected order fields");
  const cents=Math.round(Number(amount)*100);
  if(cents===0)return null;
  // Older API responses only include the Beijing creation date in the order number.
  const seconds=Number(o.pay_time||o.create_time);
  const paid=seconds>1000000000 ? new Date((seconds+28800)*1000).toISOString().slice(0,10)
    : [id.slice(0,4),id.slice(4,6),id.slice(6,8)].join("-");
  if(!paid.startsWith("20")||new Date(paid).toISOString().slice(0,10)!==paid)throw Error("Order date");
  const code=String(o.remark||"").trim().toUpperCase();
  const bound=/^CIYA[0-9A-F]{32}$/.test(code)&&!o.redeem_id;
  return {ref:hash(id),paid,suffix:id.slice(-6),cents,...(bound?{code}:{})};
}
exports.normalize=normalize;
exports.main=async(event)=>{
  if(event?.action!=="sync")return {skipped:true};
  const {AF_USER,AF_TOKEN,AF_KEY,AF_ENV,AF_PUBLIC}=process.env;
  if(!AF_USER||!AF_TOKEN||!AF_KEY||!AF_ENV||!AF_PUBLIC)throw Error("Missing configuration");
  async function rpc(name,params){
    const r=await fetch("https://"+AF_ENV+".api.tcloudbasegateway.com/v1/rdb/rest/rpc/reader_af_"+name,{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(8000),
      headers:{apikey:AF_PUBLIC,Authorization:"Bearer "+AF_PUBLIC,"Content-Type":"application/json"},
      body:JSON.stringify({p_key:AF_KEY,...params})
    });
    if(!r.ok)throw Error("Import "+r.status);
    return r.json();
  }
  if(!await rpc("start",{}))return {cached:true};
  let pages=1,added=0;
  for(let page=1;page<=pages;page++){
    const data=await query([AF_USER,AF_TOKEN],page);
    pages=Number(data.total_page);
    if(!Number.isInteger(pages)||pages<0)throw Error("Pagination");
    const orders=data.list.map(normalize).filter(Boolean);
    added+=Number(await rpc("import",{p_orders:orders}));
    if(page>=2&&orders.length&&orders.every(o=>o.paid<new Date(Date.now()-100*86400000).toISOString().slice(0,10)))break;
  }
  return {synced:true,added};
};
