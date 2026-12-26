export function Progress({info,compact=false}) {
  if(!info)return null;
  const pct=info.goal>0?Math.floor(100*info.total/info.goal):0;
  const money=n=>"¥"+(n/100).toLocaleString("zh-CN",{maximumFractionDigits:2});
  return <div className="support-progress">
    <div><strong>本月服务器费用</strong><b>{money(info.total)} / {money(info.goal)}</b></div>
    <progress aria-label="本月服务器费用筹集进度" max={Math.max(1,info.goal)} value={Math.min(info.goal,info.total)}/>
    <div><small>{info.month} · {info.count} 笔支持{info.manualProgress?" · 管理员设定":""}</small><small>{pct}%</small></div>
    {!compact&&<small>按北京时间统计。微信和支付宝人工核实。{info.afSynced ? "爱发电上次同步 "+new Date(info.afSynced).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai"}) : "爱发电等待同步"}</small>}
  </div>;
}
