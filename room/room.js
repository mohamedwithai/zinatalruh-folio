// Open the room: Noor Fareed's living room rebuilt as a live 3D model.
// Plain WebGL 2, no library. The light was calculated beforehand and stored in the l-*.webp maps
// and in the meshes; this file only mixes it, colours the surfaces and moves the camera.
// Room units are metres: x along the window wall, y towards the window, z up.
window.Room3D = (() => {
'use strict';
const BASE = new URL('.', document.currentScript.src).href;
const LAYERS = ['slab','floor','join','furn','wall','light','ceil','mep','out','cut'];

// ---------------------------------------------------------------- looks
// slot: [dark colour, light colour, pattern picture, size of one repeat (m) across and along, roughness, metal, contrast, shine, special, special size]
// special: 1 flutes, 2 chequered floor, 3 boards, 4 tile joints
const PIC = { none:-1, wood:0, lime:1, stone:2, marble:3, linen:4, loop:5, hide:6, cast:7 }, RELIEF = { none:0, wood:.08, lime:.35, stone:.1, marble:0, linen:.34, loop:.7, hide:.6, cast:.8 };
const base = {
  wall:['#c5bab0','#ddd4cc','lime',2.6,1.7,.8,0,1,.3], ceil:['#d4cbc4','#d4cbc4','none',1,1,.9,0,0,.2], wood:['#ab927d','#d4bfa8','wood',1.7,.85,.42,0,1,.5],
  stone:['#c1bebd','#d2d1d1','stone',3,3,.2,0,1,.9], carpet:['#a69b8f','#d3cbc3','loop',.62,.62,.95,0,1,.1], rug:['#ad998f','#ddc8be','loop',.5,.5,.95,0,1,.1],
  marble:['#8d857c','#c9c1b6','marble',1.7,1.7,.22,0,1,.9], dark:['#1d1815','#32291f','wood',.8,.4,.38,0,1,.7], fabric:['#bcb0a0','#d9cfc1','linen',.3,.3,.9,0,.8,.15],
  leather:['#a3876b','#caaf90','hide',.34,.34,.46,0,.7,.6], metal:['#7d5f3d','#a07c4b','none',1,1,.28,1,0,1], frame:['#6a6058','#6a6058','none',1,1,.4,.4,0,.8],
  drape:['#c0b3a4','#e2d6c7','linen',.34,.34,.92,0,.8,.1], sheer:['#f3efe8','#f3efe8','none',1,1,1,0,0,0], ceramic:['#ffffff','#ffffff','none',1,1,.35,0,0,.6], leaf:['#ffffff','#ffffff','none',1,1,.5,0,0,.4],
  bark:['#ffffff','#ffffff','none',1,1,.8,0,0,.2], art:['#ffffff','#ffffff','none',1,1,.7,0,0,.2], paint:['#ffffff','#ffffff','none',1,1,.6,0,0,.3], shade:['#fff1dc','#fff1dc','none',1,1,.9,0,0,0],
  accent:['#4a3a31','#6a5647','linen',.3,.3,.9,0,.8,.2], accent2:['#7c431f','#a4602f','linen',.3,.3,.8,0,.6,.3], concrete:['#8b8985','#b7b4ae','cast',2.4,2.4,.85,0,1,.3], board:['#e9e5de','#e9e5de','none',1,1,.9,0,0,.1],
  duct:['#aeb5bc','#c9ced3','none',1,1,.36,.75,0,1], throw:['#75665a','#a5927e','linen',.42,.42,.95,0,1,.1], tabletop:['#46382f','#6f5c4d','wood',1.9,.9,.3,0,1,.8], white:['#ffffff','#ffffff','none',1,1,.7,0,0,.3],
  terrace:['#cfc9bf','#e2ddd4','stone',3,3,.25,0,1,.8], water:['#2f9ea3','#6fd0cc','none',1,1,.03,0,0,1], led:['#ffffff','#ffffff','none',1,1,1,0,0,0], globe:['#ffffff','#ffffff','none',1,1,.02,0,0,1], glass:['#ffffff','#ffffff','none',1,1,.02,0,0,1], lawn:['#5b7a35','#7d9a4a','none',1,1,1,0,0,0]
};
const over = (o) => { const r = { ...base }; for (const k in o) r[k] = o[k]; return r; };
const C = (a, b) => ['cast', a, b];
const LOOKS = {
  original: { gi:1, slots: base },
  majlis: { gi:.94, slots: over({
    wall:['#c3a883','#e0cba8','lime',2.6,1.7,.8,0,1,.3], wood:['#4b301f','#805a3b','wood',1.7,.85,.36,0,1,.6], stone:['#d2bf9f','#e9dcc3','stone',3,3,.2,0,1,.9], carpet:['#592c27','#87503f','loop',.62,.62,.95,0,1,.1], rug:['#6d3a30','#bd9a72','loop',.7,.7,.95,0,1.2,.1],
    marble:['#cdb995','#f0e6d2','marble',1.7,1.7,.2,0,1,.9], fabric:['#cbb48f','#ead9bb','linen',.3,.3,.9,0,.8,.15], leather:['#6b3a22','#96603c','hide',.34,.34,.42,0,.7,.6], metal:['#b98835','#d9ad58','none',1,1,.2,1,0,1], drape:['#8c5542','#ad735b','linen',.34,.34,.92,0,.8,.1],
    accent:['#5c1d1a','#8f3b31','linen',.3,.3,.85,0,.8,.2], accent2:['#b7842f','#dbb060','linen',.3,.3,.7,0,.6,.4], throw:['#5c2b27','#8a473e','linen',.42,.42,.95,0,1,.1], tabletop:['#3c2417','#6b452b','wood',1.9,.9,.24,0,1,.8], dark:['#2a1a11','#46301f','wood',.8,.4,.34,0,1,.7] }) },
  deco: { gi:.70, gain:1.04, slots: over({
    wall:['#0f3029','#1b483b','none',1,1,.24,0,0,1,1,.15], ceil:['#efe7d8','#efe7d8','none',1,1,.9,0,0,.2], wood:['#2a1a12','#5a3a27','wood',1.7,.85,.18,0,1,.9], stone:['#17130f','#efe6d4','marble',2.2,2.2,.1,0,1,1,2,.92], carpet:['#17333a','#274b52','loop',.62,.62,.95,0,1,.1], rug:['#bba676','#e6d7b2','loop',.5,.5,.95,0,1,.1],
    marble:['#12100e','#d4b06a','marble',1.7,1.7,.1,0,1,1], fabric:['#183a44','#2f5c66','linen',.3,.3,.62,0,.5,.7], leather:['#d3c3a2','#ece0c6','hide',.34,.34,.4,0,.6,.6], metal:['#c0923c','#e2ba66','none',1,1,.14,1,0,1], frame:['#8a6a34','#8a6a34','none',1,1,.3,.9,0,1], drape:['#927a4e','#bba473','linen',.34,.34,.7,0,.7,.4],
    accent:['#b0832f','#d8ae5c','linen',.3,.3,.6,0,.5,.6], accent2:['#e3d6bb','#f3ead6','linen',.3,.3,.7,0,.5,.4], throw:['#16343b','#2b5157','linen',.42,.42,.7,0,.8,.5], tabletop:['#100e0c','#cdb27c','marble',2.4,2.4,.08,0,1,1], dark:['#15100c','#2a2018','wood',.8,.4,.2,0,1,.9] }) },
  seventies: { gi:.82, slots: over({
    wall:['#5f402a','#936b4a','wood',2.2,1.1,.4,0,1,.5,3,.42], ceil:['#efe2cf','#efe2cf','none',1,1,.9,0,0,.2], wood:['#51331f','#84593a','wood',1.7,.85,.36,0,1,.6], stone:['#96603f','#ba8560','stone',2,2,.42,0,1,.6,4,.4], carpet:['#94805c','#cbb78f','loop',.95,.95,.95,0,1.3,.1], rug:['#a75f38','#cf946a','loop',.9,.9,.95,0,1.2,.1],
    marble:['#5a4436','#b0927a','marble',1.7,1.7,.25,0,1,.9], fabric:['#a1542a','#cf8850','linen',.3,.3,.9,0,.6,.15,1,.034], leather:['#4d2f1b','#7b5131','hide',.34,.34,.42,0,.7,.6], metal:['#cfd0d2','#e4e5e6','none',1,1,.1,1,0,1], drape:['#b48a4c','#d8b57c','linen',.34,.34,.92,0,.8,.1],
    accent:['#d29a25','#edbd4e','linen',.3,.3,.9,0,.6,.2], accent2:['#5a3216','#80502a','linen',.3,.3,.9,0,.6,.2], throw:['#6b3d20','#9c6238','linen',.42,.42,.95,0,1,.1,1,.034], tabletop:['#3a2415','#6a4427','wood',1.9,.9,.2,0,1,.8] }) },
  noir: { gi:.62, gain:1.32, slots: over({
    wall:['#262321','#45413e','wood',2.2,1.1,.36,0,1,.7,3,.6], ceil:['#343336','#343336','none',1,1,.12,0,0,1], wood:['#1a1816','#3c3632','wood',1.7,.85,.26,0,1,.8], stone:['#0d0d0f','#dedad5','marble',2.6,2.6,.08,0,1,1], carpet:['#35353a','#5b5b63','loop',.62,.62,.95,0,1,.1], rug:['#2b2b30','#4c4c54','loop',.5,.5,.95,0,1,.1],
    marble:['#0f0f11','#f1eeea','marble',1.7,1.7,.08,0,1,1], fabric:['#404046','#6c6c75','linen',.3,.3,.66,0,.6,.6], leather:['#5c0d13','#8c1a22','hide',.34,.34,.32,0,.6,.9], metal:['#a3a4a8','#c4c5c9','none',1,1,.16,1,0,1], frame:['#141416','#141416','none',1,1,.3,.6,0,.9], drape:['#37373c','#5a5a62','linen',.34,.34,.8,0,.8,.3],
    accent:['#650e15','#96202a','linen',.3,.3,.7,0,.5,.5], accent2:['#c7c2bb','#e4e0da','linen',.3,.3,.8,0,.5,.3], throw:['#1b1b1f','#38383e','linen',.42,.42,.8,0,.8,.4], tabletop:['#0c0c0e','#d9d5cf','marble',2.4,2.4,.06,0,1,1], dark:['#0b0a0a','#1c1918','wood',.8,.4,.3,0,1,.8] }) },
  shell: { gi:.9, gain:1.22, bare:1, slots: over({
    wall:['#8f8d88','#b8b5af','cast',2.4,2.4,.92,0,1,.2], ceil:['#93918d','#b3b0ab','cast',3,3,.95,0,1,.1], wood:['#85827d','#a9a6a0','cast',2,2,.95,0,1,.1], stone:['#817f7a','#a5a29c','cast',3.4,3.4,.8,0,1,.3], carpet:['#7b7974','#9e9b95','cast',3,3,.85,0,1,.2], rug:['#817f7a','#a5a29c','cast',3.4,3.4,.8,0,1,.3], marble:['#85827d','#a9a6a0','cast',2,2,.95,0,1,.1] }) }
};

// ---------------------------------------------------------------- hours
// sky, high sun, low sun, ceiling lights, chandelier, lamps: how strong and what colour each stored light is
const HOURS = [
  { sky:[1.0,.965,.93], sun:[.0,.0,.0], low:[.0,.0,.0], arch:[.50,.44,.36], chan:[.26,.21,.16], lamp:[.36,.29,.22], top:[.10,.36,1.0], hor:[.60,.88,1.14], sunc:[.62,.58,.48], dir:[-.45,.35,.82], amb:[.25,.28,.31], expo:1.45, glow:1.0 },
  { sky:[1.12,1.10,1.10], sun:[1.75,1.62,1.42], low:[.0,.0,.0], arch:[.25,.21,.17], chan:[.06,.05,.04], lamp:[.08,.06,.05], top:[.12,.42,1.15], hor:[.66,.92,1.16], sunc:[1.7,1.6,1.4], dir:[.32,.60,.73], amb:[.34,.39,.45], expo:.98, glow:.6 },
  { sky:[.50,.40,.42], sun:[.0,.0,.0], low:[2.6,1.32,.52], arch:[.66,.50,.34], chan:[.34,.24,.15], lamp:[.44,.31,.19], top:[.22,.27,.50], hor:[1.35,.66,.32], sunc:[2.1,1.0,.42], dir:[.76,.60,.26], amb:[.46,.38,.42], expo:1.0, glow:1.1 },
  { sky:[.018,.028,.055], sun:[.0,.0,.0], low:[.0,.0,.0], arch:[.60,.44,.29], chan:[.62,.44,.28], lamp:[.66,.46,.28], top:[.003,.007,.022], hor:[.024,.032,.062], sunc:[.02,.027,.05], dir:[-.3,.5,.8], amb:[.010,.016,.032], expo:1.75, glow:1.35 }
];

// ---------------------------------------------------------------- cameras
const F0 = 1352.8, PIC_W = 2000, PIC_H = 1129, PIC_CX = 1000, PIC_CY = 630;   // measured from the original picture
const rad = Math.PI / 180;
const VIEWS = {
  picture:{ eye:[0,0,.76], yaw:31.09, pitch:0, picture:1, turn:[16,16,5,9] },
  pit:    { eye:[-2.05,-1.35,2.05], look:[-2.0,5.3,-.35], half:[.60,.44], turn:[24,24,8,8] },
  sofa:   { eye:[.30,1.15,1.05], look:[-2.75,5.35,-.12], half:[.74,.50], turn:[16,20,8,10] },
  dining: { eye:[-3.7,1.9,1.42], look:[-7.5,5.3,1.62], half:[.62,.52], turn:[14,18,10,8] },
  window: { eye:[-6.1,-1.0,1.55], look:[-2.6,7.0,.62], half:[.82,.60], turn:[20,18,8,8] },
  model:  { at:[-4.2,3.3,.4], yaw:-41, pitch:33, far:19.5, half:[.37,.30], turn:[70,55,14,40] },
  lifted: { at:[-4.2,3.3,2.55], yaw:-41, pitch:21, far:24, half:[.33,.335], shift:.12, turn:[70,55,10,40] },
  plan:   { at:[-4.36,3.5,0], yaw:0, pitch:89.9, far:36, half:[.172,.172], turn:[0,0,0,0] }
};
const LIFTS = { slab:[0,0,-.7], floor:[0,0,0], join:[0,0,.5], furn:[0,0,1.2], wall:[0,0,0], light:[0,0,3.3], ceil:[0,0,4.3], mep:[0,0,5.4], out:[0,0,0], cut:[0,0,0] };

// ---------------------------------------------------------------- small maths
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm=a=>{const l=Math.hypot(...a)||1;return[a[0]/l,a[1]/l,a[2]/l]}, mix=(a,b,t)=>a+(b-a)*t, mix3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)], clamp=(v,a,b)=>Math.min(b,Math.max(a,v)), ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o};
const viewM=(e,f,u)=>{const s=norm(cross(f,u)),v=cross(s,f);return new Float32Array([s[0],v[0],-f[0],0,s[1],v[1],-f[1],0,s[2],v[2],-f[2],0,-dot(s,e),-dot(v,e),dot(f,e),1])};
const frustum=(l,r,b,t,n,f)=>new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,(r+l)/(r-l),(t+b)/(t-b),-(f+n)/(f-n),-1,0,0,-2*f*n/(f-n),0]);
const lin=h=>[1,3,5].map(i=>{const v=parseInt(h.slice(i,i+2),16)/255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)});

