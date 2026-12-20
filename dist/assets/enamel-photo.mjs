const enamelByte=n=>Math.max(0,Math.min(255,n));
const enamelUnit=n=>Math.max(0,Math.min(1,n));
const enamelLuma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const enamelMask=(r,g,b)=>enamelUnit((r-b-5)/14)*enamelUnit((34-(r-g))/16)*enamelUnit((r+g+b-190)/100);
const enamelQuantile=(a,q)=>a[Math.round((a.length-1)*q)];

// Ignore red gum, dark embrasures and clipped glare. Keep the middle tone and
// dynamic range separate so a phone's exposure does not wash out the anatomy.
const readsAsEnamel=(a,y,rg,gb)=>!(a<225||y<80||y>244||rg>61||rg<-9||gb>62||gb<-9||rg+gb>115||rg>gb*1.7+17);
export function readEnamelReference(data){
 const pool=[];
 for(let i=0;i<data.length;i+=4){
  const [r,g,b,a]=data.subarray(i,i+4),y=enamelLuma(r,g,b),rg=r-g,gb=g-b;
  if(!readsAsEnamel(a,y,rg,gb))continue;
  pool.push([y,rg,gb]);
 }
 if(pool.length<16||pool.length<data.length/4*.16)return null;
 const channels=[0,1,2].map(k=>pool.map(p=>p[k]).sort((a,b)=>a-b)),ys=channels[0];
 return {y:enamelQuantile(ys,.54),rg:enamelQuantile(channels[1],.5),gb:enamelQuantile(channels[2],.5),contrast:enamelQuantile(ys,.9)-enamelQuantile(ys,.15)};
}

export function enamelPhotoDetail(data,size){
 const deltas=new Int8Array(size*size);let key=0;
 for(let i=0;i<deltas.length;i++){
  const x=i%size,y=Math.floor(i/size),j=i*4;let sum=0,n=0;
  if(data[j+3]<220)continue;
  const raw=enamelLuma(data[j],data[j+1],data[j+2]);
  if(raw<100||data[j]-data[j+1]>(data[j+1]-data[j+2])*1.8+21)continue;
  for(let yy=Math.max(0,y-3);yy<=Math.min(size-1,y+3);yy++){
   for(let xx=Math.max(0,x-3);xx<=Math.min(size-1,x+3);xx++){
    const at=(yy*size+xx)*4;if(data[at+3]<220)continue;
    sum+=enamelLuma(data[at],data[at+1],data[at+2]);n++;
   }
  }
  deltas[i]=Math.max(-18,Math.min(26,Math.round(raw-sum/Math.max(n,1))));key=Math.imul(key,31)+deltas[i]|0;
 }
 return {size,deltas,key};
}

const smooth01=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const clampNumber=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const medianOfList=list=>{if(!list.length)return 0;const s=Float32Array.from(list).sort();return s[s.length>>1];};

