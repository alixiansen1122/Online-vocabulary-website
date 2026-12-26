import {useZoomTransition} from "./features/interface/useTransitions.js";
import { useEffect, useState, useRef } from "react";
import { Maximize, Sparkles, X, ZoomIn } from "lucide-react";

export default function MemoryImageCard({ word, image, tools }) {
  const { entry, expanded, toggle, onError } = image;
  const [zoom,setZoom]=useState(1);
  const pinch=useRef(null);
  const distance=([a,b])=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  function start(e){
    if(e.touches.length!==2)return;
    const rect=e.currentTarget.getBoundingClientRect();
    const [a,b]=e.touches;
    const x=(a.clientX+b.clientX)/2-rect.left,y=(a.clientY+b.clientY)/2-rect.top;
    pinch.current={distance:distance(e.touches),zoom,x,y,left:e.currentTarget.scrollLeft+x,top:e.currentTarget.scrollTop+y};
  }
  function magnify(e){
    const s=pinch.current;
    if(!s?.distance||e.touches.length!==2)return;
    const el=e.currentTarget;
    const next=Math.min(4,Math.max(1,distance(e.touches)*s.zoom/s.distance));
    setZoom(next);
    requestAnimationFrame(()=>{el.scrollLeft=s.left*next/s.zoom-s.x;el.scrollTop=s.top*next/s.zoom-s.y;});
  }
  const [drag,resize]=useState(null);
  const [zoomed, setZoomed] = useState(false);
  const {thumbnail,panel,close}=useZoomTransition(zoomed,setZoomed);

  useEffect(() => {
    if (!zoomed) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomed,close]);

  if (!entry?.src) return null;

  return (
    <>
      {expanded && (
        <button type="button" style={drag ? {"--art-scale":drag.size/100} : undefined} aria-label="放大记忆图" className="field-art" onClick={() => setZoomed(true)}>
          <img ref={thumbnail} src={entry.src} alt={(word?.term || "") + " 联想记忆图"} loading="lazy" onError={onError} />
          <Maximize size={16} />
          {tools?.setScale && <span className="art-grip" title="拖动调整配图大小" onClick={e=>e.stopPropagation()}
            onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);resize({y:e.clientY,size:tools.artScale});}}
            onPointerMove={e=>{if(drag)resize({...drag,size:Math.min(140,Math.max(80,tools.artScale+Math.round((e.clientY-drag.y)/2)))});}}
            onPointerCancel={()=>resize(null)} onPointerUp={()=>{if(drag)tools.setScale(drag.size);resize(null);}}>◢</span>}
        </button>
      )}
      <div className="reader-memory">
        {!expanded && (
          <button type="button" aria-label="放大记忆图" className="field-thumbnail" onClick={() => setZoomed(true)}>
            <img ref={thumbnail} src={entry.src} alt="" loading="lazy" onError={onError} />
          </button>
        )}
        <strong><Sparkles size={16} />联想记忆图</strong>
        {tools?.learning && <button type="button" className="text-xs" onClick={()=>tools.learning.onStudio("feedback")}>纠错</button>}
        {entry.caption && <p>{entry.caption}</p>}
        <div className="field-art-actions">
          <button type="button" title={"切换记忆图 · "+(tools?.hint?.("memoryImage")||"")} aria-expanded={expanded} onClick={toggle}>{expanded ? "收起" : "展开"}</button>
          <button type="button" onClick={() => setZoomed(true)}><ZoomIn size={15} />查看大图</button>
        </div>
      </div>

      {zoomed && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={close}
          role="dialog"
          aria-modal="true"
          aria-label={`${word?.term || ""} 联想记忆大图`}
        >
          <div
            ref={panel}
            className="relative w-full max-h-[92vh] max-w-5xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl sm:p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <span className="text-base font-bold text-orange-600">{word?.term}</span>
                {entry.caption && (
                  <span className="ml-2 text-sm text-slate-600">{entry.caption}</span>
                )}
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="关闭大图"
                className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="studio-row"><input aria-label="大图缩放" type="range" min="1" max="4" step=".1" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/><button type="button" onClick={()=>setZoom(1)}>还原 {Math.round(zoom*100)}%</button></div>
            <div className="art-viewport" style={{touchAction:"pan-x pan-y"}} onTouchStart={start} onTouchMove={magnify} onTouchEnd={()=>{pinch.current=null;}} onTouchCancel={()=>{pinch.current=null;}} onWheel={e=>setZoom(z=>Math.min(4,Math.max(1,z-Math.sign(e.deltaY)*.2)))}>
            <img style={{width:zoom*100+"%",maxWidth:"none",maxHeight:zoom===1?"66vh":"none"}}
              src={entry.src}
              alt={`${word?.term || ""} 联想记忆大图`}
              className="max-h-[80vh] w-full rounded-lg object-contain"
            />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