// ---------------------------------------------------------------- shaders
const HEAD=`#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;precision highp samplerCube;
`;
const VERT=HEAD+`layout(location=0)in vec4 aP;layout(location=1)in vec4 aN;layout(location=2)in vec4 aC;layout(location=3)in vec4 aUV;layout(location=4)in vec4 aL0;layout(location=5)in vec4 aL1;
uniform mat4 uVP;uniform vec3 uLo,uSz;uniform vec4 uUV,uLift[10];
out vec3 vP,vW,vN,vC,vA,vB;out vec2 vUV,vLM;out float vVis;flat out int vM;
void main(){int k=int(floor(aP.w*65535.+.5));vM=k&255;vec4 l=uLift[k>>8];vP=uLo+aP.xyz*uSz;vW=vP+l.xyz;vVis=l.w;vN=aN.xyz;vC=aC.rgb*aC.rgb;vUV=uUV.xy+aUV.xy*uUV.zw;vLM=aUV.zw;vA=aL0.rgb;vB=vec3(aL0.a,aL1.rg);gl_Position=uVP*vec4(vW,1.);}`;
const TONE=`uniform float uExpo,uCube;uniform vec3 uEye;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
// AgX curve (after Troy Sobotka, short form by Benjamin Wrensch)
vec3 agx(vec3 v){v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v;v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);vec3 a=v*v,b=a*a;v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;v=pow(max(v,0.),vec3(1.04));float l=dot(v,vec3(.2126,.7152,.0722));v=l+(v-l)*1.12;return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v;}
vec4 finish(vec3 c,float a){if(uCube>.5)return vec4(sqrt(clamp(c/6.,0.,1.)),1.);c=agx(max(c*uExpo,0.))+(hash(gl_FragCoord.xy)-.5)/255.;return vec4(clamp(c,0.,1.)*a,a);}
`;
const ENV=`uniform samplerCube uEnv;uniform vec3 uBoxLo,uBoxHi,uProbe;
vec3 env(vec3 p,vec3 r,float ro){vec3 q=1./(r+vec3(equal(r,vec3(0.)))*1e-5),t=max((uBoxHi-p)*q,(uBoxLo-p)*q);float d=min(min(t.x,t.y),t.z);vec3 v=d>0.?p+r*d-uProbe:r;vec3 c=textureLod(uEnv,v,ro*5.5).rgb;return c*c*6.;}
`;
const SOLID=HEAD+TONE+ENV+`in vec3 vP,vW,vN,vC,vA,vB;in vec2 vUV,vLM;in float vVis;flat in int vM;out vec4 o;
uniform sampler2D uMat,uArt;uniform sampler2DArray uPic,uMapO,uMapN,uMapX;uniform float uClean,uSx[6];
uniform vec3 uK[6],uFill,uGlow,uBounce;uniform float uSo[6],uSn[6],uFront,uGi[2],uLed[2];uniform vec2 uWay;uniform int uWhen,uLit,uId[8];
void main(){
 if(vVis<1.&&hash(gl_FragCoord.xy)>=vVis)discard;
 float w=dot(vP.xy,uWay)-uFront+(hash(floor(vP.xy*90.)+floor(vP.z*90.))-.5)*.05;bool nw=w<0.;if((uWhen==1&&!nw)||(uWhen==2&&nw))discard;
 int r=nw?4:0;vec4 a=texelFetch(uMat,ivec2(vM,r),0),b=texelFetch(uMat,ivec2(vM,r+1),0),c=texelFetch(uMat,ivec2(vM,r+2),0),d=texelFetch(uMat,ivec2(vM,r+3),0);
 vec2 gx=dFdx(vUV),gy=dFdy(vUV);vec3 px=dFdx(vP),py=dFdy(vP);float t=.5;if(c.x>=0.)t=textureGrad(uPic,vec3(vUV*c.yz,c.x),gx*c.yz,gy*c.yz).r;
 vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(uEye-vW);
 float k=clamp((t-.5)*d.x+.5,0.,1.),h=t*d.x*c.w;vec3 al;float ro=a.w,sh=1.;
 if(d.z>1.5&&d.z<2.5){vec2 q=vUV/d.w;float ch=mod(floor(q.x)+floor(q.y),2.);vec2 e=abs(fract(q)-.5);float jt=smoothstep(.5,.494,max(e.x,e.y));al=ch<.5?mix(a.rgb,vec3(.75,.68,.5),t*t*.8):mix(b.rgb,b.rgb*.55,t*t);al*=mix(.55,1.,jt);h=0.;}
 else al=mix(a.rgb,b.rgb,k);
 if(d.z>.5&&d.z<1.5){float f=fract(vUV.x/d.w)*2.-1.,aa=clamp(d.w/(length(vec2(gx.x,gy.x))*3.),0.,1.);vec3 T=normalize(px*gy.x-py*gx.x+1e-9);T=normalize(px*gx.x+py*gy.x+1e-9);sh=mix(.80,.56+.5*sqrt(max(1.-f*f,0.)),aa);N=normalize(N+T*f*.55*aa);}
 if(d.z>2.5&&d.z<3.5){float q=vUV.y/d.w,i=floor(q),e=abs(fract(q)-.5);al*=.86+.28*hash(vec2(i,3.));al*=mix(.45,1.,smoothstep(.5,.485,e));}
 if(d.z>3.5){vec2 q=vUV/d.w;vec2 i=floor(q),e=abs(fract(q)-.5);al*=.86+.26*hash(i+7.);al*=mix(.62,1.,smoothstep(.5,.478,max(e.x,e.y)));}
 if(vM==uId[0])al=pow(texture(uArt,vUV).rgb,vec3(2.2));al*=vC;
 // small relief from the pattern itself
 vec3 g=normalize(vN),R1=cross(py,g),R2=cross(g,px);float dt=dot(px,R1),hx=dFdx(h),hy=dFdy(h);vec3 G=sign(dt)*(hx*R1+hy*R2);vec3 Nb=normalize(abs(dt)*N-G*.004*(1.+3.*ro));
 vec3 e0=vA,e1=vB;float S[6];
 if(uLit==2){for(int i=0;i<6;i++){float q=nw?textureLod(uMapN,vec3(vLM,float(i)),0.).r:textureLod(uMapO,vec3(vLM,float(i)),0.).r;if(uClean>0.){float x=textureLod(uMapX,vec3(vLM,float(i)),0.).r;q=sqrt(mix(q*q,x*x*uSx[i]/max(nw?uSn[i]:uSo[i],1e-4),uClean));}if(i<3)e0[i]=q;else e1[i-3]=q;}float z=(hash(gl_FragCoord.xy+17.)-.5)/255.;e0+=z;e1+=z;}
 vec3 E=vec3(0.);float gi=nw?uGi[1]:uGi[0],led=nw?uLed[1]:uLed[0];
 if(uLit>0){for(int i=0;i<6;i++){float q=i<3?e0[i]:e1[i-3];float s=nw?uSn[i]:uSo[i];E+=q*q*s*uK[i]*(i>2?led:1.);}
  float ao=clamp(e0.x*1.7,0.,1.);E*=mix(uBounce,vec3(1.),.45+.55*ao)*mix(gi,1.,clamp(e0.y*.8+e0.z*.8+e0.x*.55,0.,1.));E+=uFill*(.6+.4*N.z)*(.25+.75*ao);E*=1.+1.4*dot(Nb-N,normalize(vec3(-.25,.7,.55)));}
 else E=uFill*2.2*(.62+.38*N.z)+uFill*2.4*max(dot(N,normalize(vec3(.35,-.75,.55))),0.)+(uK[0]*.12+uK[3]*.10);
 if(vM==uId[1])E+=uK[0]*.16*(.6+.4*t);                                   // curtain cloth lets a little day through
 vec3 em=vec3(0.);if(vM==uId[2])em=uGlow*4.5*led;if(vM==uId[3]){float f=max(dot(N,V),0.);em=uGlow*(1.15+.75*f);}
 float nv=max(dot(Nb,V),0.),me=b.w;vec3 f0=mix(vec3(.04),al,me),F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.);float Ee=dot(E,vec3(.33));
 vec3 sp=env(vP,reflect(-V,Nb),ro)*F*d.y*mix(clamp(Ee*3.2,.05,1.),1.,me*.6)*(uLit>0?1.:.55);
 vec3 col=al*sh*E*(1.-me)+sp+em;if(me>.0)col+=al*E*me*.22;
 col+=vec3(1.,.72,.36)*1.6*exp(-abs(w)*46.)*step(.001,uWay.x+9.)*float(uWhen==3);                 // the line of light that carries a change across the room
 o=finish(col,1.);}`;
