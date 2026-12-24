import { useRef, useState } from "react";
import { Heart, X } from "lucide-react";
import alipay from "../../assets/sponsor/alipay.png";
import wechat from "../../assets/sponsor/wechat.png";
import "./sponsor.css";

export default function SponsorButton() {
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
        <p>求大佬们赞助一下服务器费用，在下感激不尽QWQ</p>
        {open && <div className="sponsor-codes">
          <img src={alipay} alt="支付宝赞助收款码" width="1182" height="1772"/>
          <img src={wechat} alt="微信赞助收款码" width="1280" height="1742"/>
        </div>}
      </div>
    </dialog>
  </>;
}
