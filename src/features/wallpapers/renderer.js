// uint32le JSON length | metadata | gzipped triangles + delta keys | landscape WebP | optional subject WebP
async function unpack(url,signal){
 const response=await fetch(url,{signal});
 if(!response.ok)throw Error("wallpaper "+response.status);
 const file=await response.arrayBuffer();
 const len=new DataView(file).getUint32(0,true);
 const data=JSON.parse(new TextDecoder().decode(new Uint8Array(file,4,len)));
 const split=4+len+data.zip;
 const stream=new Blob([file.slice(4+len,split)]).stream().pipeThrough(new DecompressionStream("gzip"));
 const bytes=await new Response(stream).arrayBuffer();
 const verts=new Float32Array(bytes,0,data.g/4);
 const motion=new Int16Array(bytes,data.g);
 const stride=data.an*3;
 if(motion.length!==stride*data.framecount)throw Error("Invalid animation");
 for(let j=stride;j<motion.length;j++)motion[j]+=motion[j-stride];
 const plate=file.slice(split,split+data.land);
 const subject=split+data.land<file.byteLength?file.slice(split+data.land):plate;
 return {data,verts,motion,plate,subject};
}

export async function start(view,width,height,id,url,signal){
 const g=view.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'low-power'});
 if(!g)throw Error('WebGL2 unavailable');
 signal.addEventListener('abort',()=>g.getExtension('WEBGL_lose_context')?.loseContext(),{once:true});
 const {data,verts,motion,plate,subject}=await unpack(url,signal);
 const station=id==="station";
 const mirror=station||id==="mist"||id==="coast";
 signal.throwIfAborted();
 view.width=width;view.height=height;
 const shader=(kind,txt)=>{const s=g.createShader(kind);g.shaderSource(s,txt);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));return s};
 const link=(vs,fs)=>{let pg=g.createProgram();g.attachShader(pg,shader(g.VERTEX_SHADER,header+vs));g.attachShader(pg,shader(g.FRAGMENT_SHADER,header+fs));g.linkProgram(pg);if(!g.getProgramParameter(pg,g.LINK_STATUS))throw Error(g.getProgramInfoLog(pg));return pg};
 const header=`#version 300 es
 precision highp float;
 precision highp int;
 uniform float q, time, zoom, train, breeze;
 uniform vec3 camera;
 uniform int m;
 uniform bool reflectMode;
 uniform vec2 size;
 const float PI=3.14159265;
 float sat(float x){return clamp(x,0.,1.);}
 float ss(float a,float b,float v){return smoothstep(a,b,v);}
 float sq(float v){return v*v;}
 float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);
 }
 float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
 }
 vec2 projected(vec3 pos){
   vec3 v=pos-camera;return vec2(836.,545.)+vec2(v.x,-v.z)*(1400.*zoom/v.y);
 }
 `+'\n#define '+id.toUpperCase()+'\n';
 const vs=station?`
 layout(location=0)in vec3 pos;
 layout(location=1)in vec2 uv;
 layout(location=2)in vec3 color;
 layout(location=3)in float path;
 uniform highp isampler2D motion;
 out vec3 world,paint;
 out vec2 coord;
 void main(){
  vec3 p=pos;paint=color;coord=uv;
  if(path>=0.){
    int a=int(path);
    float k=time*12.;int i=int(floor(k))%288;
    vec3 u=vec3(texelFetch(motion,ivec2(a,i),0).xyz);
    vec3 v=vec3(texelFetch(motion,ivec2(a,(i+1)%288),0).xyz);
    p+=mix(u,v,fract(k))/8.;
  }
  if(m==4||m==5)p=vec3(.98801153*(p.x+train)-.154380099*p.y,11500.+.154380099*(p.x+train)+.98801153*p.y,p.z);
  if(m==14){
   float wind=0.64*breeze+.51*sin(6.*q-p.x*.008+p.z*.014)+.17*sin(12.*q-.007*p.x);
   float tip=sat((p.z+330.)/142.);
   p.x+=16.*wind*tip;p.y+=10.*sin(q*4.+p.x*.035)*tip;
   p.z+=3.*wind*tip;
  }
  if(m==13){
    p.x+=7.*sin(24.*q-uv.y*4.)*uv.y*uv.y;p.y+=3.*cos(q*17.-uv.y*2.)*uv.y;
  }
  world=p;
  if(reflectMode)p.z=-3380.-p.z;
  vec3 v=p-camera;
  vec2 point=projected(p)/vec2(836.,470.)-1.;
  gl_Position=vec4(point*vec2(1.,-1.)*v.y,1.001*v.y-200.,v.y);
 }`:`

 layout(location=0)in vec3 pos;
 layout(location=1)in vec2 uv;
 layout(location=2)in vec3 color;
 layout(location=3)in float path;
 uniform highp isampler2D motion;
 out vec3 world,paint;
 out vec2 coord;
 float waterline(){
  #ifdef MIST
   return 752.+13.*sin(q)+1.55*sin(12.*q);
  #else
   return 566.+2.*sin(11.*q);
  #endif
 }
 void main(){
   coord=uv;paint=color;
   vec3 p=pos;
   if(path>=0.){
     int a=int(path);
     float k=time*8.;int i=int(floor(k))%192;
     vec3 u=vec3(texelFetch(motion,ivec2(a,i),0).xyz);
     vec3 v=vec3(texelFetch(motion,ivec2(a,(i+1)%192),0).xyz);
     p+=mix(u,v,fract(k))/8.;
   }
   world=p;
   if(reflectMode){
     float d=m==3?3200.+145.*sin(q):6700.+250.*cos(q);
     p.z=2.*(545.-waterline())*d/1400.-p.z;
   }
   vec3 v=p-camera;
   vec2 point=projected(p)/vec2(836.,470.)-1.;
   gl_Position=vec4(point*vec2(1.,-1.)*v.y,1.001*v.y-200.,v.y);
 }
`;
 const fs=station?`
 in vec3 world,paint;
 in vec2 coord;
 uniform sampler2D sky,characterTex,reflections;
 out vec4 col;
 vec3 seascape(vec2 p){
   float d=max(0.,p.y-545.),ds=sat(d/329.);
   vec2 a=vec2(world.x*.001,world.y*.001);
   float h=a.x+cos(a.y*1.87)*.28;
   vec2 travel=vec2(sin(2.*q),cos(q*3.));
   float mid=noise2(a*vec2(1.25,3.8)+travel*.48);
   float edge=sat((p.y-546.)/28.);
   vec2 k=vec2(h*1.47,a.y*7.57+mid*1.1);
   float wave=0.;
   // Orthogonal long swells with breaking capillary waves.
   wave+=sin(k.y*1.4+k.x*.8-q*15.)*.27;
   wave+=sin(k.y*2.17-k.x*2.+q*22.+mid)*.19;
   wave+=sin(k.y*3.02+k.x*1.08-q*19.)*.12;
   wave+=sin(k.y*4.77-k.x*3.13-q*29.)*.092;
   wave+=(noise2(k*6.+travel*2.)-.5)*.79;
   float w2=noise2(k*vec2(2.8,4.45)+.6*vec2(sin(q*5.),cos(q*6.))+.52*wave);
   float sw=ss(8.,150.,d);
   float displace=wave*edge*(.67+.33*sw);
   vec3 sea=mix(vec3(.62,.804,.85),vec3(.298,.646,.736),ss(.01,.24,ds));
   sea=mix(sea,vec3(.212,.61,.687),ss(.24,.87,ds));
   sea=mix(sea,vec3(.37,.78,.744),ss(.62,1.,ds));
   float littoral=.45*mid+.55*w2;
   sea+=vec3(.13,.091,.10)*(littoral-.57);
   sea+=vec3(.018,.060,.065)*displace;
   float flume=(sin(a.x*1.9+a.y*4.9+1.4*mid-q*10.)+cos(a.x*1.7-a.y*3.9-q*11.))*.5;
   sea+=vec3(.044,.065,.078)*flume*sw;
   float s=ss(.595,.72,displace+.32*w2);
   sea+=vec3(.11,.105,.09)*s*(.6+.75*w2);
   sea+=vec3(.11,.1,.12)*ss(.625,.72,w2+.14*displace)*edge;
   float dist=abs((p.x-217.+24.*(mid-.5)))/(142.+ds*176.);
   float body=exp(-3.*dist*dist);
   float sun=exp(-.53*dist*dist);
   float halo=exp(-dist*dist*.17);
   sea=mix(sea,vec3(.99,.78,.55),.42*sun+.16*halo);
   vec2 off=vec2((w2-.5)*17.+displace*4.,displace*24.+(mid-.45)*17.);
   vec4 ref=texture(reflections,gl_FragCoord.xy/size+off*vec2(.0006,.001)*(.42+ds));
   sea=mix(sea,ref.rgb*vec3(.6,.70,.79)+vec3(.07,.14,.19),sat(ref.a*.72)*(1.-.42*s));
   float spark=ss(.54,.72,displace*.61+w2*.44+.27*body);
   sea+=vec3(.87,.72,.46)*spark*(body*.84+sun*.68+.06);
   sea+=vec3(.91,.73,.42)*ss(.627,.77,displace*.49+w2*.53+.14*sun)*sun;
   sea+=vec3(.29,.17,.12)*body*(.85+.15*cos(q*3.));
   float longWave=sin((p.y-545.)*1.48+sin(a.x*2.+q*4.)*.74-q*16.);
   vec3 haze=mix(vec3(.626,.788,.844), vec3(1.,.833,.654),sun*.82);
   haze+=vec3(.18,.156,.109)*longWave*sun;
   sea=mix(haze,sea,.21+.79*ss(14.,70.,d));
   return sea;
 }
 float closed(float t){
  float f=abs(t-time);
  return 1.-ss(.034,.123,f);
 }
 void main(){
   vec2 p=vec2(gl_FragCoord.x/size.x,1.-gl_FragCoord.y/size.y)*vec2(1672,940);
   vec3 c=paint;float a=1.;
   if(m==1){
    vec2 uv=coord;
    uv.x+=.036*sin(q-.6)*ss(.235,.62,uv.x);
    uv.y+=.008*cos(q+.4)*ss(.34,.7,uv.x);
    c=texture(sky,uv).rgb;
    // Thin, high veils move at a different wind speed.
    float drift=sin(q)*.73;
    vec2 n=uv*vec2(6.2,20.);
    float fr=noise2(n-drift)+.31*noise2(n*2.1-drift*2.1);
    c=mix(c,vec3(.99,.956,.917),.28*ss(.84,1.28,fr)*(1.-ss(.47,.64,uv.x)));
    c+=vec3(.015,.012,.02)*sin(q*2.+uv.x*5.);
   }else if(m==6){
    c=mix(c,vec3(.97,.827,.74),.45*exp(-.000009*sq(p.x-190.)));
    c+=.055*ss(490.,563.,p.y)+.035*(noise2(p*.052)-.5);
   }else if(m==2){
    c=seascape(p);
   }else if(m==3||m==4||m==5){
    float bright=exp(-sq((p.x-235.)/432.));
    if(m==5){
     float u=coord.x+world.x*.002-.0023*train;
     c=mix(vec3(.195,.316,.397),vec3(.52,.696,.751),ss(-280.,60.,world.z));
     float light=sin(p.x*.112-time*6.+.07*p.y);
     c+=vec3(.28,.23,.17)*ss(.83,.88,light);
     c+=vec3(.71,.44,.233)*bright*(.54+.44*ss(.3,.35,cos(u*.85+p.y*.05)));
    }
    c=mix(c,vec3(.753,.78,.847),m==3?.15:.094);
    c+=vec3(.264,.14,.067)*bright;
    c+=vec3(.98,.57,.37)*exp(-sq((p.x-245.)/65.))*.21;
    c+=vec3(.061,.04,.02)*(noise2(world.xz*.015)-.5);
   }else if(m==7||m==8){
    vec2 pixel=coord*vec2(1672.,941.);
    c=texture(characterTex,coord).rgb;
    float x=pixel.x,y=pixel.y;
    if(m==7){
     // Silhouette cut-outs between the painted locks.
     if(x>1367.&&y>430.&&x<1393.)discard;
     if(x>1339.&&y<429.||x<1268.&&y<343.||y<264.){
       bool skyBlue=(c.b>c.r+.06&&c.g>.485&&c.b>.65);
       if(skyBlue|| (c.r>.65&&c.r<c.b&&c.b>.855&&c.g>.68))discard;
       if(x>1473.&&y>406.)discard;
     }
     if(x>1363.&&y>429.&&y<439.&&c.b>c.r+.027)discard;
     if(x>=1268.&&x<=1290.&&y>318.&&y<347.){
      float shut=max(max(max(closed(1.83),closed(5.49)),max(closed(9.44),closed(9.88))),max(max(closed(14.17),closed(18.85)),closed(22.24)));
      float xx=(x-1279.)/10.;
      float curve=(1.-xx*xx);
      float lidY=mix(323.-2.*curve,332.+4.1*curve,shut);
      float band=ss(0.,.6,shut)*(1.-ss(1.,1.15,abs(xx)))*(1.-ss(lidY+7.,lidY+11.,y))*ss(318.,322.,y);
      vec3 skin=mix(vec3(1.,.839,.641),vec3(.899,.614,.495),sat((xx+.75)*.53));
      c=mix(c,skin,band);c=mix(c,vec3(.253,.153,.225),band*(1.-ss(1.,2.,abs(y-lidY))));
     }
    }else{
      if(y>667.&&y<740.&&x<1261.&&c.b>c.r+.16&&c.g>.56)discard;
      if(x>1392.&&c.b>c.r+.24&&c.g>.54)discard;
    }
    float side=ss(.44,.8,c.r)*.10;
    c+=vec3(.072,.032,.005)*(side+.48+.42*sin(q*3.-y*.005));
    c*=1.-.063*(.5+.5*sin(q*2.+y*.006));
   }else if(m==9){c+=vec3(.029,.014,.008)*sin(7.*q+p.x*.035);}
   else if(m==10){c+=.062*(noise2(world.xz*vec2(.12,.018))-.5);}
   else if(m==12){
    float u=coord.x,v=coord.y;
    if(u<.50)discard;
    float rim=pow(abs(u-.75)*4.,2.7);
    float rim2=pow(1.-v,8.);
    float shine=exp(-sq((u-.611-.014*cos(q*8.))/.032)-sq((v-.502)/.15));
    c=vec3(.865,.947,1.);a=.115+.66*rim+.69*rim2+.88*shine;
    if(shine>.18)c=vec3(1.,.98,.803);
    for(int i=0;i<4;i++){
     vec2 z=(coord-vec2(.589+float(i)*.097,.70+.085*sin(float(i)*5.)))*vec2(5.,2.);
     float petal=.157+.045*cos(5.*atan(z.y,z.x)+.67);
     if(length(z)<petal){c=length(z)<.048?vec3(1.,.84,.45):mix(vec3(1.,.538,.464),vec3(1.,.895,.861),length(z)*4.);a=.86;}
    }
    if(v>.958){c=vec3(.98,.92,.761);a=.83;}
   }else if(m==13){
    c=mix(vec3(1.,.857,.635),vec3(.976,.643,.537),coord.y*.7);
    c+=.06*sin(coord.y*9.-7.*q);
    if(abs(coord.x-.5)<.082&&abs(coord.y-.245)<.11)c*=.79;
   }else if(m==14){
    c+=vec3(.15,.076,.04)*(1.-ss(0.,430.,p.x));
    c*=.93+.067*sin(world.x*.017+q*4.);
   }
   col=vec4(c,sat(a));
 }`:`

 in vec3 world,paint;
 in vec2 coord;
 uniform sampler2D sky,characterTex,reflections;
 out vec4 col;
 const vec2 dim=vec2(1672.,941.);
 vec3 cream=vec3(1.,.943,.755);
 float halo(vec2 p,vec2 r){vec2 z=p/r;return exp(-dot(z,z));}
 vec3 base(vec2 p){return texture(sky,clamp(p/dim,0.,1.)).rgb;}
 float line(float d,float w){return 1.-ss(w*.42,w+fwidth(d)*.6,abs(d));}
 float blink(float t){return 1.-ss(.05,.135,abs(time-t));}
 vec3 animal(vec2 p){
   vec3 c=texture(characterTex,coord).rgb;
   float x=p.x,y=p.y;
   #ifdef SUMMER
     if(c.g>c.r*1.08&&c.g>c.b || (c.b>c.r+.06&&c.r<.51))discard;
     if(y<488.&&c.b>c.r&&x<1300.)discard;
     if(x>1378.&&y<605.&&c.g>c.r+.015)discard;
     if(y>755.&&c.b>c.r+.07)discard;
     if(x>1264.&&x<1279.&&y>473.&&y<502.){
       float a=max(max(blink(2.21),blink(7.33)),max(blink(13.1),blink(20.1)));
       vec2 e=(p-vec2(1272,487.))/vec2(6.,11.);
       float stroke=line(e.y-.18*e.x+.36*sq(e.x),.17);
       c=mix(c,mix(vec3(.92,.62,.33),vec3(.236,.147,.083),stroke),a*(1.-ss(.76,1.17,length(e))));
     }
     c*=.975+.04*sin(4.*q+y*.005);
   #else
     if(y<542.&&((c.b>c.r*.77&&c.r<.889)||(c.b>c.g+.036&&c.b>.604)))discard;
     if(y>539.&&y<714.&&c.b>c.r+.035&&c.b>.35)discard;
     if(x>1465.&&y>600.&&y<663.&&c.g>.485)discard;
     c+=vec3(.058,.027,.009)*(.52+.48*sin(3.*q+coord.y*7.));
   #endif
   return c;
 }
 // In perspective the crests get closer together towards the horizon.
 vec3 water(vec3 c,vec2 p,float top,float bottom,float sun,float kind){
   float u=sat((p.y-top)/max(38.,bottom-top));
   float depth=max(27.,p.y-top+27.);
   vec2 a=vec2((p.x-870.)/(depth+65.)*3.8,2960./(depth+17.));
   float o=sin(q*4.+a.x*.35)*.34;
   float w=noise2(vec2(a.x*1.53+cos(2.*q),a.y*1.7+o));
   float n=sin(a.x*.8+a.y*5.3+q*10.)+.64*sin(a.y*9.4-a.x*2.8+q*15.+w)
       +.51*cos(a.y*3.1-a.x*.43-q*8.-o);
   float crest=noise2(vec2(a.x*3.4+w,a.y*5.9+sin(q*3.)*.82))+.14*n;
   float energy=kind==1.?1.42:kind==0.?.86:.63;
   vec2 rip=vec2(n*.48+w*1.3,(w-.5)*3.2+n*.86);
   float fade=ss(.0,.17,u)*(1.-ss(.88,1.,u));
   vec3 body=base(p+rip*energy*fade);
   body+=energy*vec3(.044,.059,.062)*(.44*n+.65*(w-.48));
   float shine=exp(-sq((p.x-sun+21.*n)/(65.+u*175.)));
   float spark=ss(.753,.919,crest+.175*shine);
   body+=vec3(.55,.45,.34)*spark*(.12+shine);
   body+=ss(.89,.955,crest)*vec3(.15,.175,.19)*energy;
   body+=vec3(.118,.067,.024)*shine*(.43+.57*sin(q*3.));
   #if defined(MIST) || defined(COAST)
    vec2 uv=gl_FragCoord.xy/size+vec2(n*4.,n*2.5+sin(5.*q+a.x)*1.7)/dim;
    vec4 ref=texture(reflections,uv);
    body=mix(body,ref.rgb,.49*ref.a*(1.-.44*spark));
   #endif
   return mix(c,body,.31+.69*fade);
 }
 #ifdef SUMMER
 vec3 landscape(vec2 p){
   float x=p.x,y=p.y;
   vec3 c=base(p);
   float top=618.-x*.025-21.*ss(860.,1040.,x);
   float bank=1009.-x*.225-.000078*x*x;
   if(y>top-7.&&y<bank+27.&&x<1536.){
     float river=ss(top-7.,top+11.,y)*(1.-ss(bank-50.,bank+35.,y));
     river*=ss(-.045,.118,c.b-c.r)*ss(-.02,.08,c.g-c.r);
     vec3 wet=water(c,p,top,bank+30.,518.,0.);
     vec2 eddy=(p-vec2(143.,819.))/vec2(167.,22.);
     float l=length(eddy);
     wet+=vec3(.237,.248,.209)*ss(.8,1.,sin(l*15.-q*13.+cos(x*.1)))*ss(.77,1.,l)*(1.-ss(1.,1.64,l));
     c=mix(c,wet,river);
   }
   float clouds=noise2(vec2(x*.0035+sin(q*2.),y*.004+cos(q))*1.3);
   float shadow=ss(327.,700.,y)*ss(.33,.73,clouds);
   c*=1.-.117*shadow;
   if(y<355.&&c.b>c.r+.04)c+=vec3(.076,.069,.054)*ss(.51,.72,noise2(vec2(.002*x-sin(q)*.82,.017*y)))*(1.-ss(200.,335.,y));
   if(x>690.&&y<355.&&c.g>c.r*1.08&&c.g>c.b)c+=vec3(.123,.126,.036)*ss(.5,.85,noise2(p*.047+vec2(5.*sin(2.*q),2.*sin(3.*q))));
   c*=1.-.53*halo(p-vec2(1462,785),vec2(157,27));
   c+=vec3(.123,.1,.046)*halo(p-vec2(641,195),vec2(537,410))*(.67+.29*cos(q*2.));
   return c;
 }
 #elif defined(COAST)
 vec3 landscape(vec2 p){
   float x=p.x,y=p.y;
   vec3 c=base(p);
   if(y>539.){
    float shore=920.-.161*x+4.*sin(.015*x-.7)+2.*sin(.04*x);
    float travel=6.*q+.003*x;
    float beach=shore+16.*sin(travel)+4.*sin(2.*travel+.62)+2.*sin(.047*x+q*7.);
    float mask=1.-ss(beach-4.,beach+4.,y);
    float wet=ss(shore-32.,shore-12.,y)*(1.-ss(shore+23.,shore+38.,y));
    vec3 sea=water(c,p,539.,shore+12.,1091.,1.);
    float noise=noise2(p*vec2(.035,.092)+vec2(1.2*sin(q*3.),1.5*cos(q*6.)));
    float tide=y-beach+5.*noise;
    vec3 sand=base(vec2(x,max(shore+25.,y)));
    sand=mix(sand,vec3(.9,.636,.586),wet*.45);
    c=mix(c,sand,wet);
    if(y>shore-39.)sea=mix(sea,vec3(.726,.753,.804),ss(shore-39.,shore+5.,y)*.31);
    c=mix(c,sea,mask);
    float foam=line(tide,4.+6.*noise);
    for(int i=0;i<3;i++){
     float k=fract(q*3./PI+float(i)/3.-.00037*x);
     float foamY=shore-(1.-k)*(shore-568.)+6.*sin(.019*x+float(i)+q*2.);
     foam+=line(y-foamY+8.*noise,2.8+4.*noise)*sq(sin(k*PI))*(.27+.42*noise);
    }
    c=mix(c,vec3(1.,.956,.906),sat(foam*(.48+.55*noise)));
    c*=1.-.34*halo(p-vec2(1495.,837.),vec2(165.,23.));
    c*=1.-.19*halo(p-vec2(1670.,868.),vec2(143.,24.));
   }
   float shaft=exp(-sq((x-1123.)/229.));
   c+=vec3(.154,.082,.034)*shaft*exp(-sq((y-541.)/149.))*(.6+.4*cos(3.*q));
   return c;
 }
 #elif defined(MIST)
 vec3 landscape(vec2 p){
  float x=p.x,y=p.y;
  vec3 c=base(p);
  float shore=594.+47.*ss(1110.,1210.,x);
  if(y>shore){
   c=water(c,p,shore,997.,1070.,2.);
   float cx=1022.+136.*cos(q),cy=752.+13.*sin(q)+1.55*sin(12.*q);
   for(int i=0;i<4;i++){
    float phase=fract(time/4.+float(i)*.25);
    vec2 a=(p-vec2(cx+30.*phase*sin(q),cy))/vec2(1.,.18);
    float l=length(a)-(41.+122.*phase);
    c+=vec3(.29,.223,.134)*line(l,3.1)*(1.-phase)*ss(0.,.19,phase)*(.72+.26*sin(a.x*.064));
    c-=vec3(.06,.07,.075)*line(l+7.,4.)*(1.-phase)*ss(0.,.18,phase);
   }
   c*=1.-.28*halo(p-vec2(cx,cy),vec2(54,6));
  }
  float fog=noise2(vec2(.004*x-1.22*sin(q),y*.021+.33*sin(q*3.)))+.33*noise2(vec2(x*.006+sin(2.*q),y*.031));
  float z=ss(.24,.93,fog)*(1.-ss(955.,1210.,x));
  c=mix(c,vec3(.959,.924,.836),.48*z*(exp(-sq((y-576.)/58.))+.53*exp(-sq((y-375.)/64.))));
  float ray=(x-1086.+.67*y)+37.*sin(q*2.);
  c+=vec3(.098,.076,.048)*exp(-sq(ray/230.))*(.77+.23*cos(ray*.035))*(.67+.32*sin(2.*q));
  return c;
 }
 #else
 vec3 landscape(vec2 p){
   vec3 c=base(p);float x=p.x,y=p.y;
   float glow=.78+.13*sin(q*9.)+.055*sin(q*23.)+.046*cos(q*43.);
   float lamp=halo(p-vec2(1044.,630.),vec2(105.,128.));
   c+=vec3(.54,.267,.068)*glow*lamp;
   c+=vec3(.562,.245,.084)*glow*halo(p-vec2(959.,786.),vec2(153.,46.));
   c+=vec3(.26,.123,.039)*halo(p-vec2(1281.,599.),vec2(206.,147.))*(.61+.27*sin(q*7.)+.086*cos(q*14.));
   c+=vec3(.062,.076,.125)*halo(p-vec2(1124.,189.),vec2(153.,120.))*(.67+.29*cos(q*2.));
   if(y<305.&&y>30.){
    float k=(300.-y)/270.;
    float smoke=noise2(vec2(x*.031+sin(q*4.),y*.027-2.1*cos(q*3.)));
    float plume=x-1347.+77.*k+sin(12.*k-q*4.)*24.*k;
    float heat=exp(-sq(plume/(8.+51.*k)));
    float falloff=ss(.023,.08,k)*(1.-ss(.18,.94,k));
    c=mix(c,vec3(.808,.826,.904),heat*falloff*(.14+.22*smoke+.09*sin(23.*k-8.*q)));
   }
   if(y<334.){
    vec2 s=p/vec2(84.,68.),cell=floor(s);
    vec2 corner=vec2(hash(cell),hash(cell+12.7));
    float k=.5+.5*cos(q*float(2+int(corner.x*4.))+corner.y*24.);
    vec2 u=(fract(s)-corner*.75-.125)*vec2(84,68);
    c+=vec3(.888,.934,.97)*k*(1.-ss(.07,.22,length(u)*.13))*.71;
    if(k>.94)c+=vec3(.46,.47,.41)*exp(-abs(u.x*u.y)*2.)*exp(-dot(u,u)*.018)*ss(.94,.99,k);
    float phase=sat((time-7.5)/1.48);
    vec2 p2=p-vec2(970.-481.*phase,54.+198.*phase);
    c+=vec3(.88,.952,1.)*sq(sin(phase*PI))*line(p2.y+p2.x*.412,1.6)*ss(-4.,2.,p2.x)*exp(-max(0.,p2.x)/82.);
   }
   return c;
 }
 #endif
 void main(){
   vec2 p=coord*dim;
   vec3 c=paint;
   if(m==1)c=landscape(p);
   if(m==2)c=animal(p);
   if(m==6)c=vec3(1.,.883+.06*sin(q*13.),.542);
   col=vec4(c,1.);
 }
`;