const CLEAR=HEAD+TONE+ENV+`in vec3 vP,vW,vN,vC,vA,vB;in vec2 vUV,vLM;in float vVis;flat in int vM;out vec4 o;
uniform vec3 uK[6],uGlow,uFill;uniform float uFront;uniform vec2 uWay;uniform int uWhen,uId[8];
void main(){if(vVis<1.&&hash(gl_FragCoord.xy)>=vVis)discard;float w=dot(vP.xy,uWay)-uFront;if((uWhen==1&&w>=0.)||(uWhen==2&&w<0.))discard;
 vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(uEye-vW);float nv=max(dot(N,V),0.);
 if(vM==uId[4]){float f=abs(N.y);float a=mix(.93,.50,f*f)*(.6+.4*pow(1.-nv,1.5))+.10;vec3 E=uK[0]*(.62+.34*f)+uK[2]*.30*f+uK[1]*.24*f+uK[3]*(.10+.22*smoothstep(1.6,2.8,vP.z))+uK[4]*.05+uK[5]*.04+uFill;o=finish(vec3(.93,.91,.87)*E,clamp(a,0.,.95));return;}
 if(vM==uId[5]){float F=.02+.60*pow(1.-nv,5.);vec3 c=env(vP,reflect(-V,N),.10)*F*.20;o=finish(c,1.);o.a=F*.3;if(uCube>.5)o=vec4(0.);return;}
 float F=.05+.95*pow(1.-nv,3.2);vec3 c=env(vP,reflect(-V,N),0.)*F*1.15+env(vP,refract(-V,N,.72),0.)*.10+uGlow*(.05+.55*pow(1.-nv,2.4));o=finish(c,1.);float a=clamp(.05+F*.75,0.,.9);o=vec4(o.rgb*min(1.,a+.10),a);}`;