// CIE L*a*b* (D65) with the same constants as scripts/calibrate-cases.py, so the app and the calibration report talk about the same colours.
const LINEAR=new Float32Array(256).map((_,i)=>{const c=i/255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);});
const labCurve=t=>t>216/24389?Math.cbrt(t):(24389/27*t+16)/116;
const labCurveInverse=f=>{const c=f*f*f;return c>216/24389?c:(116*f-16)/(24389/27);};
// linear light -> sRGB byte through a 16k-entry table (within a tenth of a byte of the formula; this runs three times per sprite pixel)
const GAMMA_STEPS=16384;
const GAMMA=new Uint8Array(GAMMA_STEPS+1).map((_,i)=>{const c=i/GAMMA_STEPS;return enamelByte(Math.round(255*(c<=.0031308?12.92*c:1.055*Math.pow(c,1/2.4)-.055)));});
const gammaByte=v=>GAMMA[v<=0?0:v>=1?GAMMA_STEPS:Math.round(v*GAMMA_STEPS)];
export function rgbToLab(r,g,b){
 const R=LINEAR[enamelByte(Math.round(r))],G=LINEAR[enamelByte(Math.round(g))],B=LINEAR[enamelByte(Math.round(b))];
 const fx=labCurve((.4124564*R+.3575761*G+.1804375*B)/.95047),fy=labCurve(.2126729*R+.7151522*G+.0721750*B),fz=labCurve((.0193339*R+.1191920*G+.9503041*B)/1.08883);
 return [116*fy-16,500*(fx-fy),200*(fy-fz)];
}
export function labToRgb(L,a,b){
 const fy=(L+16)/116,X=labCurveInverse(fy+a/500)*.95047,Y=labCurveInverse(fy),Z=labCurveInverse(fy-b/200)*1.08883;
 return [gammaByte(3.2404542*X-1.5371385*Y-.4985314*Z),gammaByte(-.9692660*X+1.8760108*Y+.0415560*Z),gammaByte(.0556434*X-.2040259*Y+1.0572252*Z)];
}
// The colour a neighbour reading stands for (y, rg and gb invert exactly to r, g, b), optionally nudged by a shade offset.
export function referenceLab(reference,correction=[0,0,0]){
 const g=reference.y-.2126*reference.rg+.0722*reference.gb;
 return rgbToLab(g+reference.rg+correction[0],g+correction[1],g-reference.gb+correction[2]);
}

// What the neighbouring teeth look like at one height between the gum and the biting edge: the median L*, a* and b* of their enamel pixels.
export function enamelBandLevel(data){
 const levels=[],reds=[],yellows=[];
 for(let i=0;i<data.length;i+=4){
  const r=data[i],g=data[i+1],b=data[i+2],y=enamelLuma(r,g,b),rg=r-g,gb=g-b;
  if(!readsAsEnamel(data[i+3],y,rg,gb))continue;
  const lab=rgbToLab(r,g,b);levels.push(lab[0]);reds.push(lab[1]);yellows.push(lab[2]);
 }
 return levels.length<10?null:{L:medianOfList(levels),a:medianOfList(reds),b:medianOfList(yellows),n:levels.length};
}
// bands: [{f, L, a, b, n}] with f = 0 at the gum margin and 1 at the biting edge. Needs four usable heights, else the crown keeps its own shading.
export function readEnamelProfile(bands){
 const ok=bands.filter(b=>b&&Number.isFinite(b.L)&&Number.isFinite(b.a)&&Number.isFinite(b.b)&&b.n>=10).sort((p,q)=>p.f-q.f);
 if(ok.length<4)return null;
 // a median of three keeps one patch of glare or shadow from bending the whole profile
 const calm=name=>ok.map((b,i)=>i===0||i===ok.length-1?b[name]:[ok[i-1][name],b[name],ok[i+1][name]].sort((p,q)=>p-q)[1]);
 const L=calm('L'),a=calm('a'),b=calm('b');
 let key=0;for(let i=0;i<L.length;i++)key=Math.imul(key,31)+Math.round(L[i])+Math.round(a[i])*7+Math.round(b[i])*13|0;
 return {f:ok.map(v=>v.f),L,a,b,key};
}
const profileOffset=(profile,channel,d,centre)=>{
 const {f}=profile,v=profile[channel],last=f.length-1;
 if(d<=f[0])return v[0]-centre;if(d>=f[last])return v[last]-centre;
 let k=1;while(f[k]<d)k++;
 return v[k-1]+(v[k]-v[k-1])*(d-f[k-1])/(f[k]-f[k-1])-centre;
};

