import {useState} from "react";
import {fonts,palettes} from "./appearance.js";

export function Appearance({member,support,display,stored,setStored,resetTemporary}) {
  const {active,ready,update}=display;
  const [notice,say]=useState("");
  const [busy,wait]=useState(false);
  async function save(fn){
    wait(true);say("");
    try{await update(await fn());say("已保存到此浏览器");}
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
      return {image};
    });
  }
  return <><section><h2>阅读主题</h2>
    {!member&&<><p>永久支持者可使用七套主题、自定义字体和背景图片。基础配色与自定义颜色仍然免费，已保存的文件会保留。</p><button onClick={support}>了解永久支持者</button></>}
    <div className="palette-grid">{palettes.map(([name,color,ink,accent],i)=>
      <button disabled={!member} data-skin={i+1} key={name} aria-pressed={member&&stored.backgroundColor===color&&!stored.quickTheme}
        style={{backgroundColor:color,color:ink,border:"2px solid "+(member&&stored.backgroundColor===color?ink:"transparent")}}
        onClick={()=>{resetTemporary();setStored(s=>({...s,backgroundColor:color,quickTheme:false}));}}>
        <b aria-hidden="true" style={{color:accent,fontFamily:"var(--serif)",fontSize:26}}>Aa</b>{name}</button>)}</div>
    <p>主题颜色跟随账号。原有颜色和自定义色仍可在外观设置中选择。</p>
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
    </fieldset><p role="status">{notice}</p>
  </section></>;
}