const SKYF=`uniform vec3 uTop,uHor,uSunC,uSunD,uBg;uniform float uOut,uNight;
vec3 sky(vec3 d){float h=max(d.z,0.);vec3 c=mix(uHor,uTop,pow(h,.52));float s=max(dot(d,uSunD),0.);c+=uSunC*(.16*pow(s,6.)+.35*pow(s,60.));float g=exp(-abs(d.z)*14.);c+=vec3(.55,.36,.18)*g*.16*uNight;return c;}
`;
const OUTSIDE=HEAD+TONE+SKYF+`in vec3 vP,vW,vN,vC,vA,vB;in vec2 vUV,vLM;in float vVis;flat in int vM;out vec4 o;
uniform sampler2D uMat;uniform sampler2DArray uPic;uniform vec3 uAmb,uK[6];uniform int uId[8];uniform float uClock;
void main(){if(uOut<1.&&hash(gl_FragCoord.xy)>=uOut)discard;vec4 a=texelFetch(uMat,ivec2(vM,4),0),b=texelFetch(uMat,ivec2(vM,5),0),c=texelFetch(uMat,ivec2(vM,6),0);
 vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;vec3 V=normalize(uEye-vW);float t=c.x>=0.?texture(uPic,vec3(vUV*c.yz,c.x)).r:.5;vec3 al=mix(a.rgb,b.rgb,t)*vC;float nl=dot(N,uSunD);
 vec3 E=uAmb*(.62+.38*N.z)+uSunC*max(nl,0.)*.9;if(vM==uId[6]){E=uAmb*(.45+.40*N.z)+uSunC*(.62*abs(nl)+.34*max(dot(-V,uSunD),0.));al*=vec3(.92,1.,.80);}
 E+=uK[3]*.55*smoothstep(4.5,0.,vP.y-8.5)*step(vP.z,2.9)*(vM==uId[6]?.3:1.);                       // light spilling out of the room
 if(vP.x<-4.7&&vP.x>-9.7&&vP.y<14.1&&vP.z<2.3)E*=.62;if(N.z<-.5)E=uAmb*1.5;
 vec3 col=al*E;if(vM==uId[7]){vec2 q=vP.xy;float r=sin(q.x*9.+uClock+sin(q.y*7.))*.5+sin(q.y*13.-uClock*1.3+sin(q.x*5.))*.5;N=normalize(vec3(r*.035,r*.03,1.));vec3 R=reflect(-V,N);float f=.03+.97*pow(1.-max(dot(N,V),0.),5.);col=al*(uAmb+uSunC*.35)*(.9+.12*r)+sky(R)*f;col+=vec3(.16,.62,.62)*uNight*.5;}
 if(c.x>=0.){float f=.04+.5*pow(1.-max(dot(N,V),0.),5.);col+=sky(reflect(-V,N))*f*.5;}
 float fog=1.-exp(-max(length(vP.xy-vec2(-3.,8.5))-6.,0.)*.022);col=mix(col,sky(normalize(vec3(-V.xy,.02))),fog*.7);o=finish(col,1.);}`;
