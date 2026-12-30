// The yoga kiosk: its shop drawing draws itself, stands up, comes apart, goes together in the
// order it will be built, and lights up. Plain WebGL 2, no library.
// The light was calculated beforehand (l-*.webp, f-*.webp and the corners in parts.json);
// this file mixes it, colours the finishes, moves the parts and turns the camera.
// Units are metres: x to the right, y up, z towards the visitor.
window.Kiosk3D = (() => {
'use strict';
const BASE = new URL('.', document.currentScript.src).href;

// ---------------------------------------------------------------- the parts
const PARTS = ['platform','wall','display','front','left','right','desk','storage','top','door','plate','chair','laptop','plant'];
// where each part floats when the kiosk is taken apart
const APART = {
  platform:[0,0,0], wall:[0,.12,-.55], display:[0,.60,-.55], front:[0,.05,.62], left:[-.46,.05,.20], right:[.46,.05,.20],
  desk:[0,.36,.10], storage:[-.06,.14,-.06], top:[0,.70,.10], door:[.40,.12,-.16], plate:[0,.12,-.92], chair:[0,.9,0], laptop:[0,.7,0], plant:[0,.6,0]
};
// when each part travels home between "Parts" (0) and "Kiosk" (1): the order on the installation sheet
const HOME = {
  platform:[0,.9], wall:[0,.22], display:[.10,.32], storage:[.22,.42], left:[.30,.50], right:[.34,.54], front:[.42,.62],
  desk:[.50,.68], top:[.58,.78], door:[.68,.86], plate:[.72,.88], chair:[.78,.92], laptop:[.83,.95], plant:[.86,1]
};
const LATE = new Set(['chair','laptop','plant']);           // not on the shop drawing: they come in last
const HINGE = [.695, -.482];

// finishes: colour, roughness, metal, how much it mirrors
const MATS = [
  ['beige','#e9d7bf',.55,0,.8], ['oak','#d9b382',.52,0,.8], ['quartz','#f1ece3',.22,0,1], ['dark','#171312',.6,0,.3], ['seam','#5d4a3a',.8,0,.2], ['bronze','#8b6844',.34,.9,1], ['bezel','#0c0a0b',.12,0,1], ['screen','#000000',.13,0,1],
  ['led0','#ffffff',1,0,0], ['led1','#ffffff',1,0,0], ['led2','#ffffff',1,0,0], ['led3','#ffffff',1,0,0], ['cloth','#5f3674',.93,0,.2], ['frame','#2c2429',.38,.55,1], ['post','#9a938e',.24,.9,1], ['lapbody','#4b4846',.38,.75,1],
  ['lapkeys','#151212',.6,0,.4], ['lapscreen','#000000',.3,0,.5], ['pot','#efe6da',.42,0,.8], ['stem','#7d9440',.6,0,.3], ['leaf','#ffffff',.40,0,.7], ['paper','#ffffff',1,0,0]
];

// the four stages: where the camera stands and how much must fit in the frame
const STAGE = [
  { yaw:0,  pitch:0,  near:0,    at:[-.10,.72,0],  half:[1.00,1.03] },
  { yaw:33, pitch:16, near:1/8,  at:[.02,1.05,0],  half:[1.56,1.50], roomAt:[-.07,1.10,0] },
  { yaw:29, pitch:9,  near:1/5.6,at:[0,.79,0],     half:[1.20,1.03] },
  { yaw:24, pitch:7,  near:1/5.4,at:[0,.79,0],     half:[1.20,1.02] }
];

// ---------------------------------------------------------------- small maths
const rad = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), soft = t => t * t * (3 - 2 * t), span = (v, a, b) => clamp((v - a) / (b - a));
const land = t => 1 - Math.pow(1 - t, 3);                   // quick start, gentle stop
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]], dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3]; return o; };
const lin = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

// ---------------------------------------------------------------- shaders
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler2DArray;
`;
// the coloured ground behind everything: lighter plum behind the kiosk, deeper towards the edges
const GROUND = `uniform vec2 uC;uniform float uRad;uniform vec3 uBg0,uBg1;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
vec3 ground(vec2 f){float d=length((f-uC)*vec2(1.,1.12))/uRad;return mix(uBg0,uBg1,smoothstep(0.,1.,d))+(hash(f)-.5)/255.;}
`;
const TONE = `
vec3 tone(vec3 c){const float s=.76,d=.15;float x=min(c.r,min(c.g,c.b));c-=x<.08?x-6.25*x*x:.04;float p=max(c.r,max(c.g,c.b));if(p>=s){float D=1.-s,n=1.-D*D/(p+D-s);c*=n/p;c=mix(c,vec3(n),1.-1./(d*(p-n)+1.));}
 return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));}