// Natural-looking edges for a front crown/veneer sprite, measured from the sprite's own silhouette. The baked sprite has its
// neck (gum end) at the bottom and its biting edge at the top (neckAtBottom), so: a short feathered emergence at the gum end with a
// faint sulcus shadow and warm neck, and a cool translucent tint (not a see-through edge) at the biting edge. Colour matching is
// done afterwards by matchCrownColour().
export function shapeEdges(data,width,reference,neckAtBottom=true){
 const height=Math.floor(data.length/4/width);if(!width||height<8)return;
 const top=new Int32Array(width).fill(-1),bottom=new Int32Array(width).fill(-1),left=new Int32Array(height).fill(-1),right=new Int32Array(height).fill(-1);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){if(data[(y*width+x)*4+3]<48)continue;if(top[x]<0)top[x]=y;bottom[x]=y;if(left[y]<0)left[y]=x;right[y]=x;}
 let minX=width,maxX=0;for(let y=0;y<height;y++){if(left[y]>=0){minX=Math.min(minX,left[y]);maxX=Math.max(maxX,right[y]);}}
 const span=Math.max(8,maxX-minX);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4,a=data[i+3];if(a===0||top[x]<0)continue;
  const len=Math.max(6,bottom[x]-top[x]),t=(y-top[x])/len,side=Math.min(x-left[y],right[y]-x)/span;
  const along=neckAtBottom?1-t:t; // 0 at the gum end, 1 at the biting edge
  const emerge=smooth01(0,.07,along),sulcus=1-.06*(1-smooth01(0,.16,along)),glass=smooth01(.86,1,along),neck=1-smooth01(0,.5,along);
  let r=data[i]*sulcus,g=data[i+1]*sulcus,b=data[i+2]*sulcus;
  // warm dentin tone toward the neck, cool grey-blue translucency toward the biting edge
  r+=2.5*neck;g+=.5*neck;b-=5*neck;
  const c=.16*glass;r+=(150-r)*c;g+=(158-g)*c;b+=(162-b)*c;
  data[i]=Math.max(0,Math.min(255,r));data[i+1]=Math.max(0,Math.min(255,g));data[i+2]=Math.max(0,Math.min(255,b));
  data[i+3]=Math.round(a*emerge*(1-.1*glass)*smooth01(0,.035,side+.012));
 }
}

