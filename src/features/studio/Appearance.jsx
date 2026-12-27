import {useEffect,useState} from "react";
import {WallpaperPicker} from "../wallpapers/Wallpaper.jsx";
import {useWallpaper} from "../wallpapers/useLiveWallpaper.js";
import {fonts,palettes,scenery} from "./appearance.js";

export function Appearance({member,support,display,setStored,resetTemporary}) {
  const wall=useWallpaper();
  const {active,ready,update}=display;
  const [sample,preview]=useState(null);
  const [remaining,count]=useState(0);
  const trying=!member&&sample!==null&&remaining>0;
  const current=trying?sample:display.skin?display.skin-1:0;
  useEffect(()=>{
    if(!trying)return;
    const id=setInterval(()=>count(n=>Math.max(0,n-1)),1000);
    return ()=>clearInterval(id);
  },[trying]);
  const [notice,say]=useState("");
  const [busy,wait]=useState(false);
  async function save(fn){
    wait(true);say("");
    try{const changes=await fn();await update(changes);if(changes.personal!==undefined||"image" in changes)wall?.clear();say("已保存到此浏览器");}
    catch{say("无法保存，请检查文件格式、大小和浏览器可用空间");}
    finally{wait(false);}
  }
  function upload(e,font){
    const file=e.target.files[0];e.target.value="";
    if(!file)return;
    save(async()=>{
      if(file.size>10*1024*1024)throw Error();
      if(font){
        const data=await file.arrayBuffer();
        await new FontFace("TestFace",data).load();
        return {font:file.name,file:data};
      }
      if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error();
      const image=await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);
      });
      const img=new Image();img.src=image;await img.decode();
      return {image,personal:true};
    });
  }
  return <><section className="pixel-settings"><WallpaperPicker/></section><section className="landscapes">
    <div className="vista-heading">
      <h2>阅读主题</h2>
      <div className="vista-mode" role="group" aria-label="壁纸模式">
        {[["still","静态"],["live","动态"]].map(([id,label])=>
          <button key={id} disabled={!member||!ready||busy||!display.skin}
            aria-pressed={!!display.skin&&!display.personal&&display.mode===id}
            onClick={()=>save(()=>({personal:false,modes:{...active.modes,[current]:id}}))}>{label}</button>)}
        {active.image&&<button disabled={busy||!ready} aria-pressed={display.personal}
          onClick={()=>save(()=>({personal:true}))}>自定义</button>}
      </div>
    </div>
    <div className="vista-preview" data-skin={current+1}
      style={{"--vista-animation":(trying||display.mode==="live")&&!display.personal?"vista-light":"none",backgroundColor:palettes[current][1]}}>
      <img key={current} src={display.personal?active.image:scenery[current]} alt={display.personal?"自定义背景预览":palettes[current][0]+"风景预览"}/>
    </div>
    <div className="palette-grid">{palettes.map(([name,color,ink],i)=>
      <button disabled={busy||!ready} key={name} aria-pressed={trying?i===sample:display.skin===i+1}
        onClick={()=>{
          if(!member){preview(i);count(60);return;}
          if(display.personal)save(()=>({personal:false}));
          wall?.clear();resetTemporary();setStored(s=>({...s,backgroundColor:color,quickTheme:false}));
        }}>
        <i aria-hidden="true" style={{backgroundColor:color,borderColor:ink}}/>{name}</button>)}</div>
    {!member?<><p>{trying?palettes[current][0]+" · 动态预览剩余 "+remaining+" 秒":"点选主题可动态预览 60 秒，不改变当前设置。"}</p><p>永久支持者和 AI Pro 可使用七套风景主题、自定义字体和背景图片。</p><button onClick={support}>了解永久支持者</button></>:
      <small>{!display.skin?"选择一套主题后可切换壁纸模式。":display.personal?"正在使用自定义背景。选择静态或动态可恢复风景。":"主题随账号同步，动静偏好按主题保存在本机。"}</small>}
    {display.mode==="live"&&!display.personal&&<small className="motion-note">系统已开启减少动态效果，当前保持静态。</small>}
    <div role="status" className={notice==="已保存到此浏览器"?"sr-only":""}>{notice}</div>
  </section>
  <section><h2>字体与背景</h2><p>字体与图片仅保存在此设备的当前浏览器，按账号隔离，不上传。单个文件最大 10 MB。</p>
    <fieldset disabled={!member||!ready||busy}>
      <label>阅读字体 <select value={active.file?"local":active.font||""} onChange={e=>{const font=e.target.value;save(()=>({font,file:null}));}}>
        <option value="">跟随原有字体设置</option>{fonts.map(f=><option key={f}>{f}</option>)}
        {active.file&&<option value="local">{active.font}</option>}</select></label>
      <label className="block">本地字体 <input type="file" accept=".woff,.woff2,.otf,.ttf" onChange={e=>upload(e,true)}/></label>
      <label className="block">阅读背景 <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>upload(e,false)}/></label>
      {active.image&&<div className="studio-row"><label>背景浓度 <select value={active.veil??88} onChange={e=>{const veil=Number(e.target.value);save(()=>({veil}));}}>
        <option value={95}>轻淡</option><option value={88}>柔和</option><option value={80}>清晰</option></select></label>
        <button onClick={()=>save(()=>({image:null}))}>移除背景</button></div>}
      <article className="paper-sample"><b style={{fontFamily:"var(--term-font)",fontSize:"2rem"}}>atmosphere</b><p>n. 大气，气氛</p></article>
      <button onClick={()=>save(()=>({font:"",file:null,image:null,veil:88}))}>恢复默认字体与背景</button>
    </fieldset>
  </section></>;
}
