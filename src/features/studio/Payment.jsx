import {useState} from "react";
import {ArrowUpRight,Copy,Download,ZoomIn} from "lucide-react";
import alipay from "../../assets/sponsor/alipay.png";
import wechat from "../../assets/sponsor/wechat.png";
import {channels,date} from "./supportState.js";

const afd="https://ifdian.net/a/ciyaQWQ";
export default function Payment({order,plan,channel,choose,register,check,busy,expired}){
  const [zoom,enlarge]=useState(false);
  const [hint,say]=useState("");
  const code=channel==="微信"?wechat:alipay;
  async function copy(){
    try{await navigator.clipboard.writeText(order.code);say("已复制。付款时请单独粘贴到订单留言。");}
    catch{say("请手动选中并复制上方绑定码，再前往爱发电。");return false;}
    return true;
  }
  return <>
    <div className="support-switch" aria-label="支付渠道">
      {channels.map(c=><button key={c} aria-pressed={channel===c} onClick={()=>{choose(c);say("");enlarge(false);}}>{c}</button>)}
    </div>
    {expired?<p role="status">此订单已过期，若已付款请申请人工核对。请勿重复付款。</p>:
    channel==="爱发电"?order?<div className="support-pay">
      <p>在爱发电选择自选金额，实付 <b>¥{plan.price}</b>，把绑定码单独粘贴到订单留言。</p>
      <button className="support-copy" onClick={copy}><code>{order.code}</code><Copy size={16}/>复制</button>
      <small>有效至 {date(order.validUntil)}（北京时间）。无法精确输入金额或留言时，请选微信或支付宝。</small>
      <button className="primary support-action" onClick={async()=>{
        if(await copy())window.open(afd,"_blank","noopener,noreferrer");
      }}>复制绑定码并前往爱发电 <ArrowUpRight size={17}/></button>
      <small role="status">{hint}</small>
      <a className="support-link" href={afd} target="_blank" rel="noopener noreferrer">已复制，直接前往爱发电 ↗</a>
      <button disabled={busy} onClick={check}>我已付款，核对订单</button>
      <small>返回后自动核对，约 1 分钟同步。未匹配前请勿重复付款。</small>
    </div>:<div className="support-pay">
      <p>在爱发电自选金额。自愿赞助不含会员权益。</p>
      <a className="support-action" href={afd} target="_blank" rel="noopener noreferrer">去爱发电赞助 <ArrowUpRight size={17}/></a>
    </div>:<div className="support-pay">
      <p>{channel}扫码{plan?"支付 ¥"+plan.price:"自愿赞助，金额不限"}。{plan?"请在付款后登记，核实后开通。":"可登记加入感谢墙。"}</p>
      <button className="support-qr" aria-label={zoom?"缩小收款码":"放大收款码"} aria-expanded={zoom} onClick={()=>enlarge(!zoom)}>
        <img src={code} alt={channel+"收款码"}/><ZoomIn size={16}/>{zoom?"缩小":"放大收款码"}
      </button>
      <a className="support-link" href={code} download={channel+"赞助码.png"}><Download size={16}/>保存图片</a>
      <small>也可以长按保存，再从{channel}扫一扫的相册中选择。</small>
    </div>}
    <button className={channel==="爱发电"&&order?"support-wide":"primary support-wide"} onClick={register}>
      {channel==="爱发电"&&order?"漏填绑定码？申请人工核对":"已付款，登记一下"}
    </button>
  </>;
}