`;
const VERT = HEAD + `layout(location=0)in vec4 aP;layout(location=1)in vec4 aN;layout(location=2)in vec4 aC;layout(location=3)in vec4 aUV;layout(location=4)in vec4 aL0;layout(location=5)in vec4 aL1;
uniform mat4 uVP;uniform vec3 uLo,uSz;uniform vec4 uUV,uPart[14];uniform float uShow[14],uFlip;uniform vec3 uDoor;
out vec3 vP,vW,vN,vC,vA,vB;out vec2 vUV,vLM;out float vSet,vShow;flat out int vM,vK;
void main(){int k=int(floor(aP.w*65535.+.5));vM=k&255;vK=k>>8;vec4 l=uPart[vK];vP=uLo+aP.xyz*uSz;vec3 p=vP,n=aN.xyz;
 if(vK==9){float c=cos(uDoor.z),s=sin(uDoor.z);vec2 q=p.xz-uDoor.xy;p.xz=uDoor.xy+vec2(c*q.x+s*q.y,-s*q.x+c*q.y);n.xz=vec2(c*n.x+s*n.z,-s*n.x+c*n.z);}
 vW=p+l.xyz;vSet=l.w;vShow=uShow[vK];vN=n;vC=aC.rgb*aC.rgb;vUV=uUV.xy+aUV.xy*uUV.zw;vLM=aUV.zw;vA=aL0.rgb;vB=vec3(aL0.a,aL1.rg);vec3 w=vW;w.y*=uFlip;gl_Position=uVP*vec4(w,1.);}`;
const SOLID = HEAD + GROUND + TONE + `in vec3 vP,vW,vN,vC,vA,vB;in vec2 vUV,vLM;in float vSet,vShow;flat in int vM,vK;out vec4 o;
uniform sampler2DArray uLight;uniform sampler2D uOak,uQuartz,uArtA,uArtB,uLap;uniform vec4 uMat[22];uniform vec2 uMat2[22];uniform vec4 uScr;
uniform float uPeak[7],uPow[6],uOn[6],uLoose,uFlip,uSweep,uPaper,uT,uBreath,uExpo,uScreen;uniform int uLit,uGlow;uniform vec3 uEye,uKey,uLed;
// the studio seen in a shiny surface: a wide soft light above, a large one front left, a narrow one behind
float boxy(vec2 q,vec2 h,float b){vec2 d=abs(q)-h;return ss(b,-b,max(d.x,d.y));}
float studio(vec3 p,vec3 r,float ro){float s=.05+.09*ss(-.4,1.,r.y);
 if(r.y>.02){float t=(3.6-p.y)/r.y;s+=1.0*boxy(p.xz+r.xz*t-vec2(0.,.1),vec2(1.7,1.5),.2+ro*1.5*t);}
 vec3 c=vec3(-2.6,2.5,3.2),n=normalize(vec3(0.,.7,0.)-c);float d=dot(r,n);if(d<-.02){float t=dot(c-p,n)/d;if(t>0.){vec3 h=p+r*t-c,x=normalize(cross(vec3(0.,1.,0.),n)),y=cross(n,x);s+=1.25*boxy(vec2(dot(h,x),dot(h,y)),vec2(1.),.16+ro*1.1*t);}}
 c=vec3(3.0,1.9,-2.4);n=normalize(vec3(0.,.8,0.)-c);d=dot(r,n);if(d<-.02){float t=dot(c-p,n)/d;if(t>0.){vec3 h=p+r*t-c,x=normalize(cross(vec3(0.,1.,0.),n)),y=cross(n,x);s+=1.1*boxy(vec2(dot(h,x),dot(h,y)),vec2(.4,1.),.16+ro*1.0*t);}}
 return s;}
// the class screen: a sunrise over water, drawn live
float sn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
vec3 sunrise(vec2 uv){vec2 z=vec2(.60,.50),p=(uv-.5)*z;float hor=-.20*z.y,y=p.y-hor,top=z.y*.5-hor,k=clamp(y/top,0.,1.);
 vec3 c=mix(vec3(1.,.50,.22),vec3(.86,.38,.36),ss(0.,.42,k));c=mix(c,vec3(.33,.22,.46),ss(.3,1.,k));
 float R=.064*(.92+.14*uBreath);vec2 s=vec2(-.25*z.x,hor+.048+.035*uBreath);float d=length(p-s);c+=vec3(1.,.52,.22)*exp(-d*d/(R*R*2.6))*(.55+.35*uBreath);
 float cl=sn(vec2(p.x*7.+uT*.03,p.y*46.))*sn(vec2(p.x*3.-uT*.02,p.y*21.+4.));c=mix(c,vec3(1.,.62,.46),ss(.35,.8,cl)*.35*ss(0.,.2,k)*ss(1.,.4,k));
 c=mix(c,vec3(1.5,1.02,.58),ss(R,R-.006,d)*.75);
 if(y<0.){float q=-y/(z.y*.5+hor),rip=sn(vec2(p.x*16.+uT*.15,y*150.+uT*.7)),col=exp(-pow((p.x-s.x)/(R*(.65+q*1.3)),2.));c=mix(vec3(.46,.17,.13),vec3(.045,.024,.032),ss(0.,.42,q));c+=vec3(1.,.50,.22)*col*ss(.42,.78,rip)*exp(-q*4.2)*(.9+.3*uBreath);}
 c*=mix(1.,.52,ss(-.02,.09,p.x));vec2 a=uScr.xy+vec2(uv.x,1.-uv.y)*uScr.zw;c=mix(c,vec3(.055,.022,.03),texture(uArtA,a).r);return mix(c,vec3(1.05,.98,.92),texture(uArtB,a).r);}