const vPost=`out vec2 st;
void main(){st=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(st*2.-1.,0.,1.);}`;
 const fPost=station?`in vec2 st;
 uniform sampler2D source;
 out vec4 col;
 vec2 px=vec2(1672,940);
 vec3 blur(vec2 uv){
   vec3 z=vec3(0.);
   for(int k=0;k<8;k++){
    float f=float(k)*2.4;
    z+=texture(source,uv+vec2(cos(f),sin(f))*2.15/px).rgb;
   }
   return z/8.;
 }
 float bird(vec2 p,float t,float s,float id){
  float progress=fract(t);
  vec2 pos=vec2(-148.+progress*1960.,299.+sin(6.*progress+id*.2)*76.+id*29.-progress*120.);
  vec2 u=(p-pos)/s;
  if(abs(u.x)>30.||abs(u.y)>25.)return 0.;
  float flap=sin(133.*progress-id+sin(progress*35.)*2.)*(.44+.56*sin(progress*16.+id));
  float x=abs(u.x/27.);
  float arc=sin(x*PI)*(-6.+2.*flap)+x*(flap*15.-2.)+u.x*.18*cos(progress*23.);
  return 1.-ss(1.65*(1.-x),1.1+1.65*(1.-x),abs(u.y-arc)+max(0.,x-1.)*31.);
 }
 void main(){
  vec2 p=px*vec2(st.x,1.-st.y);
  vec3 c=texture(source,st).rgb;
  float near=ss(836.,976.,p.y);
  if(near>.0)c=mix(c,blur(st),near*.78);
  float ph=.55+.45*sin(3.*q-1.7);
  vec2 sun=projected(vec3(-.442*140000.,140000.,.051*140000.));
  vec2 delta=p-sun;
  float dr=length(delta);
  float sunlit=(.65+.31*ph)*exp(-dr/324.);
  float beams=pow(.5+.5*cos(atan(delta.y,delta.x)*21.+q+sin(atan(delta.y,delta.x)*11.)),5.);
  c+=vec3(.24,.126,.05)*sunlit*(1.+beams*.37)*ss(62.,240.,dr);
  c+=vec3(.14,.078,.014)*exp(-sq(dr/121.));
  // large lens ghosts in the sun's optical axis
  vec2 axis=(px*.5-sun);
  c+=vec3(.14,.062,.006)*exp(-sq(length(delta-axis*.39)/31.))*(.12+.7*ph);
  c+=vec3(.026,.04,.04)*(1.-ss(83.,97.,length(delta-axis*1.23)))*ph;
  if(p.x<1210.&&p.y<458.&&p.y>95.){
   float a=bird(p,time/24.+.066,.73,0.)+bird(p,time/24.+.022,.45,1.)+bird(p,time/24.+.001,.32,2.);
   c=mix(c,vec3(1.,.977,.906),sat(a)*.92*(1.-ss(989.,1208.,p.x))*ss(0.,100.,p.x));
  }
  // A handful of sunlit floating seeds.
  for(int j=0;j<22;j++){
   float f=float(j);
   float t=fract(time*(1.+mod(f,3.))/24.+hash(vec2(f,5.)));
   vec2 seed=vec2(hash(vec2(3.,f))*1992.-426.+440.*t,495.+hash(vec2(9.,f))*551.-139.*t-29.*sin(t*10.+f));
   float d=length(p-seed),k=1.2+2.*hash(vec2(f,3.));
   if(d<19.) c+=vec3(1.,.839,.608)*(.16*exp(-sq(d/(3.3*k)))+.67*(1.-ss(k*.42,k,d)))*sq(sin(t*PI));
  }
  c=pow(max(vec3(0.),c),vec3(1.016,1.012,1.022));
  c=mix(c,c*vec3(.962,.945,.986),ss(.29,.75,length(st-.5)));
  c+=(hash(floor(st*size))-.5)*.014;
  col=vec4(c,1.);
 }`:`
in vec2 st;
 uniform sampler2D source;
 out vec4 col;
 vec2 px=vec2(1672,940);
 vec3 blur(vec2 uv){
   vec3 z=vec3(0.);
   for(int k=0;k<8;k++){
    float f=float(k)*2.4;
    z+=texture(source,uv+vec2(cos(f),sin(f))*2.15/px).rgb;
   }
   return z/8.;
 }
 float bird(vec2 p,float t,float s,float id){
  float progress=fract(t);
  vec2 pos=vec2(-148.+progress*1960.,299.+sin(6.*progress+id*.2)*76.+id*29.-progress*120.);
  vec2 u=(p-pos)/s;
  if(abs(u.x)>30.||abs(u.y)>25.)return 0.;
  float flap=sin(133.*progress-id+sin(progress*35.)*2.)*(.44+.56*sin(progress*16.+id));
  float x=abs(u.x/27.);
  float arc=sin(x*PI)*(-6.+2.*flap)+x*(flap*15.-2.)+u.x*.18*cos(progress*23.);
  return 1.-ss(1.65*(1.-x),1.1+1.65*(1.-x),abs(u.y-arc)+max(0.,x-1.)*31.);
 }
#ifdef SNOW
 float snowLayer(vec2 p,float space,float speed,float radius,float seed){
   float t=time/24.;
   vec2 uv=(p-vec2(45.*sin(q*2.+seed)+23.*cos(q*5.+seed),speed*space*t))/space;
   uv.x+=.23*sin(uv.y*.5+speed*.5*t+q*3.);
   vec2 ix=floor(uv);ix.y=mod(ix.y,speed);
   float h=hash(ix+seed);
   vec2 off=.5+vec2(.27*sin(h*41.+q*3.),.29*cos(h*112.+q));
   float d=length((fract(uv)-off)*space);
   float r=radius*(.5+.8*h);
   return (1.-ss(.18*r,r+1.,d))*(.4+.6*h)*(.82+.18*cos(6.*q+h*23.));
 }
#endif
#ifdef SUMMER
 float flutter(vec2 p,float s){
   if(length(p)>22.)return 0.;
   float a=sin(q*11.+s)*.7;
   p=mat2(cos(a),sin(a),-sin(a),cos(a))*p;
   p.x=abs(p.x)/(.23+.77*abs(sin(q*73.+s)));
   return 1.-ss(.75,1.15,min(length((p-vec2(5.,-3.))/vec2(5.,6.)),length((p-vec2(3.,3.))/vec2(3.,3.))));
 }
#endif
 void main(){
  vec2 p=px*vec2(st.x,1.-st.y);
  vec3 c=texture(source,st).rgb;
  #ifdef SNOW
   float flakes=.63*snowLayer(p,59.,22.,1.55,1.)+.82*snowLayer(p,103.,16.,2.45,4.)+.38*snowLayer(p,218.,12.,6.8,2.);
   c=mix(c,vec3(.94,.98,1.),sat(flakes));
  #else
   #ifdef SUMMER
    float a=flutter(p-vec2(1100.+127.*sin(2.*q),485.+64.*cos(3.*q)+13.*sin(13.*q)),0.);
    a+=flutter((p-vec2(898.+82.*cos(3.*q),705.+34.*sin(4.*q)+14.*cos(11.*q)))*1.35,2.);
    c=mix(c,vec3(1.,.98,.78),sat(a)*.94);
   #else
    #ifdef MIST
     float flight=bird(p+vec2(0.,79.),time/24.+.52,.34,0.)+bird(p+vec2(0.,79.),time/24.+.488,.27,1.);
     c=mix(c,vec3(.17,.27,.34),sat(flight)*.69);
    #else
     float flight=bird(p,time/24.+.22,.62,0.)+bird(p,time/24.+.189,.39,1.)+bird(p,time/24.+.154,.33,2.);
     c=mix(c,vec3(1.,.99,.92),sat(flight)*.96);
    #endif
   #endif
   for(int j=0;j<13;j++){
    float f=float(j);
    float t=fract(time*(1.+mod(f,3.))/24.+hash(vec2(f,5.)));
    vec2 seed=vec2(hash(vec2(3.,f))*1992.-426.+440.*t,495.+hash(vec2(9.,f))*551.-139.*t-29.*sin(t*10.+f));
    float d=length(p-seed),k=1.2+2.*hash(vec2(f,3.));
    if(d<17.) c+=vec3(1.,.9,.62)*(.12*exp(-sq(d/(3.3*k)))+.57*(1.-ss(k*.42,k,d)))*sq(sin(t*PI));
   }
  #endif
  c=mix(c,c*vec3(.95,.947,.984),ss(.29,.75,length(st-.5)));
  col=vec4(c,1.);
 }
`;
 const main=link(vs,fs),post=link(vPost,fPost);
 const vao=g.createVertexArray();g.bindVertexArray(vao);
 const buffer=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,buffer);
 g.bufferData(g.ARRAY_BUFFER,verts,g.STATIC_DRAW);
 [3,2,3,1].forEach((n,i)=>{g.enableVertexAttribArray(i);g.vertexAttribPointer(i,n,g.FLOAT,false,36,[0,12,20,32][i])});
 const T=g.TEXTURE_2D;
 function tex(unit,linear=true){
  let t=g.createTexture();g.activeTexture(g.TEXTURE0+unit);g.bindTexture(T,t);
  g.texParameteri(T,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(T,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);
  for(let k of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(T,k,linear?g.LINEAR:g.NEAREST);
  return t
 }
 async function image(file,unit){
  const img=await createImageBitmap(new Blob([file],{type:'image/webp'}));
  try {signal.throwIfAborted();tex(unit);g.texImage2D(T,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,img)} finally {img.close()}
 }
 await image(subject,0);await image(plate,1);
 tex(2,false);g.pixelStorei(g.UNPACK_ALIGNMENT,1);
 g.texImage2D(T,0,g.RGB16I,data.an,data.framecount,0,g.RGB_INTEGER,g.SHORT,motion);
 const F=g.FRAMEBUFFER,R=g.RENDERBUFFER;
 function target(unit,samples=0){
  const f=g.createFramebuffer();g.bindFramebuffer(F,f);
  function rb(format,to){
   let r=g.createRenderbuffer();g.bindRenderbuffer(R,r);
   g.renderbufferStorageMultisample(R,samples,format,width,height);g.framebufferRenderbuffer(F,to,R,r)
  }
  let t;
  if(samples)rb(g.RGBA8,g.COLOR_ATTACHMENT0);
  else {t=tex(unit);g.texImage2D(T,0,g.RGBA8,width,height,0,g.RGBA,g.UNSIGNED_BYTE,null);g.framebufferTexture2D(F,g.COLOR_ATTACHMENT0,T,t,0)}
  if(unit!==4)rb(g.DEPTH_COMPONENT24,g.DEPTH_ATTACHMENT);
  if(g.checkFramebufferStatus(F)!==g.FRAMEBUFFER_COMPLETE)throw Error('incomplete target');
  return {f,t}
 }
 const mirrored=mirror?target(3):null,resolved=target(4),frame=target(-1,Math.min(2,g.getParameter(g.MAX_SAMPLES)));
 const locations=new Map([[main,new Map()],[post,new Map()]]);
 const uniform=(pg,n)=>{const cache=locations.get(pg);if(!cache.has(n))cache.set(n,g.getUniformLocation(pg,n));return cache.get(n)};
 const integer=(pg,n,val)=>g.uniform1i(uniform(pg,n),val);
 const set=(pg,n,val)=>g.uniform1f(uniform(pg,n),val);
 g.useProgram(main);['characterTex','sky','motion','reflections'].forEach((n,i)=>integer(main,n,i));
 g.useProgram(post);integer(post,'source',4);g.viewport(0,0,width,height);
 function pass(pg,t){
  const q=t/24*Math.PI*2,{sin,cos}=Math;
  g.useProgram(pg);
  set(pg,'q',q);set(pg,'time',t);
  g.uniform2f(uniform(pg,'size'),width,height);
  set(pg,'breeze',.48*sin(4*q-1.2)+.32*sin(7*q+.1)+.14*sin(13*q)+.18*cos(q)+.25*sin(q*2));
  if(!station){
    set(pg,'zoom',1.033-.016*cos(q));
    g.uniform3f(uniform(pg,'camera'),12*sin(q)+5*sin(2*q+.4),12*cos(q-.3),3*sin(2*q-.6)+2.4*sin(q));
    return;
  }
  set(pg,'zoom',1.022-.013*cos(q));
  g.uniform3f(uniform(pg,'camera'),24*sin(q)+4*sin(2*q+.4),14*cos(q-.3),4*sin(2*q-.6)+3.5*sin(q));
  set(pg,'train',t<16?-16100+2350*t:-16100);
 }
 const locM=uniform(main,'m');
 function draw(m,j,n){g.uniform1i(locM,m);g.drawArrays(g.TRIANGLES,j,n)}
 function paint(time){
  const t=(time%24+24)%24;
  g.bindVertexArray(vao);g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);
  pass(main,t);
  if(mirror){
  g.activeTexture(g.TEXTURE3);g.bindTexture(T,null);g.bindFramebuffer(F,mirrored.f);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  integer(main,'reflectMode',1);
  for(let v of data.draws)if(v[0]>=3&&v[0]<=5)draw(...v);
  g.bindTexture(T,mirrored.t);
  }
  g.bindFramebuffer(F,frame.f);g.clearColor(.64,.79,.94,1);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);
  integer(main,'reflectMode',0);
  for(let v of data.draws){
   if(v[0]===12){g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA)}
   draw(...v)
  }
  g.disable(g.BLEND);g.disable(g.DEPTH_TEST);
  g.bindFramebuffer(g.DRAW_FRAMEBUFFER,resolved.f);g.bindFramebuffer(g.READ_FRAMEBUFFER,frame.f);
  g.blitFramebuffer(0,0,width,height,0,0,width,height,g.COLOR_BUFFER_BIT,g.NEAREST);
  g.bindFramebuffer(F,null);g.bindVertexArray(null);pass(post,t);g.drawArrays(g.TRIANGLES,0,3);
 }
 paint(0);
 let err=g.getError();if(err)throw Error('WebGL '+err);
 return paint;
}
