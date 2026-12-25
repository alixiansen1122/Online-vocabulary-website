import { useRef, useState } from "react";
import { ExternalLink, Heart, X } from "lucide-react";
import alipay from "../../assets/sponsor/alipay.png";
import wechat from "../../assets/sponsor/wechat.png";
import "./sponsor.css";

export function SponsorContent() {
  return <>
    <p className="mb-4 leading-7">求大佬们赞助一下服务器费用，在下感激不尽QWQ</p>
    <p className="mb-4 text-sm">金额随意，学习功能照常免费。付款后可到「学习中心 → 赞助」登记，核实后可申请永久支持者身份。</p>
    <a href="https://ifdian.net/a/ciyaQWQ" target="_blank" rel="noopener noreferrer"
      className="mb-3 flex items-center justify-center gap-2 rounded-xl py-3 font-bold"
      style={{background:"#6946bd",color:"white"}}>
      去爱发电赞助 <ExternalLink size={16} aria-hidden="true"/>
    </a>
    <p className="mb-3 text-sm">爱发电支持自选金额。申请永久支持者请登记爱发电订单，微信和支付宝也可以直接扫码。</p>
    <div className="sponsor-codes">
          <img src={alipay} alt="支付宝赞助收款码" width="1182" height="1772"/>
          <img src={wechat} alt="微信赞助收款码" width="1280" height="1742"/>
        </div>
  </>;
}

export default function SponsorButton({onSupport}) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="sponsor-button" aria-haspopup="dialog" aria-label="求大佬赞助" title="求大佬赞助"
      onClick={() => { setOpen(true); dialog.current.showModal(); dialog.current.scrollTop = 0; }}>
      <Heart size={16} fill="currentColor" aria-hidden="true"/>
      <span><span>求大佬</span>赞助</span>
    </button>
    <dialog role="dialog" ref={dialog} className="sponsor-dialog" aria-label="求大佬赞助"
      onClose={() => setOpen(false)} onKeyDown={event => event.stopPropagation()}
      onClick={event => { if (event.target === event.currentTarget) dialog.current.close(); }}>
      <div>
        <header>
          <h2>求大佬赞助</h2>
          <button type="button" aria-label="关闭赞助弹窗" onClick={() => dialog.current.close()}><X size={20}/></button>
        </header>
        {open && <SponsorContent />}
        {onSupport && <button className="mt-4 w-full rounded-xl py-3 font-bold" style={{color:"var(--reader-bg)",background:"var(--pine)"}} onClick={()=>{dialog.current.close();onSupport();}}>登记赞助 · 查看感谢墙</button>}
      </div>
    </dialog>
  </>;
}