void main(){
 if(vShow<1.&&hash(gl_FragCoord.xy+7.)>=vShow)discard;
 float w=gl_FragCoord.x-uSweep;vec3 N=normalize(vN);if(gl_FrontFacing==(uFlip<0.))N=-N;
 bool led=vM>=8&&vM<=11;
 if(uGlow==1){vec3 e=vec3(0.);if(w<0.){if(led)e=uLed*uOn[vM-6]*.9;else if(vM==7)e=sunrise(vUV)*uScreen*.22;}o=vec4(tone(e),1.);return;}
 if(w>=0.){if(uFlip<0.)discard;vec3 g=ground(gl_FragCoord.xy);o=vec4(g+uPaper*vec3(.98,.86,1.)*(.020+.060*max(N.y,0.)+.030*abs(N.x)),1.);return;}   // still a drawing: plain paper that hides the lines behind it
 vec4 m=uMat[vM];vec2 q=uMat2[vM];vec3 al=m.rgb,V=normalize(uEye-vW);float ro=m.a;
 if(vM==1){vec4 t=texture(uOak,vUV/.7);al=t.rgb*t.rgb;ro=mix(.62,.46,t.a);}
 else if(vM==2){vec4 t=texture(uQuartz,vUV/.35);al=t.rgb*t.rgb;}
 else if(vM==0)al*=.985+.03*sn(vUV*9.);
 al*=vC;
 float e0,e1,l2,l3,l4,l5;
 if(uLit==1){vec3 c=vec3(vLM,0.);e0=texture(uLight,c).r;c.z=1.;e1=texture(uLight,c).r;c.z=2.;l2=texture(uLight,c).r;c.z=3.;l3=texture(uLight,c).r;c.z=4.;l4=texture(uLight,c).r;c.z=5.;l5=texture(uLight,c).r;c.z=6.;float eb=texture(uLight,c).r;e0=sqrt(mix(eb*eb,e0*e0,uLoose));float z=(hash(gl_FragCoord.xy+17.)-.5)/255.;e0+=z;e1+=z;}
 else{e0=vA.x;e1=vA.y;l2=vA.z;l3=vB.x;l4=vB.y;l5=vB.z;}
 float key=mix(e1*e1*uPeak[1],e0*e0*uPeak[0],vSet),glow=(l2*l2*uPeak[2]*uPow[2]+l3*l3*uPeak[3]*uPow[3]+l4*l4*uPeak[4]*uPow[4]+l5*l5*uPeak[5]*uPow[5])*vSet;
 vec3 E=uKey*key*uPow[0]+uLed*glow;
 float nv=max(dot(N,V),0.);vec3 f0=mix(vec3(.04),al,q.x),F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.);
 float open=clamp(key/uPeak[0]*2.6,0.,1.);vec3 sp=(uKey*studio(vW,reflect(-V,N),ro)*uPow[0]*mix(open,1.,.15)+uLed*glow*.16)*F*q.y*1.5;
 vec3 c=al*E*(1.-q.x*.85)+sp;
 if(led){float p=uOn[vM-6],d=vM==8?abs(fract(vUV.x+.375)-.5)*2.:vM==9?abs(vP.x)/.72:0.;c=mix(vec3(.62,.58,.52)*uPow[0]*.5,uLed*3.2,clamp(p*1.3,0.,1.)*ss(-.04,.04,p*1.12-d));}
 if(vM==7)c=sunrise(vUV)*uScreen+sp*.7;
 if(vM==17){vec3 t=texture(uLap,vec2(vUV.x,1.-vUV.y)).rgb;c=t*t*.62*mix(.35,1.,uScreen);}
 if(vM==20){float b=pow(max(dot(-V,normalize(vec3(-.4,.7,.6))),0.),2.);c+=al*uKey*uPow[0]*b*.25;}
 c=tone(c*uExpo);c+=vec3(1.,.74,.40)*exp(w/5.)*step(-60.,w)*.9*step(.001,uPaper);
 if(uFlip<0.)c=mix(ground(gl_FragCoord.xy),c,.34*exp(-vW.y*2.6)*ss(-4.,-70.,w));
 o=vec4(c,1.);}`;
const FULL = HEAD + `out vec2 vQ;void main(){vQ=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(vQ,1.,1.);}`;
const BACK = HEAD + GROUND + `out vec4 o;void main(){o=vec4(ground(gl_FragCoord.xy),1.);}`;
const FLOORV = HEAD + `uniform mat4 uVP;out vec2 vQ;void main(){vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*9.-4.5;gl_Position=uVP*vec4(vQ.x,0.,vQ.y,1.);}`;
const FLOORF = HEAD + TONE + `in vec2 vQ;out vec4 o;uniform sampler2DArray uFloor;uniform float uPeak[2],uPow[6],uSweep,uDark,uExpo;uniform vec3 uLed;float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
void main(){vec2 u=(vQ+2.56)/5.12;float in1=step(0.,min(min(u.x,u.y),min(1.-u.x,1.-u.y))),r=length(vQ),f=ss(2.5,1.3,r)*in1;
 float s=texture(uFloor,vec3(u,0.)).r;s=mix(1.,min(s*s*1.6,1.),f*uDark);float a=texture(uFloor,vec3(u,1.)).r,b=texture(uFloor,vec3(u,2.)).r;
 vec3 g=uLed*(a*a*uPeak[0]*uPow[2]+b*b*uPeak[1]*uPow[3])*f*vec3(.34,.25,.20);
 float w=ss(-4.,-70.,gl_FragCoord.x-uSweep);o=vec4(tone(g*uExpo)*w,mix(1.,s,w));}`;
// shop-drawing lines: every segment is a thin strip that always faces the screen and grows along its own length
const LINEV = HEAD + `layout(location=0)in vec3 aA;layout(location=1)in vec3 aB;layout(location=2)in vec4 aI;
uniform mat4 uVP;uniform vec4 uPart[14];uniform vec3 uDoor,uEye;uniform vec2 uRes;uniform float uInk,uWide,uFine,uLift,uAll;out float vX,vW;flat out int vD;out float vTip;
vec3 go(vec3 p,int k){if(k==9){float c=cos(uDoor.z),s=sin(uDoor.z);vec2 q=p.xz-uDoor.xy;p.xz=uDoor.xy+vec2(c*q.x+s*q.y,-s*q.x+c*q.y);}return p+uPart[k].xyz;}
void main(){int k=int(aI.x);vD=int(aI.y);bool back=vD>7;if(back)vD-=8;float t=clamp((uInk-aI.z)/max(aI.w,1e-4),0.,1.);vec3 a=go(aA,k),b=go(mix(aA,aB,t),k);a+=normalize(uEye-a)*uLift;b+=normalize(uEye-b)*uLift;
 vec4 A=uVP*vec4(a,1.),B=uVP*vec4(b,1.);vec2 p=(A.xy/A.w)*uRes*.5,q=(B.xy/B.w)*uRes*.5,d=q-p;float L=length(d);d=L>1e-4?d/L:vec2(1.,0.);vec2 n=vec2(-d.y,d.x);
 float wd=uWide*(vD==0?1.:vD==2?.92:.72);vW=wd;float e=float(gl_VertexID&1),s=float(gl_VertexID>>1)*2.-1.;vec4 C=e<.5?A:B;vec2 off=n*s*(wd*.5+1.)+d*(e*2.-1.)*wd*.35;vX=s*(wd*.5+1.);vTip=t<1.&&t>0.?e:0.;
 if(t<=0.||(vD==4&&uFine<.5)||(back&&uAll<.5))C=vec4(2.,2.,2.,1.);C.xy+=off/uRes*2.*C.w;gl_Position=C;}`;
const LINEF = HEAD + `in float vX,vW,vTip;flat in int vD;out vec4 o;uniform float uSweep,uSize,uInkA;uniform vec3 uCol[3];
void main(){float a=clamp(vW*.5+.5-abs(vX),0.,1.)*min(vW,1.);float w=gl_FragCoord.x-uSweep;a*=smoothstep(-10.,2.,w)*uInkA;if(vD>2)a*=uSize;vec3 c=vD==2?uCol[1]:vD>2?uCol[2]:uCol[0];if(vD==1)a*=.6;c=mix(c,vec3(1.,.80,.48),vTip*.9);o=vec4(c*a,a);}`;
// raised letters: the face, a hint of their thickness, and the light behind them
const SIGNV = HEAD + `layout(location=0)in vec3 aP;layout(location=1)in vec4 aI;uniform mat4 uVP;uniform vec4 uPart[14];uniform float uFlip;out vec2 vU;out vec3 vW;out float vSet;flat out vec2 vPx;flat out float vN;
void main(){int k=int(aI.x);vU=aI.yz;vN=aI.w;vec4 l=uPart[k];vW=aP+l.xyz;vSet=l.w;vec3 w=vW;w.y*=uFlip;gl_Position=uVP*vec4(w,1.);}`;
const SIGNF = HEAD + TONE + GROUND + `in vec2 vU;in vec3 vW;in float vSet;flat in float vN;out vec4 o;uniform sampler2D uArtA,uArtB;uniform float uPow[6],uSweep,uExpo,uFlip,uHalo;uniform vec3 uKey,uLed,uEye;uniform vec2 uPerM;
void main(){float w=gl_FragCoord.x-uSweep;if(w>=0.)discard;vec3 V=normalize(uEye-vW);vec2 d=vec2(V.x*vN,-V.y)/max(abs(V.z),.2)*uPerM*.001;float r=texture(uArtA,vU+d*5.).r,h=texture(uArtB,vU).r,side=0.;h=h*h+(hash(gl_FragCoord.xy)-.5)/255.;for(int i=0;i<5;i++)side=max(side,texture(uArtA,vU+d*float(i)).r);
 vec3 p=vec3(.084,.020,.150),c=p*(uKey*uPow[0]*1.05+uLed*(.10*uPow[3]+.16*uHalo))+uKey*.018*uPow[0];
 vec3 g=uLed*h*uHalo*vec3(.80,.66,.52)*1.35;float a=max(r,side*.92);c*=mix(.42,1.,r);
 vec3 t=tone(c*uExpo),b=tone(g*uExpo);float k=uFlip<0.?.34*exp(-vW.y*2.6):1.;o=vec4((t*a+b*(1.-a))*k,a*k);}`;
const BLUR = HEAD + `in vec2 vQ;out vec4 o;uniform sampler2D uT;uniform vec2 uD;void main(){vec2 u=vQ*.5+.5;vec3 c=texture(uT,u).rgb*.1964;c+=(texture(uT,u+uD*1.4118).rgb+texture(uT,u-uD*1.4118).rgb)*.2969;c+=(texture(uT,u+uD*3.2941).rgb+texture(uT,u-uD*3.2941).rgb)*.0945;c+=(texture(uT,u+uD*5.1765).rgb+texture(uT,u-uD*5.1765).rgb)*.0104;o=vec4(c,1.);}`;
const SHINE = HEAD + `in vec2 vQ;out vec4 o;uniform sampler2D uT,uT2;uniform vec4 uBeam;uniform float uGain,uPx;float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
void main(){vec2 u=vQ*.5+.5;vec3 c=(texture(uT,u).rgb*.55+texture(uT2,u).rgb*.75)*uGain;float d=abs(gl_FragCoord.x-uBeam.x)/uPx,v=ss(uBeam.y,uBeam.y+90.*uPx,gl_FragCoord.y)*ss(uBeam.z,uBeam.z-90.*uPx,gl_FragCoord.y);c+=(vec3(1.,.80,.50)*ss(1.3,.3,d)+vec3(1.,.66,.30)*(.30*exp(-d/7.)+.10*exp(-d/40.)))*v*uBeam.w;o=vec4(c,0.);}`;
// oak, laid flat with a straight grain, and white quartz: the finishes of the confirmed design, drawn on the graphics card
const FINISH = HEAD + `in vec2 vQ;out vec4 o;uniform int uK;uniform vec3 a,b,c;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}vec2 h2(vec2 p){float n=h1(p);return vec2(n,h1(p+n+17.3));}
float n(vec2 p,vec2 r){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(mod(i,r)),h1(mod(i+vec2(1,0),r)),f.x),mix(h1(mod(i+vec2(0,1),r)),h1(mod(i+vec2(1,1),r)),f.x),f.y);}
float fbm(vec2 p,vec2 r){float s=0.,w=.5;for(int i=0;i<5;i++){s+=w*n(p,r);p*=2.;r*=2.;w*=.5;}return s/.97;}
vec3 vor(vec2 p,float r){vec2 i=floor(p),f=fract(p);float d=9.,d2=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=h2(mod(i+g,r));float e=length(g+q-f);if(e<d){d2=d;d=e;id=h1(mod(i+g,r)+3.7);}else d2=min(d2,e);}return vec3(d,d2,id);}
void main(){vec2 p=vQ*.5+.5;vec3 col=a;float h=.5;
 if(uK==1){float w=fbm(p*vec2(3.,1.),vec2(3.,1.)),g=fbm(p*vec2(70.,2.)+vec2(w*3.,0.),vec2(70.,2.)),ring=.5+.5*sin((p.x*9.+w*2.6)*6.28318),pore=smoothstep(.62,.8,n(p*vec2(330.,14.),vec2(330.,14.)))*smoothstep(.35,.7,g),fine=n(p*vec2(420.,5.),vec2(420.,5.));col=mix(a,b,clamp(g*.75+ring*.28-.12+.18*(fine-.5),0.,1.));col=mix(col,c,pore*.42);h=.6-pore*.6+.25*fine;}
 else{float s=70.;vec3 v=vor(p*s,s);vec3 cc=mix(b,c,step(.6,v.z));float chip=(1.-smoothstep(.2,.42,v.x))*step(.55,v.z)*.55;col=mix(a,cc,chip*.8);col*=.97+.06*fbm(p*5.,vec2(5.));}
 o=vec4(sqrt(col),clamp(h,0.,1.));}`;

const b64 = s => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < a.length; i++) a[i] = t.charCodeAt(i); return a; };
const read = async f => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(f); return r; };

class Kiosk {
  constructor(canvas, opt = {}) {
    this.cv = canvas; this.opt = opt;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.keep });
    if (!gl) throw new Error('no 3D');
    this.s = 0; this.ink = 0; this.turn = 0; this.turnTo = 0; this.tip = 0; this.tipTo = 0; this.spin = 0; this.clock = 0; this.scale = 1; this.region = null; this.groups = {}; this.got = 0; this.dirty = true;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.dead = true; opt.fail && opt.fail(new Error('lost')); });
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.empty = gl.createVertexArray();
    this.P = { back: this.prog(FULL, BACK), line: this.prog(LINEV, LINEF) };
  }
  // a shader pair: started here, checked in made()
  begin(v, f) {
    const gl = this.gl, p = gl.createProgram(), hs = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([t, src]) => { const h = gl.createShader(t); gl.shaderSource(h, src); gl.compileShader(h); gl.attachShader(p, h); return h; });
    gl.linkProgram(p); return { p, hs };
  }
  made({ p, hs }) {
    const gl = this.gl;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(hs.map(h => gl.getShaderInfoLog(h)).join(' ') + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  prog(v, f) { return this.made(this.begin(v, f)); }
  async patient(q) { const gl = this.gl, x = gl.getExtension('KHR_parallel_shader_compile'); while (x && !this.dead && !gl.isContextLost() && !gl.getProgramParameter(q.p, x.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 30)); return this.dead ? null : this.made(q); }

  // -------------------------------------------------------------- reading files
  // the drawing comes first: it is small, so it can start at once while the rest is on its way
  async lines() {
    const list = await (await read('lines.json')).json(), gl = this.gl, a = [];
    for (const [part, kind, start, len, pts] of list) {
      const n = pts.length / 3, run = [0]; for (let i = 1; i < n; i++) run.push(run[i-1] + Math.hypot(pts[i*3]-pts[i*3-3], pts[i*3+1]-pts[i*3-2], pts[i*3+2]-pts[i*3-1])); const all = run[n-1] || 1;
      for (let i = 1; i < n; i++) a.push(...pts.slice(i*3-3, i*3+3).map(v => v / 1000), part, kind, start + len * run[i-1] / all, len * (run[i] - run[i-1]) / all);
    }
    const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
    [[0,3,0],[1,3,12],[2,4,24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); gl.vertexAttribDivisor(l, 1); }); gl.bindVertexArray(null);
    this.ink3 = { v, n: a.length / 10 }; this.dirty = true;
  }
  step() { this.got++; this.opt.progress && this.opt.progress(Math.min(1, this.got / 16)); }
  async pic(f) { const b = await (await read(f)).blob(), im = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); this.step(); return im; }
  tex(target) { const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(target, t); return t; }
  // one-channel pictures stacked on the graphics card. If a browser keeps only black, plain numbers go up instead
  stack(ims) {
    const gl = this.gl, S = ims[0].width, T = gl.TEXTURE_2D_ARRAY;
    const make = plain => { const t = this.tex(T); gl.texStorage3D(T, 1, gl.R8, S, S, ims.length); ims.forEach((im, i) => gl.texSubImage3D(T, 0, 0, 0, i, S, S, 1, gl.RED, gl.UNSIGNED_BYTE, plain ? this.numbers(im) : im)); return t; };
    let t = make(this.plain); if (this.plain === undefined) { this.plain = !this.arrived(t, S); if (this.plain) { gl.deleteTexture(t); t = make(true); } }
    ims.forEach(im => im.close && im.close());
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(T, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(T, k, gl.CLAMP_TO_EDGE); return t;
  }
  arrived(t, S) { const gl = this.gl, f = gl.createFramebuffer(), p = new Uint8Array(4 * 64 * 64); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, 0); let ok = gl.getError() === 0 && gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; if (ok) { gl.readPixels(S/2-32, S/2-32, 64, 64, gl.RGBA, gl.UNSIGNED_BYTE, p); ok = p.some((v, i) => i % 4 === 0 && v > 0); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); return ok; }
  numbers(im) { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(c.width * c.height); for (let i = 0; i < o.length; i++) o[i] = d[i*4]; return o; }
  flat(im, fmt, inner) {                                    // a normal picture, sharp at any distance
    const gl = this.gl, t = this.tex(gl.TEXTURE_2D); gl.texImage2D(gl.TEXTURE_2D, 0, inner, fmt, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); this.fine(gl.TEXTURE_2D); im.close && im.close(); return t;
  }
  fine(target) { const gl = this.gl, x = gl.getExtension('EXT_texture_filter_anisotropic'); x && gl.texParameterf(target, x.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(x.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
  finish(k, S, cols) {
    const gl = this.gl, P = this.P.fin, t = this.tex(gl.TEXTURE_2D), f = gl.createFramebuffer(); gl.texStorage2D(gl.TEXTURE_2D, Math.log2(S) + 1, gl.RGBA8, S, S);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, S, S); gl.useProgram(P.p); gl.uniform1i(P.u.uK, k); ['a','b','c'].forEach((n, i) => gl.uniform3fv(P.u[n], lin(cols[i])));
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f);
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); this.fine(gl.TEXTURE_2D); return t;
  }
  async load() {
    const gl = this.gl, shaders = Object.entries({ solid: [VERT, SOLID], floor: [FLOORV, FLOORF], sign: [SIGNV, SIGNF], blur: [FULL, BLUR], shine: [FULL, SHINE], fin: [FULL, FINISH] }).map(([n, c]) => [n, this.begin(...c)]);
    const mesh = (async () => {
      const [{ MeshoptDecoder: D }, list, info] = await Promise.all([import(new URL('../room/meshopt_decoder_reference.js', BASE).href), read('parts.json').then(r => r.json()), read('maps.json').then(r => r.json())]); if (this.dead) return; this.info = info[0];
      for (const g of list) {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const buf = (t, a) => { gl.bindBuffer(t, gl.createBuffer()); gl.bufferData(t, a, gl.STATIC_DRAW); }, at = (l, n, t, nz, st, o) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, t, nz, st, o); };
        const s = g.streams.map((st, i) => { const a = new Uint8Array(g.nv * st); D.decodeVertexBuffer(a, g.nv, st, b64(g.v[i])); return a; });
        buf(gl.ARRAY_BUFFER, s[0]); at(0, 4, gl.UNSIGNED_SHORT, true, 8, 0); buf(gl.ARRAY_BUFFER, s[1]); at(1, 4, gl.BYTE, true, 8, 0); at(2, 4, gl.UNSIGNED_BYTE, true, 8, 4); buf(gl.ARRAY_BUFFER, s[2]); at(3, g.lm ? 4 : 2, gl.UNSIGNED_SHORT, true, g.lm ? 8 : 4, 0); if (s[3]) { buf(gl.ARRAY_BUFFER, s[3]); at(4, 4, gl.UNSIGNED_BYTE, true, 8, 0); at(5, 4, gl.UNSIGNED_BYTE, true, 8, 4); }
        const ix = new Uint8Array(g.ni * 2); D.decodeIndexBuffer(ix, g.ni, 2, b64(g.i)); buf(gl.ELEMENT_ARRAY_BUFFER, ix); gl.bindVertexArray(null); this.groups[g.name] = { vao, n: g.ni, lo: g.lo, sz: g.sz, uv: g.uv, lit: g.lm ? 1 : 0 };
      }
      this.step(); this.signs();
    })();
    const light = Promise.all([0,1,2,3,4,5,6].map(i => this.pic(`l-${i}.webp`))).then(a => { if (!this.dead) this.lightT = this.stack(a); });
    const floor = Promise.all([0,1,2].map(i => this.pic(`f-${i}.webp`))).then(a => { if (!this.dead) this.floorT = this.stack(a); });
    const art = Promise.all(['art-a','art-b','laptop'].map(n => this.pic(n + '.webp'))).then(([a, b, l]) => { if (this.dead) return; const one = im => this.flat(im, gl.RGBA, gl.RGBA8); this.artA = one(a); this.artB = one(b); this.lapT = one(l); });
    await Promise.all([mesh, light, floor, art]); if (this.dead) return this;
    for (const [n, q] of shaders) this.P[n] = await this.patient(q); if (this.dead) return this;
    this.oakT = this.finish(1, 1024, ['#d9b382','#bb8d58','#8a5f36']); this.quartzT = this.finish(2, 512, ['#f1ece3','#ddd4c6','#c8bcaa']); this.step();
    this.ready = true; this.dirty = true; return this;
  }
  signs() {                                                 // three logos: front, back of the display, rear plate
    const gl = this.gl, r = this.info.art, a = [], q = (part, x0, x1, y0, y1, z, back, k) => { const [u, v, w, h] = r[k], P = [[x0,y0,0,1],[x1,y0,1,1],[x1,y1,1,0],[x0,y0,0,1],[x1,y1,1,0],[x0,y1,0,0]]; for (const [x, y, s, t] of back ? P.slice().reverse() : P) a.push(x, y, z, PARTS.indexOf(part), u + (back ? 1 - s : s) * w, v + t * h, back ? -1 : 1); };
    q('front', -.37, .37, .285, 1.085, .6512, false, 'front'); q('display', -.48, -.16, 1.12, 1.64, -.6612, true, 'mark'); q('plate', -.49, .49, .52, .88, -.6737, true, 'plate');
    const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); gl.bindVertexArray(null); this.signV = { v, n: a.length / 7 };
    this.perM = [r.front[2] / .74, r.front[3] / .80];
  }

  // -------------------------------------------------------------- what the slider position means
  scene(s = this.s) {
    const i = Math.min(2, Math.floor(s)), t = s - i, A = STAGE[i], B = STAGE[i+1], o = {}, k = i === 0 ? soft(span(t, 0, .82)) : soft(t);
    for (const n of ['yaw','pitch','near']) o[n] = mix(A[n], B[n], k); const spot = q => this.roomy && q.roomAt || q.at; o.at = mix3(spot(A), spot(B), k); const room = q => this.roomy && q.roomAt ? [this.roomy, 1.42] : q.half;   // on a wide page the names stand beside the parts
    o.half = mix3(room(A), room(B), k);
    const a = clamp(s), b = clamp(s - 1), c = clamp(s - 2);
    o.size = 1 - span(a, 0, .10);                           // size lines belong to the flat drawing only
    o.paper = soft(span(a, .06, .45));                      // faint shading while the lines stand up
    o.sweep = span(a, .52, .96);                            // the line of light that turns lines into finishes
    o.part = {}; o.show = {}; const apart = soft(span(a, .22, .86));
    for (const p of PARTS) { const [h0, h1] = HOME[p], h = s > 1 ? land(span(b, h0, h1)) : 0, e = LATE.has(p) ? 1 - h : apart * (1 - h); o.part[p] = [...APART[p].map(v => v * e), LATE.has(p) ? soft(h) : 1 - soft(clamp(e * 1.25))]; o.show[p] = LATE.has(p) ? span(b, h0, h0 + (h1 - h0) * .5) : 1; }
    o.loose = soft(span(b, .80, 1));                        // the shadows of chair, laptop and plant arrive with them
    o.door = -.95 * (1 - (s > 1 ? land(span(b, .70, .92)) : 0)) * apart;
    const on = (f, g) => soft(span(c, f, g)); o.key = mix(1, .42, on(0, .55)); o.led = [on(.18, .45), on(.36, .62), on(.52, .76), on(.68, .92)]; o.halo = on(.66, .95); o.screen = mix(.10, 1.0, on(.50, .76)); o.night = on(0, .7);
    return o;
  }
  // the camera: the kiosk always sits in the middle of the part of the page kept free for it
  camera(o) {
    const W = this.cv.width, H = this.cv.height, k = W / (this.cw || W), r = this.region || { x: 0, y: 0, w: W / k, h: H / k }, free = clamp(this.s * 2.5);
    const yaw = (o.yaw + (this.turn + this.spin) * free) * rad, pitch = clamp(o.pitch + this.tip * free, 0, 70) * rad, inv = Math.max(o.near, 1 / 60), d = 1 / inv;
    const f = [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], eye = o.at.map((v, i) => v - f[i] * d), s = norm(cross(f, [0,1,0])), u = cross(s, f);
    const px = Math.min(r.w / (2 * o.half[0]), r.h / (2 * o.half[1])) * k, cx = (r.x + r.w / 2) * k, cy = H - (r.y + r.h / 2) * k, n = Math.max(.05, d - 3.4), z = d + 4.2, q = n / d / px;
    const l = -cx * q, R = (W - cx) * q, b = -cy * q, t = (H - cy) * q;
    const PM = new Float32Array([2*n/(R-l),0,0,0, 0,2*n/(t-b),0,0, (R+l)/(R-l),(t+b)/(t-b),-(z+n)/(z-n),-1, 0,0,-2*z*n/(z-n),0]);
    const VM = new Float32Array([s[0],u[0],-f[0],0, s[1],u[1],-f[1],0, s[2],u[2],-f[2],0, -dot(s,eye),-dot(u,eye),dot(f,eye),1]);
    return { VP: mul(PM, VM), eye, cx, cy, px, k };
  }

  // -------------------------------------------------------------- drawing
  draw() {
    const gl = this.gl, W = this.cv.width, H = this.cv.height; if (this.dead || !W || !H) return;
    const o = this.scene(), m = this.camera(o), P = this.P, full = this.ready, r = this.region || { x: 0, y: 0, w: W / m.k, h: H / m.k }; this.last = { m, o };
    const sweep = !full ? -1e5 : o.sweep <= 0 ? -1e5 : o.sweep >= 1 ? 1e5 : mix(r.x * m.k - 20 * m.k, Math.min(W, (r.x + r.w) * m.k) + 80 * m.k, o.sweep);
    const br = .5 - .5 * Math.cos(this.clock * Math.PI * 2 / 10), wave = o.night * (this.calm ? 0 : 1), pow = [o.key, o.key, ...o.led.map((v, i) => v * [2.0, 2.3, 1.5, 6.0][i] * (1 - .13 * wave * (1 - br)))], lit = [0, 0, ...o.led];
    const parts = new Float32Array(56), show = new Float32Array(14); PARTS.forEach((p, i) => { parts.set(o.part[p], i * 4); show[i] = o.show[p]; });
    const bg0 = mix3(hex('#4d2b61'), hex('#331a42'), o.night), bg1 = mix3(hex('#2c1639'), hex('#170b1f'), o.night);
    const use = p => { gl.useProgram(p.p); const u = p.u; gl.uniformMatrix4fv(u.uVP ?? null, false, m.VP); if (u.uC) { gl.uniform2f(u.uC, m.cx, m.cy); gl.uniform1f(u.uRad, Math.max(W, H) * .62); gl.uniform3fv(u.uBg0, bg0); gl.uniform3fv(u.uBg1, bg1); } if (u.uPart) gl.uniform4fv(u.uPart, parts); if (u.uShow) gl.uniform1fv(u.uShow, show); if (u.uDoor) gl.uniform3f(u.uDoor, HINGE[0], HINGE[1], o.door); if (u.uSweep) gl.uniform1f(u.uSweep, sweep); if (u.uPow) gl.uniform1fv(u.uPow, pow); if (u.uOn) gl.uniform1fv(u.uOn, lit); if (u.uEye) gl.uniform3fv(u.uEye, m.eye); if (u.uKey) gl.uniform3fv(u.uKey, mix3([1.0, .955, .90], [1.0, .90, .84], o.night)); if (u.uLed) gl.uniform3f(u.uLed, 1.0, .66, .33); if (u.uExpo) gl.uniform1f(u.uExpo, this.expo ?? 1); return u; };
    const bind = (n, target, t, loc) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(target, t); if (loc) gl.uniform1i(loc, n); };
    const flood = () => { gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const solids = (flip, glow) => {
      const u = use(P.solid); if (glow) gl.uniform1f(u.uSweep, sweep / 4); gl.uniform1f(u.uFlip, flip); gl.uniform1i(u.uGlow, glow); gl.uniform1f(u.uPaper, o.paper); gl.uniform1f(u.uT, this.clock); gl.uniform1f(u.uBreath, br); gl.uniform1f(u.uScreen, o.screen); gl.uniform1f(u.uLoose, o.loose); gl.uniform1fv(u.uPeak, this.info.light); gl.uniform4fv(u.uScr, this.info.art.screen); gl.uniform4fv(u.uMat, this.table ??= new Float32Array(MATS.flatMap(x => [...lin(x[1]), x[2]]))); gl.uniform2fv(u.uMat2, this.table2 ??= new Float32Array(MATS.flatMap(x => [x[3], x[4]])));
      bind(0, gl.TEXTURE_2D_ARRAY, this.lightT, u.uLight); bind(1, gl.TEXTURE_2D, this.oakT, u.uOak); bind(2, gl.TEXTURE_2D, this.quartzT, u.uQuartz); bind(3, gl.TEXTURE_2D, this.artA, u.uArtA); bind(4, gl.TEXTURE_2D, this.artB, u.uArtB); bind(5, gl.TEXTURE_2D, this.lapT, u.uLap);
      for (const n of ['A','B','E']) { if (n === 'B' && o.show.chair <= 0) continue; const g = this.groups[n]; gl.uniform1i(u.uLit, g.lit); gl.uniform3fv(u.uLo, g.lo); gl.uniform3fv(u.uSz, g.sz); gl.uniform4fv(u.uUV, g.uv); gl.bindVertexArray(g.vao); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, 0); }
    };
    const signs = flip => { const u = use(P.sign); gl.uniform1f(u.uFlip, flip); gl.uniform1f(u.uHalo, o.halo * (1 - .13 * wave * (1 - br))); gl.uniform2fv(u.uPerM, this.perM); bind(3, gl.TEXTURE_2D, this.artA, u.uArtA); bind(4, gl.TEXTURE_2D, this.artB, u.uArtB); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(this.signV.v); gl.drawArrays(gl.TRIANGLES, 0, this.signV.n); gl.depthMask(true); gl.disable(gl.BLEND); };

    const shine = full && (o.led[0] > 0 || (o.sweep > 0 && o.sweep < 1));
    if (shine) this.glow(solids, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); use(P.back); flood(); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
    if (full) {
      if (o.sweep > 0) {                                    // the floor: a faint mirror picture, the shadow, and the light that falls on it
        solids(-1, 0); signs(-1);
        const u = use(P.floor); gl.uniform1fv(u.uPeak, this.info.floor); gl.uniform1f(u.uDark, .82); bind(6, gl.TEXTURE_2D_ARRAY, this.floorT, u.uFloor); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      gl.clear(gl.DEPTH_BUFFER_BIT); solids(1, 0); signs(1);
    }
    if (this.ink3 && o.sweep < 1) {
      const u = use(P.line); gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uInk, this.s > 0 ? 1.1 : this.ink * 1.02); gl.uniform1f(u.uWide, (this.thick || 1.5) * m.k); gl.uniform1f(u.uFine, this.fineLines === false ? 0 : 1); gl.uniform1f(u.uLift, .006); gl.uniform1f(u.uAll, full ? 1 : 0); gl.uniform1f(u.uSize, o.size); gl.uniform1f(u.uInkA, 1); gl.uniform3fv(u.uCol, [...hex('#f3eee6'), ...hex('#d8b4f0'), ...hex('#e2b878')]);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); if (!full) gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.ink3.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.ink3.n); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    }
    if (shine) {
      const u = use(P.shine), on = o.sweep > 0 && o.sweep < 1; bind(0, gl.TEXTURE_2D, this.G[0].t, u.uT); bind(1, gl.TEXTURE_2D, this.G[3].t, u.uT2); gl.uniform1f(u.uGain, 1); gl.uniform1f(u.uPx, m.k); gl.uniform4f(u.uBeam, sweep, H - (r.y + r.h) * m.k - 30 * m.k, H - r.y * m.k + 30 * m.k, on ? soft(clamp(Math.min(o.sweep, 1 - o.sweep) * 9)) : 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST); flood(); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null);
  }
  glow(solids, W, H) {                                      // only what shines, small and blurred twice, laid over the picture at the end
    const gl = this.gl, w = Math.max(8, Math.round(W / 4)), h = Math.max(8, Math.round(H / 4));
    if (!this.G || this.G.w !== w || this.G.h !== h) { if (this.G) this.G.forEach(g => { gl.deleteTexture(g.t); gl.deleteFramebuffer(g.f); }); const mk = (a, b, depth) => { const t = this.tex(gl.TEXTURE_2D), f = gl.createFramebuffer(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, a, b); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (depth) { const d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, a, b); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); } return { t, f, a, b }; }; const a2 = Math.max(4, w >> 1), b2 = Math.max(4, h >> 1); this.G = [mk(w, h, true), mk(w, h), mk(a2, b2), mk(a2, b2)]; this.G.w = w; this.G.h = h; }
    const [g0, g1, g2, g3] = this.G, u = this.P.blur.u; gl.bindFramebuffer(gl.FRAMEBUFFER, g0.f); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); solids(1, 1);
    gl.disable(gl.DEPTH_TEST); gl.useProgram(this.P.blur.p); gl.uniform1i(u.uT, 0); gl.bindVertexArray(this.empty);
    const pass = (from, to, x, y) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.a, to.b); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform2f(u.uD, x / from.a, y / from.b); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    pass(g0, g2, 1, 0); pass(g2, g3, 0, 1); pass(g3, g2, 2.2, 0); pass(g2, g3, 0, 2.2); pass(g3, g2, 3.4, 0); pass(g2, g3, 0, 3.4);
    pass(g0, g1, 1, 0); pass(g1, g0, 0, 1); gl.enable(gl.DEPTH_TEST);
  }
  size(dpr = Math.min(devicePixelRatio || 1, 2)) {
    const r = this.cv.getBoundingClientRect(); this.cw = r.width || 1; let k = dpr * this.scale; const cap = 2.6e6; if (r.width * r.height * k * k > cap) k = Math.sqrt(cap / (r.width * r.height));
    const w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k)); if (w !== this.cv.width || h !== this.cv.height) { this.cv.width = w; this.cv.height = h; } this.dirty = true;
  }
  frame(dt) {                                               // moves on by dt milliseconds and draws if anything changed
    if (this.dead) return false; let busy = false; const e = 1 - Math.exp(-dt / 130);
    for (const [a, b] of [['turn','turnTo'],['tip','tipTo']]) { const d = this[b] - this[a]; if (Math.abs(d) > .01) { this[a] += d * e; busy = true; } }
    if (!this.calm && this.s > 2.02) { this.clock += dt / 1000; busy = true; }
    if (busy || this.dirty) { this.dirty = false; this.draw(); return true; } return false;
  }
  // where a point of a part is on the page, in CSS pixels
  at(p, part) { if (!this.last) return null; const { m, o } = this.last, l = part ? o.part[part] : [0,0,0], v = m.VP, x = p[0]+l[0], y = p[1]+l[1], z = p[2]+l[2], w = v[3]*x+v[7]*y+v[11]*z+v[15]; return [((v[0]*x+v[4]*y+v[8]*z+v[12])/w*.5+.5) * this.cv.width / m.k, (.5-(v[1]*x+v[5]*y+v[9]*z+v[13])/w*.5) * this.cv.height / m.k]; }
  free() { this.dead = true; this.ready = false; const x = this.gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); }
}
Kiosk.PARTS = PARTS;
return Kiosk;
})();