const SKYV=HEAD+`out vec2 vQ;void main(){vQ=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(vQ,1.,1.);}`;
const SKYP=HEAD+TONE+SKYF+`in vec2 vQ;out vec4 o;uniform mat3 uRay;void main(){vec3 d=normalize(uRay*vec3(vQ,1.));vec3 c=sky(d);o=finish(c,1.);if(uCube<.5)o.rgb=mix(uBg+(hash(gl_FragCoord.xy)-.5)/255.,o.rgb,uOut);}`;

// ---------------------------------------------------------------- reading files
const b64=s=>{const t=atob(s),a=new Uint8Array(t.length);for(let i=0;i<a.length;i++)a[i]=t.charCodeAt(i);return a};
const TWO=new Set(['curtain','sheer','plants','trees','dining','setB','setC','out','globe','lampC','led','glass']), CLEARS=new Set(['sheer','glass']);

class Room {
  constructor(canvas,opt={}){
    this.cv=canvas;this.opt=opt;const gl=this.gl=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:!!opt.keep});if(!gl)throw new Error('no 3D');
    this.st={hour:0,look:'original',furn:'A',lamp:'A',lift:0,view:'picture'};this.was={look:'original',furn:'A',lamp:'A'};this.front=99;this.turn=[0,0];this.turnTo=[0,0];this.zoom=1;this.groups={};this.maps={};this.anim=[];this.dirty=true;this.envStep=0;this.bg=[.93,.915,.885];this.got=0;this.need=1;this.out=1;this.vis=Object.fromEntries(LAYERS.map(l=>[l,1]));this.scale=1;this.v_cut=0;this.pad=[0,0];
    this.cam=this.aim('picture');this.camA=this.camB=null;canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.dead=true;opt.fail&&opt.fail(new Error('lost'))});
    this.build();
  }
  prog(v,f){const gl=this.gl,p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){const h=gl.createShader(t);gl.shaderSource(h,s);gl.compileShader(h);if(!gl.getShaderParameter(h,gl.COMPILE_STATUS)&&!gl.isContextLost())throw new Error(gl.getShaderInfoLog(h));gl.attachShader(p,h)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS)&&!gl.isContextLost())throw new Error(gl.getProgramInfoLog(p));const u={},n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);for(let i=0;i<n;i++){const a=gl.getActiveUniform(p,i),k=a.name.replace('[0]','');u[k]=gl.getUniformLocation(p,a.name)}return{p,u}}
  tex(target,unit){const gl=this.gl,t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,t);return t}
  build(){
    const gl=this.gl;this.P={solid:this.prog(VERT,SOLID),clear:this.prog(VERT,CLEAR),outside:this.prog(VERT,OUTSIDE),sky:this.prog(SKYV,SKYP)};this.empty=gl.createVertexArray();
    // units: 0 colours, 1 patterns, 2 old light map, 3 new light map, 4 reflections, 5 picture on the wall, 6 light map of the empty room
    this.matT=this.tex(gl.TEXTURE_2D,0);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,40,8);for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
    const S=this.envSize=128;const mk=()=>{const t=this.tex(gl.TEXTURE_CUBE_MAP,4);gl.texStorage2D(gl.TEXTURE_CUBE_MAP,Math.log2(S)+1,gl.RGBA8,S,S);gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_CUBE_MAP,gl.TEXTURE_MAG_FILTER,gl.LINEAR);return t};this.envs=[mk(),mk()];
    this.fb=gl.createFramebuffer();this.db=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,this.db);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,S,S);
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  }
  async pic(f,w,h){const r=await fetch(BASE+f);if(!r.ok)throw new Error(f);const b=await r.blob();const im=await createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'});this.step();return im}
  step(){this.got++;this.opt.progress&&this.opt.progress(Math.min(1,this.got/this.need))}
  // a stack of one-channel pictures on the graphics card. Some browsers take a decoded picture without complaint and keep only black, so the first stack is read back; if it is empty, plain numbers go up instead
  array(ims,mips){
    const gl=this.gl,S=ims[0].width,T=gl.TEXTURE_2D_ARRAY,make=()=>{const t=this.tex(T,6);gl.texStorage3D(T,mips?Math.log2(S)+1:1,gl.R8,S,S,ims.length);ims.forEach((im,i)=>gl.texSubImage3D(T,0,0,0,i,S,S,1,gl.RED,gl.UNSIGNED_BYTE,this.plain?this.numbers(im):im));return t};
    let t=make();if(this.plain===undefined){this.plain=!this.arrived(t,S);if(this.plain){gl.deleteTexture(t);t=make()}}ims.forEach(im=>im.close&&im.close());
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,gl.LINEAR);const w=mips?gl.REPEAT:gl.CLAMP_TO_EDGE;gl.texParameteri(T,gl.TEXTURE_WRAP_S,w);gl.texParameteri(T,gl.TEXTURE_WRAP_T,w);
    if(mips){gl.generateMipmap(T);const x=gl.getExtension('EXT_texture_filter_anisotropic');x&&gl.texParameterf(T,x.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT)))}return t}
  arrived(t,S){const gl=this.gl,f=gl.createFramebuffer(),p=new Uint8Array(4*32*32);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,t,0,0);let ok=gl.getError()===0&&gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;if(ok){gl.readPixels(S/2-16,S/2-16,32,32,gl.RGBA,gl.UNSIGNED_BYTE,p);ok=p.some((v,i)=>i%4===0&&v>0)}gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(f);return ok}
  numbers(im){const S=im.width,c=this.pad2??=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);const d=x.getImageData(0,0,S,S).data,o=new Uint8Array(S*S);for(let i=0;i<o.length;i++)o[i]=d[i*4];return o}
  async mesh(file){
    const{MeshoptDecoder:D}=await(this.dec??=import(BASE+'meshopt_decoder_reference.js'));const r=await fetch(BASE+'m-'+file+'.json');if(!r.ok)throw new Error(file);const list=await r.json();const gl=this.gl;
    for(const g of list){if(this.dead)return;const vao=gl.createVertexArray();gl.bindVertexArray(vao);const buf=(t,a)=>{const b=gl.createBuffer();gl.bindBuffer(t,b);gl.bufferData(t,a,gl.STATIC_DRAW)};
      const s=g.streams.map((st,i)=>{const a=new Uint8Array(g.nv*st);D.decodeVertexBuffer(a,g.nv,st,b64(g.v[i]));return a});const at=(l,n,t,nz,st,o)=>{gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,t,nz,st,o)};
      buf(gl.ARRAY_BUFFER,s[0]);at(0,4,gl.UNSIGNED_SHORT,true,8,0);buf(gl.ARRAY_BUFFER,s[1]);at(1,4,gl.BYTE,true,8,0);at(2,4,gl.UNSIGNED_BYTE,true,8,4);buf(gl.ARRAY_BUFFER,s[2]);at(3,g.lm?4:2,gl.UNSIGNED_SHORT,true,g.lm?8:4,0);if(s[3]){buf(gl.ARRAY_BUFFER,s[3]);at(4,4,gl.UNSIGNED_BYTE,true,8,0);at(5,4,gl.UNSIGNED_BYTE,true,8,4)}
      const wide=g.nv>65535,ix=new Uint8Array(g.ni*(wide?4:2));D.decodeIndexBuffer(ix,g.ni,wide?4:2,b64(g.i));buf(gl.ELEMENT_ARRAY_BUFFER,ix);gl.bindVertexArray(null);
      this.groups[g.name]={vao,n:g.ni,t:wide?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,lo:g.lo,sz:g.sz,uv:g.uv,lit:g.lm?2:g.ls?1:0,ls:g.ls||[0,0,0,0,0,0],two:TWO.has(g.name)};await 0}
    this.step();
  }
  async lights(key){if(this.maps[key])return this.maps[key];return this.maps[key]=(async()=>{const n=this.info[key].ls;const ims=await Promise.all(n.map((_,i)=>this.pic(`l-${key}-${i}.webp`)));if(this.dead)return;const m={t:this.array(ims),ls:[...n,0,0,0].slice(0,6)};this.maps[key]=m;this.dirty=true;return m})()}
  async load(){
    this.need=8+1+6+6+6+6+2+1;this.info=(await(await fetch(BASE+'maps.json')).json())[0];
    const pics=Promise.all(['wood','lime','stone','marble','linen','loop','hide','cast'].map(n=>this.pic('t-'+n+'.webp'))).then(a=>{if(!this.dead)this.picT=this.array(a,true)});
    const art=this.pic('art.webp').then(im=>{if(this.dead)return;const gl=this.gl;this.artT=this.tex(gl.TEXTURE_2D,5);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,im);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)});
    await Promise.all([pics,art,this.lights('arch'),this.lights('pitA'),this.lights('archX'),this.lights('pitX'),this.mesh('core'),this.mesh('out')]);if(this.dead)return this;
    this.ready=true;this.table('original','original');for(let i=0;i<14;i++)this.env();this.dirty=true;return this;
  }
  // the other furniture and light fittings come in quietly after the first view
  async more(){for(const[k,f]of[['B','setB'],['C','setC']]){if(this.dead)return;if(!this.info['pit'+k])continue;await this.mesh(f);await this.lights('pit'+k)}for(const k of['lampB','lampC']){if(this.dead)return;await this.mesh(k)}this.full=true}
  table(a,b){const gl=this.gl,d=new Float32Array(40*8*4),M=Room.MATS;[a,b].forEach((n,r)=>{const L=LOOKS[n].slots;M.forEach((m,i)=>{const s=L[m]||base.concrete,A=lin(s[0]),B=lin(s[1]),o=(r*4*40+i)*4,put=(row,v)=>d.set(v,o+row*160);put(0,[...A,s[5]]);put(1,[...B,s[6]]);put(2,[PIC[s[2]],1/s[3],1/s[4],RELIEF[s[2]]]);put(3,[s[7],s[8],s[9]||0,s[10]||1])})});gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.matT);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,40,8,gl.RGBA,gl.FLOAT,d)}

  // -------------------------------------------------------------- camera
  aim(name){const v=VIEWS[name];return{v,name}}
  place(v,turn,asp){                                        // where the eye is, which way it looks, and the four edges of the frame
    let eye,f,fr;const ty=turn[0],tp=turn[1];
    if(v.at){const y=(v.yaw+ty)*rad,p=clamp(v.pitch+tp,6,89.9)*rad;f=[Math.sin(y)*Math.cos(p),Math.cos(y)*Math.cos(p),-Math.sin(p)];eye=add(v.at,f,-v.far)}
    else{let y=v.yaw,p=v.pitch;if(v.look){const d=norm(sub(v.look,v.eye));y=Math.atan2(-d[0],d[1])/rad;p=Math.asin(d[2])/rad}y=(y-ty)*rad;p=(p+tp)*rad;f=[-Math.sin(y)*Math.cos(p),Math.cos(y)*Math.cos(p),Math.sin(p)];eye=v.eye.slice()}
    if(v.picture){let w=PIC_W,h=PIC_H,x=0,z=0;if(asp<w/h){w=h*asp;x=(PIC_W-w)*(this.opt.focus??.5)}else{h=w/asp;z=(PIC_H-h)/2}fr=[(x-PIC_CX)/F0,(x+w-PIC_CX)/F0,-(z+h-PIC_CY)/F0,(PIC_CY-z)/F0]}
    else{let[x,z]=v.half;const[pt,pb]=v.at?this.pad:[0,0],k=1-pt-pb,a=asp/k;if(a>x/z)x=z*a;else z=x/a;z/=k;const ox=asp>1.1?x*(v.shift||0):0,oy=z*(pt-pb);fr=[-x+ox,x+ox,-z+oy,z+oy]}
    return{eye,f,fr}
  }
  pose(){
    const asp=this.cv.width/this.cv.height,b=this.place(this.cam.v,this.turn,asp);if(!this.camA)return b;const k=ease(this.camK),a=this.camA;
    // swing round when the move goes between inside and outside, otherwise glide
    const fr=a.fr.map((v,i)=>mix(v,b.fr[i],k)),ya=Math.atan2(a.f[0],a.f[1]),yb=Math.atan2(b.f[0],b.f[1]),pa=Math.asin(clamp(a.f[2],-1,1)),pb=Math.asin(clamp(b.f[2],-1,1));let dy=yb-ya;while(dy>Math.PI)dy-=2*Math.PI;while(dy<-Math.PI)dy+=2*Math.PI;const y=ya+dy*k,p=mix(pa,pb,k),f=[Math.sin(y)*Math.cos(p),Math.cos(y)*Math.cos(p),Math.sin(p)];
    const da=a.d,db=this.cam.v.far||6,ta=add(a.eye,a.f,da),tb=add(b.eye,b.f,db),d=Math.exp(mix(Math.log(da),Math.log(db),k)),t=mix3(ta,tb,k);return{eye:add(t,f,-d),f,fr,d}
  }
  matrices(o){const n=.06,fa=90,z=this.zoom,m=(o.fr[0]+o.fr[1])/2,q=(o.fr[2]+o.fr[3])/2,w=(o.fr[1]-o.fr[0])/2/z,h=(o.fr[3]-o.fr[2])/2/z,fr=[m-w,m+w,q-h,q+h],up=Math.abs(o.f[2])>.9995?[0,1,0]:[0,0,1],V=viewM(o.eye,o.f,up),VP=mul(frustum(...fr,n,fa),V),s=norm(cross(o.f,up)),u=cross(s,o.f);
    const ray=new Float32Array([...s.map(v=>v*w),...u.map(v=>v*h),...[0,1,2].map(i=>o.f[i]+s[i]*m+u[i]*q)]);return{VP,ray,eye:o.eye}}
  go(name,ms=1500){if(!VIEWS[name])return;if(this.st.view===name&&!this.turnTo.some(Boolean)&&!this.camA)return;const c=this.pose();c.d=c.d||this.cam.v.far||6;this.camA=c;this.camK=0;this.camT=ms;this.cam=this.aim(name);this.st.view=name;this.turn=[0,0];this.turnTo=[0,0];this.zoom=1;this.dirty=true;if(!ms){this.camA=null}}
  drag(dx,dy){const t=VIEWS[this.st.view].turn;if(this.camA)return;this.turnTo=[clamp(this.turnTo[0]+dx,-t[0],t[1]),clamp(this.turnTo[1]+dy,-t[2],t[3])];this.dirty=true}
  // -------------------------------------------------------------- changes
  tween(key,to,ms,f=ease){this.anim=this.anim.filter(a=>a.key!==key);const from=key in this.st?this.st[key]:this[key];if(!ms){this.setv(key,to);this.dirty=true;return}this.anim.push({key,from,to,t:0,ms,f})}
  setv(k,v){if(k in this.st)this.st[k]=v;else this[k]=v}
  hour(h,ms=1800){this.tween('hour',h,ms,t=>t*t*(3-2*t))}
  lift(v,ms=1800){this.tween('lift',v,ms)}
  open(v,ms=900){this.tween('out',v?0:1,ms,t=>t)}
  show(o,ms=700){for(const k in o){this['v_'+k]??=this.vis[k];this.tween('v_'+k,o[k],ms,t=>t)}}
  change(o,ms=1700){                                        // {look, furn, lamp}: a line of light crosses the room and leaves the new version behind it
    const n={look:o.look||this.st.look,furn:o.furn||this.st.furn,lamp:o.lamp||this.st.lamp};if(n.furn!=='A'&&!(this.groups['set'+n.furn]&&this.maps['pit'+n.furn]&&this.maps['pit'+n.furn].t))return false;if(n.lamp!=='A'&&!this.groups['lamp'+n.lamp])return false;
    if(n.look===this.st.look&&n.furn===this.st.furn&&n.lamp===this.st.lamp)return true;this.was={look:this.st.look,furn:this.st.furn,lamp:this.st.lamp};Object.assign(this.st,n);this.table(this.was.look,n.look);this.front=-12;this.tween('front',12.5,ms,t=>t);this.dirty=true;return true}
  settle(){this.was={look:this.st.look,furn:this.st.furn,lamp:this.st.lamp};this.table(this.st.look,this.st.look);this.front=99}

  // -------------------------------------------------------------- drawing
  now(){const h=clamp(this.st.hour,0,3),i=Math.min(2,Math.floor(h)),t=h-i,a=HOURS[i],b=HOURS[i+1],o={};for(const k in a)o[k]=typeof a[k]==='number'?mix(a[k],b[k],t):mix3(a[k],b[k],t);o.dir=norm(o.dir);o.night=clamp(h-2,0,1);return o}
  get gain(){const g=n=>LOOKS[n].gain||1;return mix(g(this.was.look),g(this.st.look),clamp((this.front+12)/24.5,0,1))*(this.push||1)}
  draw(){const gl=this.gl,W=this.cv.width,H=this.cv.height;if(!this.ready||this.dead||!W||!H)return;const m=this.matrices(this.pose());this.last=m;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);this.scene(m,0)}
  scene(m,cube){
    const gl=this.gl,h=this.now(),st=this.st,was=this.was,P=this.P,L=st.lift,sw=this.front<20;gl.clearColor(...this.bg,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const lift=new Float32Array(40);LAYERS.forEach((n,i)=>{const o=LIFTS[n],k=cube?0:ease(clamp(L*1.6-.6*Math.abs(i/8),0,1));lift.set([o[0]*k,o[1]*k,o[2]*k,cube?1:(this['v_'+n]??1)],i*4)});
    const K=['sky','sun','low','arch','chan','lamp'].flatMap(k=>h[k]),fill=mix3([0,0,0],[.30,.29,.28],cube?0:L).map(v=>v*(1-.55*h.night)),M=Room.MATS,id=['art','drape','led','shade','sheer','glass','leaf','water'].map(n=>M.indexOf(n));
    const wayx=.94,wayy=.34;
    const common=p=>{gl.useProgram(p.p);const u=p.u;gl.uniformMatrix4fv(u.uVP,false,m.VP);gl.uniform3fv(u.uEye,m.eye);gl.uniform4fv(u.uLift,lift);gl.uniform1f(u.uExpo,h.expo*(p===P.outside?1:this.gain));gl.uniform1f(u.uCube,cube);gl.uniform1iv(u.uId,id);if(u.uK)gl.uniform3fv(u.uK,K);if(u.uGlow)gl.uniform3fv(u.uGlow,[1*h.glow,.80*h.glow,.56*h.glow]);if(u.uFill)gl.uniform3fv(u.uFill,fill);if(u.uWay){gl.uniform2f(u.uWay,wayx,wayy);gl.uniform1f(u.uFront,this.front)}if(u.uEnv){gl.uniform1i(u.uEnv,4);gl.uniform3f(u.uBoxLo,-9.38,-1.5,-.55);gl.uniform3f(u.uBoxHi,.65,8.6,3.0);gl.uniform3f(u.uProbe,-3.4,3.4,1.0)}return u};
    const bind=(unit,target,t)=>{gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,t)};bind(0,gl.TEXTURE_2D,this.matT);bind(1,gl.TEXTURE_2D_ARRAY,this.picT);bind(4,gl.TEXTURE_CUBE_MAP,this.envs[0]);bind(5,gl.TEXTURE_2D,this.artT);
    const put=(p,g,when)=>{const u=p.u;gl.uniform3fv(u.uLo,g.lo);gl.uniform3fv(u.uSz,g.sz);gl.uniform4fv(u.uUV,g.uv);if(u.uWhen)gl.uniform1i(u.uWhen,when);if(g.two)gl.disable(gl.CULL_FACE);else gl.enable(gl.CULL_FACE);gl.bindVertexArray(g.vao);gl.drawElements(gl.TRIANGLES,g.n,g.t,0)};
    const bareO=!!LOOKS[was.look].bare,bareN=!!LOOKS[st.look].bare;
    const when=(on,off)=>on&&off?3:on?1:off?2:0;           // new side, old side
    const clean=cube?0:clamp(L*1.4-.1,0,1);               // lifted furniture leaves no shadow behind: the floor takes the light of the empty room
    // inside, solid
    let u=common(P.solid);gl.uniform1i(u.uMat,0);gl.uniform1i(u.uPic,1);gl.uniform1i(u.uMapO,2);gl.uniform1i(u.uMapN,3);gl.uniform1i(u.uMapX,6);gl.uniform1i(u.uArt,5);gl.uniform1fv(u.uGi,[LOOKS[was.look].gi,LOOKS[st.look].gi]);gl.uniform1fv(u.uLed,[bareO?.0:1,bareN?.0:1]);const bn=lin(LOOKS[st.look].slots.carpet[1]),bm=Math.max(...bn);gl.uniform3fv(u.uBounce,mix3([1,1,1],bn.map(v=>v/bm),.38));gl.disable(gl.BLEND);
    const solid=(n,w)=>{const g=this.groups[n];if(!g||!w)return;if(!sw)w=w===2?0:3;if(!w)return;gl.uniform1i(u.uLit,g.lit);let a=g.ls,b=g.ls;if(g.lit===2){const pick=(bare,f)=>{const e=this.maps[n+'X'];return bare&&e&&e.t?e:n==='arch'?this.maps.arch:this.maps['pit'+f]},o=pick(bareO,was.furn),q=pick(bareN,st.furn);bind(2,gl.TEXTURE_2D_ARRAY,(sw?o:q).t);bind(3,gl.TEXTURE_2D_ARRAY,q.t);a=(sw?o:q).ls;b=q.ls;const x=this.maps[n+'X'],ok=x&&x.t;bind(6,gl.TEXTURE_2D_ARRAY,(ok?x:q).t);gl.uniform1f(u.uClean,ok?clean:0);if(ok)gl.uniform1fv(u.uSx,x.ls)}gl.uniform1fv(u.uSo,a);gl.uniform1fv(u.uSn,b);put(P.solid,g,w)};
    solid('arch',3);solid('pit',3);solid('window',3);const both=when(!bareN,!bareO);for(const n of['curtain','dining','art','plants','books','led'])solid(n,both);
    for(const k of['A','B','C'])solid('set'+k,when(st.furn===k&&!bareN,was.furn===k&&!bareO));for(const k of['A','B','C'])solid('lamp'+k,when(st.lamp===k&&!bareN,was.lamp===k&&!bareO));
    if(!cube&&(L>.001||this.out<.999)){solid('back',3);solid('slab',3);solid('mep',3)}
    if(!cube&&this.v_cut>0){gl.uniform3fv(u.uFill,[.12,.112,.104]);solid('cut',3);gl.uniform3fv(u.uFill,fill)}   // walls and column cut through, as on a drawn plan
    // outside and sky
    if(this.out>.001||cube){u=common(P.outside);gl.uniform1i(u.uMat,0);gl.uniform1i(u.uPic,1);gl.uniform3fv(u.uAmb,h.amb);gl.uniform1f(u.uClock,this.clock||0);this.skyU(u,h,cube);for(const n of['out','trees'])put(P.outside,this.groups[n],3)}
    gl.useProgram(P.sky.p);u=P.sky.u;gl.uniformMatrix3fv(u.uRay,false,m.ray);gl.uniform1f(u.uExpo,h.expo);gl.uniform1f(u.uCube,cube);this.skyU(u,h,cube);gl.bindVertexArray(this.empty);gl.disable(gl.CULL_FACE);gl.drawArrays(gl.TRIANGLES,0,3);
    // see-through things last
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);u=common(P.clear);const clear=(n,w,part)=>{const g=this.groups[n];if(!g||!w)return;if(!sw)w=w===2?0:3;if(w)put(P.clear,g,w)};clear('sheer',both);if(!cube)clear('glass',3);gl.depthMask(true);
    if(!cube)this.globes(P.clear,when,bareO,bareN,sw,put);gl.disable(gl.BLEND);gl.bindVertexArray(null);
  }
  globes(p,when,bareO,bareN,sw,put){const gl=this.gl,was=this.was,st=this.st;gl.depthMask(false);for(const k of['A','B']){const g=this.groups['glass'+k];let w=when(st.lamp===k&&!bareN,was.lamp===k&&!bareO);if(!sw)w=w===2?0:w?3:0;if(g&&w)put(p,g,w)}gl.depthMask(true)}
  skyU(u,h,cube){const gl=this.gl;gl.uniform3fv(u.uTop,h.top);gl.uniform3fv(u.uHor,h.hor);gl.uniform3fv(u.uSunC,h.sunc);gl.uniform3fv(u.uSunD,h.dir);gl.uniform3fv(u.uBg,this.bg);gl.uniform1f(u.uOut,cube?1:this.out);gl.uniform1f(u.uNight,h.night)}
  env(){                                                    // one side of the reflection box at a time, swapped in when all six are done
    if(!this.ready||this.dead)return;const gl=this.gl,S=this.envSize,i=this.envStep,D=[[[1,0,0],[0,-1,0]],[[-1,0,0],[0,-1,0]],[[0,1,0],[0,0,1]],[[0,-1,0],[0,0,-1]],[[0,0,1],[0,-1,0]],[[0,0,-1],[0,-1,0]]][i],e=[-3.4,3.4,1.0],V=viewM(e,D[0],D[1]),VP=mul(frustum(-1,1,-1,1,.06,90),V),s=norm(cross(D[0],D[1])),t=this.envs[1];
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_CUBE_MAP_POSITIVE_X+i,t,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,this.db);gl.viewport(0,0,S,S);this.scene({VP,eye:e,ray:new Float32Array([...s,...cross(s,D[0]),...D[0]])},1);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(++this.envStep===6){this.envStep=0;gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_CUBE_MAP,t);gl.generateMipmap(gl.TEXTURE_CUBE_MAP);this.envs.reverse();this.envLeft=Math.max(0,(this.envLeft||0)-1)}
  }
  size(dpr=Math.min(devicePixelRatio||1,2)){const r=this.cv.getBoundingClientRect();let k=dpr*this.scale;const cap=2.2e6;if(r.width*r.height*k*k>cap)k=Math.sqrt(cap/(r.width*r.height));const w=Math.max(2,Math.round(r.width*k)),h=Math.max(2,Math.round(r.height*k));if(w!==this.cv.width||h!==this.cv.height){this.cv.width=w;this.cv.height=h;this.dirty=true}}
  frame(dt){                                                // moves everything on by dt milliseconds; returns true if something was drawn
    if(!this.ready||this.dead)return false;let busy=false;this.clock=(this.clock||0)+dt/1000;for(const a of this.anim){a.t+=dt;const k=clamp(a.t/a.ms,0,1);this.setv(a.key,mix(a.from,a.to,a.f(k)));a.done=k>=1;busy=true;if(a.key==='hour'||a.key==='front')this.envLeft=2}const swept=this.anim.some(a=>a.done&&a.key==='front');this.anim=this.anim.filter(a=>!a.done);if(swept)this.settle();
    if(this.camA){this.camK+=dt/this.camT;busy=true;if(this.camK>=1)this.camA=null}
    const e=1-Math.exp(-dt/140);for(const i of[0,1]){const d=this.turnTo[i]-this.turn[i];if(Math.abs(d)>.01){this.turn[i]+=d*e;busy=true}}
    if(this.envLeft>0){this.env();busy=true}
    if(!busy&&!this.dirty){if(this.scale<1&&!this.sharp){this.sharp=true;const s=this.scale;this.scale=1;this.size();this.scale=s;this.dirty=false;this.draw();return true}return false}   // a slow phone moves at a lower size, then gets one full-size picture
    if(this.sharp&&busy){this.sharp=false;this.size()}this.dirty=false;this.draw();return true}
  at(p,layer){if(!this.last)return null;const k=ease(clamp(this.st.lift*1.6-.6*Math.abs(LAYERS.indexOf(layer)/8),0,1)),l=LIFTS[layer]||[0,0,0],v=this.last.VP,x=p[0]+l[0]*k,y=p[1]+l[1]*k,z=p[2]+l[2]*k,w=v[3]*x+v[7]*y+v[11]*z+v[15];return[(v[0]*x+v[4]*y+v[8]*z+v[12])/w*.5+.5,.5-(v[1]*x+v[5]*y+v[9]*z+v[13])/w*.5,w]}
  get idle(){return !this.anim.length&&!this.camA}
  free(){this.dead=true;this.ready=false;const x=this.gl.getExtension('WEBGL_lose_context');x&&x.loseContext()}
}
Room.MATS=['wall','ceil','wood','stone','carpet','rug','marble','dark','fabric','leather','metal','frame','drape','sheer','glass','led','ceramic','leaf','bark','art','paint','shade','accent','accent2','concrete','board','duct','globe','terrace','water','throw','tabletop','lawn','white'];
Room.VIEWS=VIEWS;Room.LOOKS=LOOKS;
return Room;
})();
