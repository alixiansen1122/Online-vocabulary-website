import { lazy, Suspense, useRef, useState } from "react";
import { Heart, X } from "lucide-react";
import "./sponsor.css";

const QuickSupport = lazy(() => import("../studio/QuickSupport.jsx"));

export default function SponsorButton({user, access, go}) {
  const dialog = useRef(null);
  const [open, setOpen] = useState(false);
  function close() { dialog.current?.close(); }
  return <>
    <button type="button" className="sponsor-button" aria-haspopup="dialog" aria-label="支持本站"
      onClick={() => { setOpen(true); dialog.current.showModal(); }}>
      <Heart size={16} fill="currentColor" aria-hidden="true"/>
      <span>支持本站</span>
    </button>
    <dialog ref={dialog} className="sponsor-dialog" aria-label="支持本站"
      onClose={() => setOpen(false)} onKeyDown={e => e.stopPropagation()}
      onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="study-studio">
        <button type="button" className="support-close" aria-label="关闭赞助弹窗" onClick={close}><X size={19}/></button>
        {open && <Suspense fallback={<p role="status">正在打开支持者中心…</p>}>
          <QuickSupport user={user} access={access} close={close} go={page=>{close();go(page);}}/>
        </Suspense>}
      </div>
    </dialog>
  </>;
}
