export default function Skeleton(){
  return <div role="status" aria-label="正在打开词书" className="ux-skeleton">
    <style>{".ux-skeleton{min-height:100dvh;padding:7vh 7vw;background:Canvas;color:CanvasText}.ux-skeleton i{display:block;background:currentColor;opacity:.07;border-radius:12px;margin:24px 0;width:75%;height:26px}.ux-skeleton i:first-child{width:30%;height:58px}.ux-skeleton i:nth-child(3n){width:95%}@media(prefers-reduced-motion:no-preference){.ux-skeleton i{animation:ux-skel 1.2s ease-in-out infinite alternate}@keyframes ux-skel{to{opacity:.14}}}"}</style>
    <i/><i/><i/><i/><i/><i/><i/><i/>
  </div>;
}