// Closed-loop colour match for a front crown/veneer sprite, in L*a*b*: measure the sprite as it is now, move its body to the
// neighbouring enamel (plus the chosen shade's offset), light it from the gum to the biting edge the way the neighbours are lit,
// keep shadows as warm as the tooth instead of grey, and tame blown-out highlights. Highlights keep most of their own lift.
export function matchCrownColour(data,width,reference,correction=[0,0,0],neckAtBottom=true){
 const n=data.length/4,height=Math.floor(n/width);if(!reference||!width||height<8)return;
 const L=new Float32Array(n),A=new Float32Array(n),B=new Float32Array(n),seen=new Uint8Array(n),bodyL=[],bodyA=[],bodyB=[],allL=[],allA=[],allB=[];
 for(let i=0;i<n;i++){
  const k=i*4,alpha=data[k+3];if(!alpha)continue;
  const lab=rgbToLab(data[k],data[k+1],data[k+2]);L[i]=lab[0];A[i]=lab[1];B[i]=lab[2];seen[i]=1;
  if(alpha>=200){
   seen[i]=2;allL.push(lab[0]);allA.push(lab[1]);allB.push(lab[2]);
   const r=data[k],g=data[k+1],b=data[k+2];
   if(readsAsEnamel(alpha,enamelLuma(r,g,b),r-g,g-b)){bodyL.push(lab[0]);bodyA.push(lab[1]);bodyB.push(lab[2]);}
  }
 }
 if(allL.length<64)return;
 // the same pixels the neighbours' reading is made from (no glare, deep shadow or gum), or all of the body when too few qualify
 const own=bodyL.length>=64?[bodyL,bodyA,bodyB]:[allL,allA,allB];
 const mL=medianOfList(own[0]),mA=medianOfList(own[1]),mB=medianOfList(own[2]),bodyChroma=medianOfList(own[1].map((v,i)=>Math.hypot(v,own[2][i])));
 const plain=referenceLab(reference),shaded=referenceLab(reference,correction),profile=reference.profile?.L?.length>=4?reference.profile:null;
 // the whole neighbouring tooth when we have measured it from gum to biting edge, else the one small patch that was read, plus the chosen shade's offset
 const whole=profile&&profile.a&&profile.b?[medianOfList(profile.L),medianOfList(profile.a),medianOfList(profile.b)]:profile?[medianOfList(profile.L),plain[1],plain[2]]:plain;
 const centre=whole[0],goal=[whole[0]+shaded[0]-plain[0],whole[1]+shaded[1]-plain[1],whole[2]+shaded[2]-plain[2]],goalL=goal[0];
 const dL=clampNumber(goalL-mL,-45,35),dA=clampNumber(goal[1]-mA,-14,14),dB=clampNumber(goal[2]-mB,-18,18);
 // the sprite's own median L*, a* or b* at each height (body pixels only, lightly smoothed), so that a real highlight is a pixel
 // brighter than its own row and a broadly lit area is not
 const counts=new Uint16Array(height);
 for(let y=0;y<height;y++){let c=0;for(let x=0;x<width;x++)if(seen[y*width+x]===2)c++;counts[y]=c;}
 let top=0,bottom=height-1;while(top<height&&counts[top]<8)top++;while(bottom>top&&counts[bottom]<8)bottom--;
 const tall=bottom-top>=24,line=new Float32Array(width);
 const rowMedians=values=>{
  const own=new Float32Array(height).fill(NaN),soft=new Float32Array(height);
  for(let y=top;y<=bottom;y++){if(counts[y]<8)continue;let c=0;for(let x=0;x<width;x++)if(seen[y*width+x]===2)line[c++]=values[y*width+x];own[y]=line.subarray(0,c).sort()[c>>1];}
  for(let y=top+1;y<=bottom;y++)if(Number.isNaN(own[y]))own[y]=own[y-1];
  for(let y=bottom-1;y>=top;y--)if(Number.isNaN(own[y]))own[y]=own[y+1];
  const radius=Math.max(2,Math.round(height*.015));
  for(let y=top;y<=bottom;y++){let sum=0,c=0;for(let k=Math.max(top,y-radius);k<=Math.min(bottom,y+radius);k++){sum+=own[k];c++;}soft[y]=sum/c;}
  return soft;
 };
 const smoothL=tall?rowMedians(L):new Float32Array(height).fill(mL);
 // light and colour it from the gum to the biting edge the way the neighbours are: the sprite's baked yellow-at-the-neck, pale-at-the-edge
 // gradient is replaced by the neighbours' own (in the photo that gradient can run either way)
 let relightL=null,relightA=null,relightB=null;
 if(profile&&tall){
  relightL=new Float32Array(height);relightA=new Float32Array(height);relightB=new Float32Array(height);
  const smoothA=profile.a&&profile.b?rowMedians(A):null,smoothB=smoothA?rowMedians(B):null;
  for(let y=top;y<=bottom;y++){
   const d=neckAtBottom?(bottom-y)/(bottom-top):(y-top)/(bottom-top);
   relightL[y]=clampNumber(.92*(profileOffset(profile,'L',d,whole[0])-(smoothL[y]-mL)),-24,50);
   if(smoothA){
    relightA[y]=clampNumber(.85*(profileOffset(profile,'a',d,whole[1])-(smoothA[y]-mA)),-6,6);
    relightB[y]=clampNumber(.85*(profileOffset(profile,'b',d,whole[2])-(smoothB[y]-mB)),-16,16);
   }
  }
 }
 const lift=Math.max(8,Math.min(22,(reference.contrast||40)*.4)),limit=goalL+lift;
 for(let i=0;i<n;i++){
  if(!seen[i])continue;
  const y=Math.floor(i/width),glare=smooth01(9,22,L[i]-smoothL[y]);
  const rl=relightL?relightL[y]:0,ra=relightA?relightA[y]:0,rb=relightB?relightB[y]:0;
  // a near-neutral pixel (a grey shadow, a pale reflection) must not be pushed through zero into the opposite hue (blue, green) by a
  // shift toward a less yellow or less red tooth: a shift that lowers a* or b* fades out with the pixel's own chroma, one that raises
  // them is applied in full, and the floor below brings dull pixels back toward the tooth's hue
  const own=bodyChroma>0?Math.min(1,Math.hypot(A[i],B[i])/(.7*bodyChroma)):1;
  const shiftA=(dA+ra)*(1-.6*glare),shiftB=(dB+rb)*(1-.6*glare);
  let l=L[i]+(dL+rl)*(1-.55*glare),a=A[i]+(shiftA<0?shiftA*own:shiftA),b=B[i]+(shiftB<0?shiftB*own:shiftB);
  // shadows keep at least most of the tooth's colour at that height instead of going grey
  const goalA=goal[1]+ra,goalB=goal[2]+rb,floorChroma=.82*Math.hypot(goalA,goalB),chroma=Math.hypot(a,b);
  if(chroma<floorChroma&&glare<.5){const pull=Math.min(1,(floorChroma-chroma)/floorChroma)*.8;a+=(goalA-a)*pull;b+=(goalB-b)*pull;}
  if(l<goalL-6)a+=Math.min(5,.12*(goalL-6-l));
  if(l>limit)l=limit+(l-limit)*.45;
  const rgb=labToRgb(l,a,b),k=i*4;data[k]=rgb[0];data[k+1]=rgb[1];data[k+2]=rgb[2];
 }
}
export function adaptEnamelPixels(data,reference,correction=[0,0,0],mixed=false,width=0,softMargin=false){
 const pool=[];
 for(let i=0;i<data.length;i+=16){
  const r=data[i],g=data[i+1],b=data[i+2];if(data[i+3]>220&&(!mixed||enamelMask(r,g,b)>.65))pool.push([enamelLuma(r,g,b),r-g,g-b]);
 }
 if(!pool.length)return;
 const pivot=[0,1,2].map(k=>enamelQuantile(pool.map(p=>p[k]).sort((a,b)=>a-b),.54));
 const dy=reference?Math.max(-59,Math.min(39,(reference.y-pivot[0])*.94)):0;
 const rg=reference?Math.max(-25,Math.min(28,(reference.rg-pivot[1])*.86)):0;
 const gb=reference?Math.max(-25,Math.min(27,(reference.gb-pivot[2])*.86)):0;
 const balance=.2126*rg-.0722*gb;
 const delta=[dy+rg-balance,dy-balance,dy-gb-balance];
 const contrast=reference?.contrast>0?Math.max(.92,Math.min(1.20,.94+reference.contrast/160)):1;
 const detail=reference?.detail,height=width?data.length/4/width:0;
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]===0)continue;
  const r=data[i],g=data[i+1],b=data[i+2],mask=mixed?enamelMask(r,g,b):1;if(mask<.01)continue;
  const y=enamelLuma(r,g,b),highlight=enamelUnit((y-205)/47),deep=enamelUnit((95-y)/35),mix=(1-.68*highlight)*(1-.3*deep)*mask;
  let grain=0,margin=0;
  if(width&&reference){
   const px=(i/4%width+.5)/width,py=(Math.floor(i/4/width)+.5)/height;
   if(detail){const tx=enamelUnit(px)*.999*detail.size,ty=enamelUnit(1-py)*.999*detail.size,x0=Math.floor(tx),y0=Math.floor(ty),x1=Math.min(detail.size-1,x0+1),y1=Math.min(detail.size-1,y0+1),t=tx-x0,u=ty-y0,ds=detail.deltas;
    grain=((ds[y0*detail.size+x0]*(1-t)+ds[y0*detail.size+x1]*t)*(1-u)+(ds[y1*detail.size+x0]*(1-t)+ds[y1*detail.size+x1]*t)*u)*.65;}
   if(softMargin)margin=enamelUnit((py-.81)/.17)*enamelUnit((reference.y-20-y)/45)*15;
  }
  for(let k=0;k<3;k++)data[i+k]=enamelByte(data[i+k]+mix*(delta[k]+correction[k]+(y-pivot[0])*(contrast-1))+mask*(grain+margin*(1-k*.15)));
 }
 if(softMargin&&width){shapeEdges(data,width,reference);matchCrownColour(data,width,reference,correction);}
}
