import {useEffect,useRef} from "react";

function paint(ctx,id){
  const {round:r,sin,cos,PI}=Math, tau=2*PI;
  let seed=7919;
  function rand(){seed=seed*16807%2147483647;return seed/2147483647;}
  function pixel(x,y,w,h,color,a=1){
    ctx.globalAlpha=Math.min(1,Math.max(0,a));ctx.fillStyle=color;
    ctx.fillRect(r(x),r(y),Math.max(1,r(w)),Math.max(1,r(h)));
  }
  const glints=Array.from({length:435},()=>({x:rand()*558,y:184+rand()*113,p:rand()*tau,rate:1.6+rand()*2.2,l:1+rand()*6}));
  const river=new Path2D("M0 223L110 219 241 212 372 201 400 198 350 185 380 185 409 192 537 202 506 220 500 235 495 244 469 246 462 222 454 242 420 248 380 254 300 263 170 282 45 283 0 296Z M29 261L44 247 65 246 81 260Z M411 230L427 222 441 230Z");
  function water(t){
    ctx.save();ctx.clip(river,"evenodd");
    for(const s of glints){
      const phase=t*s.rate+s.p;
      const x=s.x+4*cos(s.p+t*.9)-3*sin(phase*.32);
      const y=s.y+sin(phase*.7);
      const nearSun=Math.max(0,1-Math.abs(x-277)/53,1-Math.abs(x-390)/28,1-Math.abs(x-180)/36);
      const gleam=Math.pow(.5+.5*cos(phase),3);
      const alpha=.13+.3*nearSun;
      pixel(x,y,s.l*(.35+gleam),1,"#f3ffff",alpha*gleam+.07);
      if(gleam>.83)pixel(x+1,y+1,s.l/2,1,"#0c6e83",.22*(gleam-.83)/.17);
      if(s.l>5.1&&gleam>.81){
        const k=(gleam-.81)/.19;
        pixel(x-1,y,s.l*.75,1,"#ffffcf",k*.93);
        if(s.p>3.7){pixel(x+.5,y-2,1,5,"#fffbd1",k*.98);pixel(x-2,y,6,1,"#fffde6",k*.9);}
      }
    }
    for(let i=0;i<14;i++){
      const f=(t*.37+i*.403)%1,y=201+(i*19)%78,x=23+(i*113)%488-13*f;
      const a=sin(f*PI)*.58;
      pixel(x,y,3+7*f,1,"#d1fffb",a);pixel(x-3,y+1,3,1,"#a4fcfa",a*.8);
    }
    ctx.restore();
  }
  function flock(t){
    const p=(t+7)%37;
    if(p>28)return;
    for(let j=0;j<3;j++){
      const x=452-p*18+[0,14,23][j],y=79-p*1.92+4*sin(p*.65+j*.5)+[0,-6,2][j];
      const wing=sin(5.1*p+j*.62)>.6?0:r(sin(11.2*p+j)*1.65);
      const a=Math.min(1,p*.8,(28-p)*2);
      pixel(x,y,2,1,"#28465a",a);pixel(x-1,y-1,1,1,"#29455a",a);
      for(const d of [-1,1]){
        pixel(x+.5+d*1.7,y-1+wing*.6,1,1,"#26495a",a);
        pixel(x+.5+d*2.8,y-1+wing,2,1,"#29495a",a*.85);
      }
    }
  }
  function falling(t){
    for(let i=0;i<7;i++){
      const cycle=13+i*.63,pass=(t+cycle*i/7)/cycle,n=pass%1;
      const y=35+196*n+3*cos(14*n+i);
      const x=440+80*sin(3.71*i+Math.floor(pass)*1.9)-120*n+14*sin(n*15+i)+5*cos(t*1.7+i);
      const flick=sin(n*22+i);
      const a=Math.min(1,n*10,(1-n)*10)*.9;
      const side=cos(17*n+i)>0?1:-1;
      pixel(x,y,2+Math.abs(flick)*1.5,1,flick>0?"#9fc629":"#598e3a",a);
      pixel(x+1+side,y-1,2,1,flick>0?"#e4f671":"#b6d640",a);
      pixel(x+1-side,y+1,1,1,"#557e26",a*.88);
    }
  }
  function butterfly(t,x,y,gold){
    const flap=sin(t*18)>.6?1:sin(t*18)>-.55?2:3;
    const c=gold?"#ffce3e":"#ffffed";
    pixel(x,y,1,2,"#50382b");
    for(const sign of [-1,1]){
      const left=sign<0?x-flap:x+1;
      pixel(left,y-1,flap,2,c);pixel(left+(sign===1?flap-1:0),y-2,1,1,c);
      pixel(x+sign,y+1,1,1,gold?"#ff9a28":"#ffe2ad");
    }
  }
  function frame(t){
    ctx.clearRect(0,0,560,315);
    water(t);flock(t);falling(t);
    butterfly(t,431+17*cos(.97*t)+9*sin(1.7*t),233+10*sin(t*1.18)+3.4*cos(t*3.7),true);
    butterfly(t*.86,328+22*sin(.7*t)+7*cos(1.52*t),263+7*sin(1.92*t)+3*cos(t*3),false);
    for(let i=0;i<25;i++){
      const x=(81*i+10*cos(t+i*7)+t*3)%560,y=239+68*sin(i*19)+7*sin(t*1.5+i);
      pixel(x,y,1,1,"#fffed0",(.5+.5*sin(i+t*2))*.85);
    }
  }
  const flakes=Array.from({length:118},()=>({x:rand()*560,y:rand()*315,k:rand(),p:rand()*tau}));
  function winter(t){
    for(const f of flakes){
      const y=(f.y+t*(5+f.k*15))%319;
      const x=(f.x+3*t+10*sin(t*.55+f.p)+570)%560;
      const size=f.k>.81?2:1;
      pixel(x,y,size,size,"#f1f6ff",(.24+f.k*.64)*Math.min(1,y/12,(319-y)/10));
    }
    for(let i=0;i<9;i++){
      const k=(t*.12+i/9)%1;
      pixel(471+k*17+sin(10*k+t*.65)*2,175-k*30,3+6*k,3+4*k,"#c8d7f6",.21*(1-k));
    }
    const light=.16+.11*sin(t*2)+.04*sin(t*5);
    pixel(447,207,10,11,"#ffc278",light);pixel(481,210,6,6,"#ffd49b",light);
    for(const [x,y] of [[200,50],[335,102],[468,73],[309,28],[85,113],[385,57],[521,27],[260,88]]){
      const a=Math.pow(.5+.5*sin(t*1.4+x),5);
      pixel(x,y,1,1,"#fff4da",.45+a);pixel(x-1,y,3,1,"#fff4da",a*.65);pixel(x,y-1,1,3,"#fff4da",a*.65);
    }
  }
  function lake(t){
    for(let i=0;i<3;i++){
      const x0=380+25*cos(t*.32+i);
      for(let x=0;x<x0;x+=3){
        const d=x-t*(4+2*i);
        const top=173+6*i+4*sin(.054*d+i)+6*cos(.029*d+i)+2*sin(.21*d);
        const opacity=.16*(.7+.3*cos(.055*d)) * Math.min(1,(x0-x)/58);
        pixel(x,top,3,197-top,"#fffaef",opacity);
        pixel(x,top+5,3,200-top-5,"#fffbed",opacity*.6);
      }
    }
    for(const f of glints.slice(0,165)){
      const a=.5+sin(t*1.35+f.p)*.5;
      if(f.y>205)pixel(f.x+8*sin(t*.48+f.p),f.y,f.l*(1+a),1,"#fffdf3",a*a*.38);
    }
    for(let i=0;i<3;i++){
      const k=(t*.27+i/3)%1;
      const a=.8*(1-k);
      pixel(424-13*k,230+k*5,2+7*k,1,"#f8f8ea",a);
      pixel(429+7*k,229+k*4,4+8*k,1,"#fffef7",a);
      pixel(431+10*k,228-k*3,6*k,1,"#e3efe9",a);
    }
  }
  function beach(t){
    for(let x=0;x<560;x+=2){
      const slope=304-x*.117-7*Math.sin(x*.012+2);
      if(x>=443&&x<493)continue;
      const travel=t*.93+x*.012;
      for(let i=0;i<3;i++){
        const p=(travel/tau+.333*i)%1;
        const y=slope-58+60*p+2.8*sin(x*.044+t)+.9*cos(x*.18+2*t)+1.6*sin(x*.29+t*.5);
        const a=Math.pow(sin(PI*p),.6)*(.4+.3*cos(x*.08+t*.63));
        pixel(x,y,2,1+(i===1?1:0),"#fffdf3",a);
        pixel(x,y-2,2,2,"#f5f6ff",a*.23);
      }
    }
    for(const f of glints){
      if(f.y>293-f.x*.12) continue;
      const light=Math.pow(.5+.5*cos(t*f.rate*.65+f.p),4);
      const x=f.x+4*sin(t*.63+f.p);
      const a=.23+.61*Math.max(0,1-Math.abs(x-400)/58);
      pixel(x,f.y,1+light*f.l,1,"#fff8e5",a*light);
      if(light>.86&&f.l>5)pixel(x+1,f.y-1,1,3,"#fffce0",a*light);
    }
    flock(t*.75);
  }
  return t=>{
    ctx.clearRect(0,0,560,315);
    if(id==="snow")winter(t);
    else if(id==="mist")lake(t);
    else if(id==="coast")beach(t);
    else frame(t);
  };
}

export default function MovingScene({scene}){
  const ref=useRef(null);
  useEffect(()=>{
    const ctx=ref.current.getContext("2d");
    if(!ctx)return;
    const draw=paint(ctx,scene.id);
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let last=0,time=0,raf;
    function tick(now){
      if(now-last>=50){
        time+=Math.min(120,now-last)*.001;
        last=now;
        draw(time);
      }
      raf=requestAnimationFrame(tick);
    }
    function run(){
      cancelAnimationFrame(raf);
      last=0;
      if(!document.hidden&&!reduced.matches)raf=requestAnimationFrame(tick);
      else ctx.clearRect(0,0,560,315);
    }
    run();
    document.addEventListener("visibilitychange",run);
    reduced.addEventListener("change",run);
    return ()=>{
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange",run);
      reduced.removeEventListener("change",run);
    };
  },[scene.id]);
  return <div className="pixel-view" aria-hidden="true">
    <img key={scene.id} src={scene.url} alt="" draggable={false}/>
    <canvas width="560" height="315" ref={ref}/>
  </div>;
}
