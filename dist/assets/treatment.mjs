// Treatment steps drawn on the patient's photo: scaling, composite, then crown or veneer.
//
// Realistic enamel comes from three healthy teeth of the app's own fictional photo (central, lateral, canine; mirrored for
// the other side). Each one is fitted to the tooth marked by the user, recoloured to the enamel of the patient, and:
//  - for a composite, laid only where the tooth is decayed, dark or missing; healthy enamel stays as photographed;
//  - for a crown or veneer, laid over the whole tooth, with a thin gum border recoloured to the patient's gum.
// Scaling replaces the yellow-brown colour of deposits by the enamel colour. It does not repair cavities.
//
// Pure functions on RGBA arrays. The pictures are possible appearances, never a design or a prediction.
import {labPlanes} from './edge-repair.mjs?v=0.23';

const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const median=list=>{if(!list.length)return 0;const s=Float64Array.from(list).sort();return s[s.length>>1];};

export const UPPER_TEETH=[13,12,11,21,22,23];
// Outlines in pixels of the 768 x 1024 mouth half of demo-phone.webp
const RAW={
 1:[[398.8,474.7],[399.9,486.8],[400.8,500.3],[400.8,516.1],[396.4,532.1],[385.8,544.8],[370,549.8],[354.2,551.4],[338.9,552.8],[323.6,551.9],[307.2,551.2],[291.4,545.9],[280.7,532.9],[277.6,515.7],[277.1,500.3],[277.6,486.9],[278.9,474.7],[281.2,463.2],[283.5,451.7],[286,439.4],[290.5,426.3],[298.2,413.8],[309.3,403.1],[323.7,398.2],[338.9,398.2],[353.2,402.7],[365.7,410],[376,419.2],[382.8,430.9],[386.9,442.7],[390.4,453.4],[394,463.8]],
 2:[[237.5,416.7],[218.8,422.9],[206.3,443.8],[199.2,475],[198.3,504.2],[202.1,525],[216.7,537.5],[237.5,540.4],[262.5,537.5],[273.3,525],[275.8,491.7],[275,466.7],[264.6,443.8],[252.1,422.9]],
 3:[[147.9,408.3],[135.4,420.8],[130.4,445.8],[129.2,479.2],[131.3,504.2],[141.7,525],[162.5,538.8],[179.2,531.3],[190.8,514.6],[194.2,483.3],[189.6,454.2],[177.1,429.2],[162.5,412.5]]
};
function curve(P){let q=P;for(let k=0;k<3;k++){const o=[];for(let i=0;i<q.length;i++){const a=q[i],b=q[(i+1)%q.length];o.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75]);}q=o;}return q;}
const box=P=>{const x=P.map(p=>p[0]),y=P.map(p=>p[1]);return {x0:Math.min(...x),x1:Math.max(...x),y0:Math.min(...y),y1:Math.max(...y)};};
// Central incisors are a little fuller towards the biting edge than in the source photo
const fuller=(k,depth)=>+k===1?1+.13*smooth(.5,.95,depth):1;
// Replacement teeth rest on the ridge and touch their neighbours, so their necks are wider than those of a natural tooth
const neckWide=(item,d)=>1+(item.full??0)*(1-smooth(.05,.62,d));
const unitOf=item=>item.outline??SHAPES[item.n%10].unit.map(([x,y])=>[clamp(x+Math.sign(x)*(.5-Math.abs(x))*Math.min(1,Math.abs(x)/.3)*(neckWide(item,y)-1)*1.6,-.5,.5),y]);
const SHAPES=Object.fromEntries(Object.entries(RAW).map(([k,P])=>{const c=curve(P),b=box(c),w=b.x1-b.x0,h=b.y1-b.y0;return [k,{...b,w,h,ratio:w/h,unit:c.map(([x,y])=>{const d=(y-b.y0)/h;return [clamp((x-(b.x0+b.x1)/2)/w*fuller(k,d),-.5,.5),d];})}];}));
SHAPES[4]={...SHAPES[3]};SHAPES[5]={...SHAPES[3]};SHAPES[6]={...SHAPES[3]};
export const naturalOutline=n=>SHAPES[n%10].unit;
export const naturalRatio=n=>SHAPES[n%10].ratio;

function sample(im,x,y,out){
 const {data,width:W,height:H}=im;x=clamp(x,0,W-1.001);y=clamp(y,0,H-1.001);
 const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0,i=(y0*W+x0)*4,X=x0+1<W?4:0,Y=y0+1<H?W*4:0;
 for(let c=0;c<3;c++)out[c]=(data[i+c]*(1-fx)+data[i+X+c]*fx)*(1-fy)+(data[i+Y+c]*(1-fx)+data[i+Y+X+c]*fx)*fy;
}
// Signed distance to a closed outline (positive outside), and its nearest point
function toOutline(S,x,y,near){
 let best=1e18,odd=false;for(let k=0,j=S.length-1;k<S.length;j=k++){const A=S[j],B=S[k],ex=B[0]-A[0],ey=B[1]-A[1],t=clamp(((x-A[0])*ex+(y-A[1])*ey)/(ex*ex+ey*ey||1),0,1),qx=A[0]+t*ex,qy=A[1]+t*ey,D=(x-qx)**2+(y-qy)**2;
  if(D<best){best=D;near[0]=qx;near[1]=qy;}if((A[1]>y)!==(B[1]>y)&&x<(B[0]-A[0])*(y-A[1])/(B[1]-A[1])+A[0])odd=!odd;}
 return Math.sqrt(best)*(odd?-1:1);
}
// Usual enamel and gum colour of a photo
export function photoColours(im){
 const {data,width:W,height:H}=im,step=Math.max(1,Math.round(Math.sqrt(W*H/60000))),px=[];
 for(let y=0;y<H;y+=step)for(let x=0;x<W;x+=step){const i=(y*W+x)*4;px.push(data[i],data[i+1],data[i+2],255);}
 const n=px.length/4,{L,A,B}=labPlanes(Uint8ClampedArray.from(px),n,1),e=[],g=[];
 for(let i=0;i<n;i++){if(L[i]>58&&L[i]<95&&A[i]<10&&A[i]>-4&&B[i]>5&&B[i]<36&&B[i]>A[i]*1.8+2)e.push(i);else if(L[i]>32&&L[i]<75&&A[i]>18&&B[i]>4&&B[i]<30&&B[i]<A[i]*1.05)g.push(i);}
 const mid=list=>[0,1,2].map(c=>median(list.map(i=>px[i*4+c])));
 // the better lit half of the enamel: the rest is mostly teeth in the shade of the cheeks
 const lit=median(e.map(i=>L[i])),half=e.filter(i=>L[i]>=lit),red=Float64Array.from(half.map(i=>A[i])).sort()[Math.floor(half.length*.7)],bright=half.filter(i=>A[i]<=red); // glare on the gum is redder than enamel
 return {enamel:e.length>n*.004?mid(bright):[214,200,178],gum:g.length>n*.01?mid(g):null,found:e.length>n*.004};
}
// Enamel colour next to the crowns: they all take the same one, from the teeth beside them
export function crownColours(im,crowns,colours){
 const {data,width:W,height:H}=im;if(!crowns.length)return colours;let x0=W,x1=0,y0=H,y1=0;
 for(const c of crowns){const f=toothFrame(c,W,H);x0=Math.min(x0,f.a[0]-1.6*f.w);x1=Math.max(x1,f.a[0]+1.6*f.w);y0=Math.min(y0,f.a[1]+.2*f.h*f.v[1],f.a[1]+.9*f.h*f.v[1]);y1=Math.max(y1,f.a[1]+.2*f.h*f.v[1],f.a[1]+.9*f.h*f.v[1]);}
 x0=Math.max(0,Math.floor(x0));y0=Math.max(0,Math.floor(y0));const w=Math.min(W,Math.ceil(x1))-x0,h=Math.min(H,Math.ceil(y1))-y0;if(w<20||h<10)return colours;
 const part=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)part.set(data.subarray(((y+y0)*W+x0)*4,((y+y0)*W+x0+w)*4),y*w*4);
 const near=photoColours({data:part,width:w,height:h});return near.found?{...colours,enamel:near.enamel}:colours;
}
const labOf=c=>{const q=labPlanes(Uint8ClampedArray.of(c[0],c[1],c[2],255),1,1);return [q.L[0],q.A[0],q.B[0]];};
function blur(src,w,h,r){ // three box passes, close to a Gaussian
 let a=src,b=new Float32Array(w*h);r=Math.max(1,Math.round(r));
 for(let pass=0;pass<3;pass++){
  for(let y=0;y<h;y++){let s=0;const o=y*w;for(let x=-r;x<=r;x++)s+=a[o+clamp(x,0,w-1)];for(let x=0;x<w;x++){b[o+x]=s/(2*r+1);s+=a[o+Math.min(w-1,x+r+1)]-a[o+Math.max(0,x-r)];}}
  const c=pass?a:new Float32Array(w*h),sum=new Float64Array(w);for(let y=-r;y<=r;y++){const o=clamp(y,0,h-1)*w;for(let x=0;x<w;x++)sum[x]+=b[o+x];}
  for(let y=0;y<h;y++){const o=y*w,p=Math.min(h-1,y+r+1)*w,q=Math.max(0,y-r)*w;for(let x=0;x<w;x++){c[o+x]=sum[x]/(2*r+1);sum[x]+=b[p+x]-b[q+x];}} // row by row: much faster on a phone
  a=c;
 }
 return a;
}

// Groups of enamel-coloured pixels that are large and smooth enough to be teeth. Hair and skin glare fail on size or texture.
function keepTeeth(tooth,L,W,H,refL){
 const z=Math.max(1,Math.round(W/400)),w=Math.ceil(W/z),h=Math.ceil(H/z),n=w*h,part=new Float32Array(n),l=new Float32Array(n),l2=new Float32Array(n),c=new Float32Array(n);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,q=((y/z)|0)*w+((x/z)|0);c[q]++;part[q]+=tooth[i];l[q]+=L[i];l2[q]+=L[i]*L[i];}
 const ok=new Uint8Array(n);for(let q=0;q<n;q++){const m=l[q]/c[q],sd=Math.sqrt(Math.max(0,l2[q]/c[q]-m*m));ok[q]=part[q]/c[q]>.5&&m>refL-38&&sd<9?1:0;}
 const keep=new Uint8Array(n),seen=new Uint8Array(n);let total=0;
 for(let s=0;s<n;s++){if(!ok[s]||seen[s])continue;const list=[s];seen[s]=1;for(let t=0;t<list.length;t++){const q=list[t],x=q%w;for(const o of [x?q-1:-1,x<w-1?q+1:-1,q-w,q+w])if(o>=0&&o<n&&ok[o]&&!seen[o]){seen[o]=1;list.push(o);}}
  let inner=0;for(const q of list)if(ok[q-1]&&ok[q+1]&&ok[q-w]&&ok[q+w])inner++;
  if(list.length>n*.0022&&inner>list.length*.55){total+=list.length;for(const q of list)keep[q]=1;}}
 const mask=new Uint8Array(W*H),f=new Float32Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++)f[y*W+x]=keep[((y/z)|0)*w+((x/z)|0)];
 const wide=blur(f,W,H,W/90);for(let i=0;i<mask.length;i++)mask[i]=wide[i]>.08?1:0;return {mask,wide,share:total/n};
}

// The patient's own enamel, from its shaded parts to its brightest: 16 real colours of this photo, taken from the clean teeth
// (very yellow or dark ones left out). New teeth are lit with these colours only, so they carry the same light as their neighbours.
function enamelRamp(im,colours,f=null){
 const {data,width:W,height:H}=im,N=W*H,{L,A,B}=labPlanes(data,W,H),ref=labOf(colours.enamel),tooth=new Float32Array(N);
 for(let i=0;i<N;i++)if(L[i]>ref[0]-24&&A[i]<11&&B[i]>-1&&B[i]>A[i]*.6&&B[i]<ref[2]+9)tooth[i]=1;
 const {mask}=keepTeeth(tooth,L,W,H,ref[0]),core=blur(tooth,W,H,Math.max(1,W/170)),bins=Array.from({length:256},()=>[0,0,0,0]),u=f?f.len/f.teeth.length:0;let n=0;
 for(let i=0;i<N;i++){if(!mask[i]||core[i]<.985)continue;if(f){const dx=i%W-f.l[0],dy=((i/W)|0)-f.l[1],a=dx*f.e[0]+dy*f.e[1],b=dx*f.v[0]+dy*f.v[1];if(a<-.8*u||a>f.len+.8*u||b<-.4*f.tall||b>1.6*f.tall)continue;} // teeth at the back are darker
  const r=data[i*4],g=data[i*4+1],b=data[i*4+2],q=bins[Math.round(.299*r+.587*g+.114*b)];q[0]+=r;q[1]+=g;q[2]+=b;q[3]++;n++;}
 if(n<Math.max(150,N*.002))return f?enamelRamp(im,colours):null;
 const K=16,out=[];let seen=0,b=0,left=bins[0][3];
 for(let k=0;k<K;k++){const want=n*(.03+.95*(k+1)/K),c=[0,0,0,0];while(b<256&&seen<want){for(let z=0;z<4;z++)c[z]+=bins[b][z];seen+=bins[b][3];b++;}out.push(c[3]?c.slice(0,3).map(z=>z/c[3]):out.at(-1)??[...colours.enamel]);}
 return out;
}
// The patient's own healthy upper teeth near the span, each with its outline, to lend their real surface to the new teeth.
// Only whole, single, evenly coloured teeth count; touching teeth and broken ones are refused by their shape.
function ownTeeth(im,colours,f){
 const {data,width:W,height:H}=im,N=W*H,{L,A,B}=labPlanes(data,W,H),ref=labOf(colours.enamel),t=new Float32Array(N);
 for(let i=0;i<N;i++)if(L[i]>ref[0]-20&&A[i]<11&&B[i]>-1&&B[i]>A[i]*.6&&B[i]<ref[2]+12)t[i]=1;
 const m=blur(t,W,H,Math.max(1,W/700)),seen=new Uint8Array(N),out=[],want=(f.tall*.55)**2*.8;
 for(let s=0;s<N;s++){if(seen[s]||m[s]<.6)continue;const q=[s];seen[s]=1;let sx=0,sy=0;for(let k=0;k<q.length;k++){const i=q[k],x=i%W;sx+=x;sy+=(i-x)/W;for(const o of [x?i-1:-1,x<W-1?i+1:-1,i-W,i+W])if(o>=0&&o<N&&!seen[o]&&m[o]>=.6){seen[o]=1;q.push(o);}}
  if(q.length<want*.35)continue;const cx=sx/q.length,cy=sy/q.length,dy=(cx-f.l[0])*f.v[0]+(cy-f.l[1])*f.v[1]-f.bow(clamp((cx-f.l[0])*f.e[0]+(cy-f.l[1])*f.e[1],0,f.len));if(dy<-.1*f.tall||dy>.75*f.tall)continue;
  const own=new Set(q),R=[];for(let k=0;k<96;k++){const a=k/96*2*Math.PI,c=Math.cos(a),z=Math.sin(a);let r=1;while(r<W&&own.has(Math.round(cy+z*r)*W+Math.round(cx+c*r)))r++;R.push(r);}
  let area=0;for(let k=0;k<96;k++)area+=.5*R[k]*R[(k+1)%96]*Math.sin(2*Math.PI/96);const wide=R[0]+R[48],tall=R[24]+R[72],ratio=tall/wide,fill=area/q.length;
  const RR=R.map((_,k)=>(R[(k+95)%96]+2*R[k]+R[(k+1)%96])/4);let rough=0;for(let k=0;k<96;k++)rough+=Math.abs(RR[(k+3)%96]-RR[k])/RR[k];rough/=96;
  let l=0,a=0,b=0;for(const i of q){l+=L[i];a+=A[i];b+=B[i];}const z=q.length;out.push({cx,cy,R:RR,ratio,fill,rough,size:z,L:l/z,A:a/z,B:b/z,good:ratio>.95&&ratio<2.1&&fill>.9&&fill<1.12&&rough<.12});}
 return out;
}
// repeatable small variations, so that two neighbours are never copies of each other
const vary=(n,k)=>{const x=Math.sin(n*127.1+k*311.7)*43758.5453;return (x-Math.floor(x))*2-1;};
function softNoise(w,h,r,seed){let s=seed*7919+17;const a=new Float32Array(w*h);for(let i=0;i<a.length;i++){s=(Math.imul(s,1103515245)+12345)&0x7fffffff;a[i]=s/0x7fffffff-.5;}const b=blur(a,w,h,r);let v=0;for(const x of b)v+=x*x;v=Math.sqrt(v/b.length)||1;for(let i=0;i<b.length;i++)b[i]/=v;return b;}

// Step 1. Deposits are taken off, not tinted. The surface under them is rebuilt inwards from the clean enamel at their border
// (a membrane that also follows the weak relief of the tooth), so there is no seam and no paint patch. The colour is then evened
// over all the teeth, keeping their own light and shade.
// Brown tissue next to a dark cavity in an upper tooth is left as possible decay; at the necks of lower teeth it is taken as tartar.
// spots: places the dentist tapped because brown left there is tartar. keeps: places tapped because it is decay after all.
// Returns the picture and a mask (0 to 255) of what was cleaned.
// Without visible gum (a view from above, a single tooth) nothing is done: stains cannot be told from cavities there.
export function scaleTeeth(im,colours,strength=.8,spots=[],keeps=[]){
 const {data,width:W,height:H}=im,N=W*H;if(!colours.gum||colours.found===false)return {image:{data:new Uint8ClampedArray(data),width:W,height:H},mask:new Uint8Array(N),changed:0,warning:'no-gum'};
 const {L,A,B}=labPlanes(data,W,H),ref=labOf(colours.enamel),lum=(r,g,b)=>.299*r+.587*g+.114*b,E=lum(...colours.enamel),u=W/1500;
 const gl=colours.gum?labOf(colours.gum):[50,30,14],hue=Math.max(.7,1.35*gl[2]/Math.max(1,gl[1])),dark=ref[0]-31;
 // thresholds follow the patient: darker or browner gum, and a darker photo, must not be taken for decay
 let w=new Float32Array(N),cavity=new Float32Array(N),gum=new Float32Array(N),tooth=new Float32Array(N);
 for(let i=0;i<N;i++){
  const l=L[i],a=A[i],b=B[i],over=b-ref[2];
  gum[i]=smooth(gl[1]*.42,gl[1]*.62,a)*(1-smooth(hue*.95,hue*1.2,b/Math.max(1,a)))*smooth(gl[0]*.42,gl[0]*.6,l);
  if(l>ref[0]-46&&a<15&&b>1&&b>a*.8)tooth[i]=1;
  if((l<dark&&l>14&&b>8&&a>4&&b>a*hue&&a<30)||(l<dark+10&&a>17&&b>a*Math.max(1.25,hue)&&a>gl[1]*.55))cavity[i]=1;
  if(over>8&&l>28)w[i]=smooth(10.5,18,over)*smooth(38,50,l)*(1-smooth(24,32,a))*smooth(1.05,1.45,b/Math.max(1,a));
 }
 gum=blur(gum,W,H,Math.max(1,1.6*u));cavity=blur(cavity,W,H,5*u);const front=keepTeeth(tooth,L,W,H,ref[0]);const core=new Float32Array(N);for(let i=0;i<N;i++)core[i]=cavity[i]>.55?1:0;const around=blur(core,W,H,20*u);
 const gumWide=blur(gum,W,H,16*u),toothWide=blur(tooth,W,H,16*u),gumFar=blur(gum,W,H,34*u),shift=Math.round(.034*W),far=Math.round(.06*W),row=(f,i,d)=>{const j=i+d*W;return j<0||j>=N?0:f[j];};
 for(let i=0;i<N;i++){
  if(gum[i]>.9)continue;
  const below=Math.max(row(gumWide,i,shift),row(gumWide,i,shift>>1)),above=Math.max(row(gumWide,i,-shift),row(gumWide,i,-(shift>>1))),crown=Math.max(row(toothWide,i,-shift),row(toothWide,i,-far));
  const neck=smooth(.12,.4,below-above)*smooth(.2,.5,crown);
  // tartar sits near the gum; a deep stain far from it is a filling, a groove or a cavity, and stays
  w[i]*=(1-smooth(.03,.16,around[i])*(1-neck))*smooth(.015,.09,gumFar[i])*(L[i]<ref[0]-34?neck:1);
  if(neck>0){const dirt=Math.max(smooth(12,20,B[i]-ref[2]),smooth(20,31,ref[0]-L[i])*smooth(9,16,B[i])*smooth(hue,hue*1.35,B[i]/Math.max(1,A[i])));w[i]=Math.max(w[i],dirt*neck*(1-smooth(.15,.6,gum[i])));}
 }
 // only on and right beside teeth that were recognised: never on beard, lips, skin or the empty mouth
 for(let i=0;i<N;i++)w[i]*=smooth(.1,.3,front.wide[i]);
 const R=.022*W,each=(list,fn)=>{for(const [a,b] of list){const cx=a*W,cy=b*H;for(let y=Math.max(0,Math.floor(cy-R));y<Math.min(H,cy+R);y++)for(let x=Math.max(0,Math.floor(cx-R));x<Math.min(W,cx+R);x++)fn(y*W+x,1-smooth(.5,1,Math.hypot(x-cx,y-cy)/R));}};
 each(spots,(i,near)=>{w[i]=Math.max(w[i],near*(1-gum[i])*Math.max(smooth(4,11,B[i]-ref[2]),smooth(14,24,ref[0]-L[i])*smooth(3,8,B[i])));});
 each(keeps,(i,near)=>{w[i]*=1-near;});
 w=blur(w,W,H,Math.max(1,3*u));for(let i=0;i<N;i++)w[i]=smooth(.06,.4,w[i])*(1-smooth(.2,.75,gum[i]));
 // the rebuilt surface, solved on a smaller picture
 const z=Math.max(1,Math.round(W/750)),sw=Math.ceil(W/z),sh=Math.ceil(H/z),n=sw*sh,own=[0,1,2].map(()=>new Float32Array(n)),kind=new Uint8Array(n),count=new Float32Array(n),dirty=new Float32Array(n),clean=new Float32Array(n),pinkish=new Float32Array(n),light=new Float32Array(n);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,q=((y/z)|0)*sw+((x/z)|0);count[q]++;for(let c=0;c<3;c++)own[c][q]+=data[i*4+c];dirty[q]+=w[i];pinkish[q]+=gum[i];light[q]+=L[i];clean[q]+=tooth[i]*(L[i]>ref[0]-42&&w[i]<.02?1:0);}
 // teeth in the shade of the cheek count too: their necks are rebuilt in the same shade
 const ok=new Float32Array(n);
 for(let q=0;q<n;q++){for(let c=0;c<3;c++)own[c][q]/=count[q];if(dirty[q]/count[q]>.03)kind[q]=2;else if(clean[q]/count[q]>.6){kind[q]=1;ok[q]=1;}}
 // dark tartar often hides the gum edge: where it lies mostly among gum it uncovers gum. A yellow root stays a root: scaling does not make gum grow back.
 const okGum=new Float32Array(n);for(let q=0;q<n;q++)okGum[q]=pinkish[q]/count[q]>.85&&kind[q]===0?1:0;
 const share=new Float32Array(n);{const r1=Math.max(1,18*u/z),r2=Math.max(1,34*u/z),t1=blur(ok,sw,sh,r1),t2=blur(ok,sw,sh,r2),g1=blur(okGum,sw,sh,r1),g2=blur(okGum,sw,sh,r2);const black=new Float32Array(n);for(let q=0;q<n;q++)black[q]=kind[q]===2?smooth(24,36,ref[0]-light[q]/count[q]):0;const deep=blur(black,sw,sh,Math.max(1,11*u/z));
  for(let q=0;q<n;q++){const t=t1[q]+t2[q]*.35,g=g1[q]+g2[q]*.35;share[q]=t+g>1e-3?t/(t+g):1;share[q]=Math.max(share[q],1-smooth(.12,.4,deep[q]));if(kind[q]===2&&share[q]<.2)kind[q]=0;}}
 // tartar that filled the space between two teeth leaves a dark space when it goes: brown, tooth on both sides, gum just beyond
 let space=null;{const d=Math.max(1,Math.round(17*u/z)),near=blur(ok,sw,sh,Math.max(1,5*u/z)),pk=blur(okGum,sw,sh,Math.max(1,9*u/z)),g=new Float32Array(n);let any=0;
  for(let y=d;y<sh-d;y++)for(let x=d;x<sw-d;x++){const q=y*sw+x;if(kind[q]!==2)continue;const side=Math.min(near[q-d],near[q+d]),gumSide=Math.max(pk[q+d*sw],pk[q-d*sw]);g[q]=smooth(.25,.6,side)*smooth(.12,.4,gumSide)*smooth(16,30,ref[0]-light[q]/count[q]);any=Math.max(any,g[q]);}
  if(any>.3){space=blur(g,sw,sh,Math.max(1,3*u/z));for(let q=0;q<n;q++)space[q]=.8*smooth(.2,.75,space[q]);}}
 const Y=new Float32Array(n);for(let q=0;q<n;q++)Y[q]=lum(own[0][q],own[1][q],own[2][q]);
 const slow=blur(Y,sw,sh,Math.max(1,3*u*2/z)),list=[];for(let y=1;y<sh-1;y++)for(let x=1;x<sw-1;x++)if(kind[y*sw+x]===2)list.push(y*sw+x);
 const radii=[8,24,60].map(r=>Math.max(1,r*u/z)),mass=radii.map(r=>blur(ok,sw,sh,r)),gumMass=radii.map(r=>blur(okGum,sw,sh,r)),gain=[1,.08,.006],fill=[],gumFill=[];
 for(let c=0;c<3;c++){
  const v=new Float32Array(n);for(let q=0;q<n;q++)v[q]=ok[q]*own[c][q];const parts=radii.map(r=>blur(v,sw,sh,r)),f=own[c].slice();
  for(const q of list){let a=colours.enamel[c]*.94*.0002,b=.0002;for(let k=0;k<3;k++){a+=parts[k][q]*gain[k];b+=mass[k][q]*gain[k];}f[q]=a/b;}
  for(let pass=0;pass<160;pass++)for(let t=0;t<list.length;t++){const q=pass%2?list[list.length-1-t]:list[t];let sum=0,m=0;
   for(const d of [1,-1,sw,-sw]){const o=q+d;if(!kind[o])continue;sum+=f[o]+clamp((slow[q]-slow[o])*.45,-1,1);m++;}
   if(m)f[q]+=1.75*(sum/m-f[q]);}
  fill.push(f);
  for(let q=0;q<n;q++)v[q]=okGum[q]*own[c][q];const pg=radii.map(r=>blur(v,sw,sh,r)),h=new Float32Array(n);
  for(let q=0;q<n;q++){let a=(colours.gum??colours.enamel)[c]*.0002,b=.0002;for(let k=0;k<3;k++){a+=pg[k][q]*gain[k];b+=gumMass[k][q]*gain[k];}h[q]=a/b;}
  gumFill.push(h);
 }
 const read=(f,x,y)=>{const X=clamp((x+.5)/z-.5,0,sw-1.001),Yy=clamp((y+.5)/z-.5,0,sh-1.001),a=X|0,b=Yy|0,fx=X-a,fy=Yy-b,q=b*sw+a;return (f[q]*(1-fx)+f[q+1]*fx)*(1-fy)+(f[q+sw]*(1-fx)+f[q+sw+1]*fx)*fy;};
 const out=new Uint8ClampedArray(data),mask=new Uint8Array(N),power=Math.min(1,strength*1.2),lo=[0,1,2].map(c=>blur(Float32Array.from({length:N},(_,i)=>data[i*4+c]),W,H,Math.max(1,3*u)));
 let changed=0;
 // evened colour: enamel hue at the pixel's own brightness; blue-grey shadows of decay and gum are left
 const eCb=(colours.enamel[2]-E)/E,eCr=(colours.enamel[0]-E)/E;let area=new Float32Array(N);
 for(let i=0;i<N;i++){const blue=smooth(6,12,ref[2]-B[i]);if(!front.mask[i])tooth[i]=0;area[i]=Math.max(smooth(.02,.25,w[i]),tooth[i]*(1-blue)*(1-smooth(.03,.16,around[i])*(1-w[i])));}
 area=blur(area,W,H,Math.max(1,3*u));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x,j=i*4,k=w[i]*power;mask[i]=Math.round(255*k);let r=data[j],g=data[j+1],b=data[j+2];
  if(k>.02){
   const base=lum(lo[0][i],lo[1][i],lo[2][i]),fine=lum(r,g,b)-base,relief=fine>0?Math.max(0,fine-12)*.85:Math.max(-34,Math.min(0,fine+6)*.45),warm=smooth(.02,.5,gumWide[i]);
   // roots near the gum are naturally a little darker and warmer
   const gap=space?read(space,x,y):0,part=smooth(.19,.33,read(share,x,y)),shadow=1-.14*Math.max(0,1-Math.abs(part-.6)/.4),v=[0,1,2].map(c=>((read(fill[c],x,y)*(1-warm*[.05,.075,.12][c])+relief)*part+(read(gumFill[c],x,y)+relief)*(1-part))*shadow*(1-gap)+read(gumFill[c],x,y)*[.46,.38,.4][c]*gap);if(part<.5||gap>.3)area[i]=0;r=r*(1-k)+v[0]*k;g=g*(1-k)+v[1]*k;b=b*(1-k)+v[2]*k;changed++;
  }
  const t=smooth(.35,.9,area[i])*.6*power*(1-gum[i]);
  if(t>.02){// the necks stay warmer than the edges, as on a clean natural tooth; yellowed enamel is lifted a little
   const y0=lum(r,g,b),warm=1.12+.55*smooth(.02,.45,gumWide[i]),lift=1+.07*t*smooth(3,14,B[i]-ref[2])*(1-smooth(E*.93,E*1.05,y0)),q=y0*lift;const nr=q*(1+eCr*(.6+.4*warm)),nb=q*(1+eCb*warm);if(nb>b+1){r+=(nr-r)*t*(nr<r?.4:.8);b+=(nb-b)*t;g=(y0+(q-y0)*t-.299*r-.114*b)/.587;}} // yellow is only ever taken away, and little is taken from the red, which would turn shaded teeth green
  if(k>.02||t>.02){out[j]=r;out[j+1]=g;out[j+2]=b;}
 }
 return {image:{data:out,width:W,height:H},mask,changed:changed/N,...(front.share<.055?{warning:'few-teeth'}:{})};
}

// Where a tooth goes: neck and biting edge give its axis and height; left and right are its half-widths, in heights.
export function toothFrame(item,W,H){
 const a=[item.neck[0]*W,item.neck[1]*H],b=[item.edge[0]*W,item.edge[1]*H],h=Math.hypot(b[0]-a[0],b[1]-a[1]),v=[(b[0]-a[0])/h,(b[1]-a[1])/h],e=v[1]>=0?[v[1],-v[0]]:[-v[1],v[0]];
 const half=naturalRatio(item.n)/2,l=(item.left??half)*h,r=(item.right??half)*h;
 return {a,h,v,e,l,r,w:l+r};
}
export const fittedOutline=(item,W,H)=>{const f=toothFrame(item,W,H),m=item.n>20?-1:1;return unitOf(item).map(([x,y])=>{const u=m*x*f.w+(f.r-f.l)/2;return [(f.a[0]+u*f.e[0]+y*f.h*f.v[0])/W,(f.a[1]+u*f.e[1]+y*f.h*f.v[1])/H];});};

// Step 2 and 3. library: RGBA of the fictional mouth photo. item: {n, neck, edge, left, right, kind: 'composite' | 'crown', tone}
export function restoreTooth(im,library,item,colours){
 const {data,width:W,height:H}=im,f=toothFrame(item,W,H);if(!(f.h>=20)||!(f.w>=10))return {ok:false};
 const S=SHAPES[item.n%10],m=item.n>20?-1:1,shape=unitOf(item).map(([x,y])=>[m*x*f.w,y*f.h]).map(p=>[p[0]+(f.r-f.l)/2,p[1]]),pad=Math.ceil(.16*f.w)+3,crown=item.kind!=='composite',tone=item.tone??1;
 const cs=[[-f.l,0],[f.r,0],[-f.l,f.h],[f.r,f.h]].map(([x,y])=>[f.a[0]+x*f.e[0]+y*f.v[0],f.a[1]+x*f.e[1]+y*f.v[1]]);
 const X0=Math.max(0,Math.floor(Math.min(...cs.map(c=>c[0]))-pad)),Y0=Math.max(0,Math.floor(Math.min(...cs.map(c=>c[1]))-pad)),X1=Math.min(W,Math.ceil(Math.max(...cs.map(c=>c[0]))+pad)),Y1=Math.min(H,Math.ceil(Math.max(...cs.map(c=>c[1]))+pad)),w=X1-X0,h=Y1-Y0;
 if(w<8||h<8)return {ok:false};
 const mid=[],p=[0,0,0],g2=[0,0,0],near=[0,0];
 // the last few percent at the biting edge are not read: the source tooth has tiny chips there
 const kind=item.n%10,at=(lx,ly,q)=>{const d=ly/f.h;sample(library,(S.x0+S.x1)/2+m*(lx-(f.r-f.l)/2)/f.w*S.w/fuller(kind,clamp(d,0,1))/neckWide(item,clamp(d,0,1)),S.y0+(d>0?d*.95:d)*S.h,q);};
 for(let j=.2;j<.85;j+=.05)for(let i=-.3;i<=.3;i+=.05){at((f.r-f.l)/2+i*f.w,j*f.h,p);mid.push([...p]);}
 const base=[0,1,2].map(c=>median(mid.map(q=>q[c]))),n=w*h,own=new Uint8ClampedArray(n*4),dist=new Float32Array(n).fill(1e6),lay=[0,1,2].map(()=>new Float32Array(n)),depth=new Float32Array(n);
 const inset=.02*f.w;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,s=((y+Y0)*W+x+X0)*4;own.set(data.subarray(s,s+4),i*4);
  const dx=x+X0-f.a[0],dy=y+Y0-f.a[1],lx=dx*f.e[0]+dy*f.e[1],ly=dx*f.v[0]+dy*f.v[1];if(lx<-f.l-pad||lx>f.r+pad||ly<-pad||ly>f.h+pad)continue;
  const d=toOutline(shape,lx,ly,near);dist[i]=d;depth[i]=ly/f.h;
  let ux=lx,uy=ly;if(d>-inset){const cx=(f.r-f.l)/2,cy=f.h/2,vx=cx-near[0],vy=cy-near[1],q=Math.hypot(vx,vy)||1,k=(d+inset)/q;if(d<2){ux+=vx*k;uy+=vy*k;}}
  at(ux,uy,p);for(let c=0;c<3;c++)lay[c][i]=p[c];
 }
 // colour of the new enamel: the patient's enamel, or for a composite the healthy part of the same tooth
 const {L,A,B}=labPlanes(own,w,h),good=[];let target=colours.enamel,ownRef=labOf(target);
 if(!crown){for(let i=0;i<n;i++)if(dist[i]<-.04*f.w&&L[i]>50&&A[i]<13&&B[i]>1&&B[i]<30)good.push(i);
  if(good.length>40){target=[0,1,2].map(c=>median(good.map(i=>own[i*4+c])));ownRef=[median(good.map(i=>L[i])),median(good.map(i=>A[i])),median(good.map(i=>B[i]))];}}
 {const bl=.299*base[0]+.587*base[1]+.114*base[2],head=Math.min(1,(252-Math.max(...target))/45+.25);for(let i=0;i<n;i++){const l=.299*lay[0][i]+.587*lay[1][i]+.114*lay[2][i]-bl,room=l>0?head:1; // light and shade of the source tooth, half of its colour change
  for(let c=0;c<3;c++)lay[c][i]=clamp((target[c]+l*room+(lay[c][i]-base[c]-l)*.35)*tone,0,255);}}
 const relief=new Float32Array(n);if(item.lender){for(let i=0;i<n;i++)relief[i]=dist[i]>1e5?0:.299*lay[0][i]+.587*lay[1][i]+.114*lay[2][i];const inn=new Float32Array(n);for(let i=0;i<n;i++)inn[i]=dist[i]<0?1:0;const a=blur(relief.map((z,i)=>z*inn[i]),w,h,.10*f.w),b=blur(inn,w,h,.10*f.w);for(let i=0;i<n;i++)relief[i]=clamp(relief[i]-a[i]/Math.max(.02,b[i]),-9,14)*inn[i];}
 if(item.lender){ // the real surface of the patient's own tooth, stretched from its outline to this one
  const o=item.lender,slow=softNoise(w,h,.16*f.w,item.n),flip=item.n>20?1:-1,c0=[(f.r-f.l)/2,f.h*.5],R=[];
  for(let k=0;k<96;k++){const a=k/96*2*Math.PI,c=Math.cos(a),z=Math.sin(a);let r=1;while(r<3*f.h&&toOutline(shape,c0[0]+c*r,c0[1]+z*r,near)<0)r+=1;R.push(r);}
  const at2=(T,a)=>{const x=((a/(2*Math.PI))%1+1)%1*96,k=Math.floor(x)%96;return T[k]+(T[(k+1)%96]-T[k])*(x-Math.floor(x));};
  for(let i=0;i<n;i++){if(dist[i]>1e5)continue;const x=i%w+X0-f.a[0],y=((i/w)|0)+Y0-f.a[1],lx=x*f.e[0]+y*f.e[1]-c0[0],ly=x*f.v[0]+y*f.v[1]-c0[1],a=Math.atan2(ly,lx),q=Math.min(.95,Math.hypot(lx,ly)/at2(R,a)*.95),b=Math.atan2(ly,lx*flip),r=q*at2(o.R,b);
   // both halves of the lending tooth are mixed, differently for each new tooth, so that its own marks are not repeated
   const b2=Math.PI-b,r2=q*at2(o.R,b2),k=.5+.22*vary(item.n,7);sample(item.photo,o.cx+Math.cos(b)*r,o.cy+Math.sin(b)*r,p);sample(item.photo,o.cx+Math.cos(b2)*r2,o.cy+Math.sin(b2)*r2,g2);
   for(let c=0;c<3;c++)lay[c][i]=p[c]*k+g2[c]*(1-k);}
  // stains go, light stays: colour differences are smoothed and reduced, brightness keeps its fine detail
  const lum=new Float32Array(n),ins=new Float32Array(n);for(let i=0;i<n;i++){lum[i]=.299*lay[0][i]+.587*lay[1][i]+.114*lay[2][i];ins[i]=dist[i]<0?1:0;}
  const flat=v=>{const a=blur(v.map((z,i)=>z*ins[i]),w,h,.09*f.w),b=blur(ins,w,h,.09*f.w);return a.map((z,i)=>z/Math.max(.02,b[i]));},even=flat(lum),mid2=[0,1,2].map(c=>{const z=new Float32Array(n);for(let i=0;i<n;i++)z[i]=lay[c][i]-lum[i];return z;}),soft=mid2.map(flat),mean=mid2.map(z=>median(z.filter((_,i)=>ins[i])));
  const rampLum=item.ramp?item.ramp[item.match?11:9]:null,rl=rampLum?.299*rampLum[0]+.587*rampLum[1]+.114*rampLum[2]:0;
  const deep=1-(item.shade??1),lift=item.match&&rampLum?rl-median(even.filter((_,i)=>dist[i]<-.1*f.w)):0; // match: brightness and hue of the whole mouth, only the surface comes from the lending tooth
  for(let i=0;i<n;i++){if(dist[i]>1e5)continue;const inside=Math.max(0,-dist[i])/f.w,d=depth[i],fall=lum[i]-even[i],side=1-smooth(0,.17,inside),rim=1-smooth(0,.05,inside),neck=1-smooth(0,.42,d),tip=smooth(.84,1,d);
   const y=even[i]+lift-4+(fall<0?.6:.9)*fall+relief[i]*.75+slow[i]*1.8+(item.light??0)*45-8*side-4.5*rim-6*neck-3*tip,warm=.25+.4*side+.8*neck+.45*rim-.3*tip+deep*2.2;
   for(let c=0;c<3;c++){const hue=rampLum?(item.match?rampLum[c]-rl:mean[c]*.7+(rampLum[c]-rl)*.3):mean[c];lay[c][i]=clamp((y*(1-deep)+hue+(soft[c][i]-mean[c])*(item.match?.35:.7)+warm*[5.2,-1.9,-7.5][c])*tone,0,255);}}
 }else if(item.ramp){ // no tooth to lend its surface: the light of a real photographed tooth, in the colour and contrast of this patient
  const slow=softNoise(w,h,.13*f.w,item.n),fine=softNoise(w,h,1,item.n+50),top=item.ramp.at(-1),lumOf=c=>.299*c[0]+.587*c[1]+.114*c[2],T0=lumOf(item.ramp[11]),gain=clamp((lumOf(top)-lumOf(item.ramp[2]))/38,1,1.6),own0=lumOf(target),tint=target.map(z=>z+T0-own0),room=Math.max(6,lumOf(top)-T0+4),l=new Float32Array(n),list=[];
  for(let i=0;i<n;i++){if(dist[i]>1e5)continue;l[i]=.299*lay[0][i]+.587*lay[1][i]+.114*lay[2][i];if(dist[i]<-.02*f.w)list.push(l[i]);}
  const base2=median(list);for(let i=0;i<n;i++){if(dist[i]>1e5)continue;const inside=Math.max(0,-dist[i])/f.w,side=1-smooth(0,.17,inside),neck=1-smooth(0,.42,depth[i]),deep=1-(item.shade??1),v=l[i]-base2,y=v>0?room*(1-Math.exp(-v*1.2*gain/room)):v*1.05*gain,warm=.35*side+.7*neck+deep*2.2;
   for(let c=0;c<3;c++)lay[c][i]=clamp(((tint[c]+y+slow[i]*1.5-4*side-3*neck+(item.light??0)*40)*(1-deep)+warm*[5.2,-1.9,-7.5][c]+fine[i]*.8)*tone,0,255);}
 }
 let mask=new Float32Array(n);const feather=Math.max(.8,(item.ramp?.014:.008)*f.w);
 if(crown)for(let i=0;i<n;i++)mask[i]=1-smooth(-feather,feather,dist[i]);
 else{
  // what is not healthy enamel: dark, brown, blue-grey shadow, or simply not tooth
  let bad=new Float32Array(n);
  for(let i=0;i<n;i++)if(dist[i]<.05*f.w)bad[i]=Math.max(smooth(12,24,ownRef[0]-L[i]),smooth(6,12,A[i]-ownRef[1]),smooth(9,18,B[i]-ownRef[2]),smooth(5,11,ownRef[2]-B[i])*smooth(-3,7,ownRef[0]-L[i]));
  // widen it a little, as the drilled cavity goes past the visible decay, and so that its brown rim is covered too
  bad=blur(bad,w,h,.035*f.w);for(let i=0;i<n;i++)bad[i]=smooth(.03,.22,bad[i]);
  // carry the light of the healthy enamel into the filling, so that no border shows
  const ok=new Float32Array(n);for(let i=0;i<n;i++)ok[i]=dist[i]<-.03*f.w?(bad[i]<.02?1:0):0;
  const scales=[.05,.12,.3].map(r=>({k:blur(ok,w,h,r*f.w)}));
  for(let c=0;c<3;c++){const diff=new Float32Array(n);for(let i=0;i<n;i++)diff[i]=ok[i]*(own[i*4+c]-lay[c][i]);
   const bl=[.05,.12,.3].map(r=>blur(diff,w,h,r*f.w));
   for(let i=0;i<n;i++){let v=0,s=1e-4;for(let q=0;q<3;q++){const g=scales[q].k[i]*[8,2,.5][q];v+=bl[q][i]*[8,2,.5][q];s+=g;}lay[c][i]=clamp(lay[c][i]+v/(s+.02),0,255);}}
  for(let i=0;i<n;i++)mask[i]=bad[i]*(1-smooth(-feather,feather,dist[i]));
 }
// healthy pink gum inside the marked outline
 let gumNear=new Float32Array(n);for(let i=0;i<n;i++){const r=own[i*4],q=own[i*4+1],b=own[i*4+2];gumNear[i]=smooth(90,125,r)*(1-smooth(.66,.74,q/Math.max(1,r)))*smooth(.8,.92,b/Math.max(1,q));}
 gumNear=blur(gumNear,w,h,Math.max(1,.012*f.w));for(let i=0;i<n;i++)gumNear[i]=smooth(.4,.75,gumNear[i]);
 const out=new Uint8ClampedArray(own),collar=.16*f.w,g=[0,0,0],libGum=[178,112,100],gum=colours.gum;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,j=i*4,d=dist[i];if(d>1e5)continue;
  if(crown&&gum&&d>-feather&&d<collar&&depth[i]<.75){
   const dx=x+X0-f.a[0],dy=y+Y0-f.a[1];let lx=dx*f.e[0]+dy*f.e[1],ly=dx*f.v[0]+dy*f.v[1];toOutline(shape,lx,ly,near);
   const cx=near[0]-(f.r-f.l)/2,cy=near[1]-f.h/2,q=Math.hypot(cx,cy)||1,o=Math.max(0,.035*f.w-d)/q;at(lx+cx*o,ly+cy*o,g);
   const red=Math.max(1,g[0]),was=Math.max(1,own[j]),tooth=smooth(.74,.8,own[j+1]/was)*smooth(80,120,was);
   // healthy pink gum stays as photographed; only root, decay or dark gap beside the neck is covered
   const pink=smooth(95,130,was)*(1-smooth(.68,.76,own[j+1]/was))*smooth(.78,.92,own[j+2]/Math.max(1,own[j+1]));
   const k=(1-smooth(.35*collar,collar,d))*(1-smooth(.55,.75,depth[i]))*(1-smooth(.76,.84,g[1]/red))*smooth(45,80,red)*(1-tooth)*(1-pink);
   for(let c=0;c<3;c++)out[j+c]=own[j+c]*(1-k)+clamp(g[c]+gum[c]-libGum[c],0,255)*k;
  }
  if(mask[i]<=0)continue;
  // The tooth comes out from under the gum: gum that is there stays in front of the first millimetre of the neck,
  // and its edge throws a soft, slightly red shadow on the enamel.
  const under=item.ramp?1-smooth(.08,.2,depth[i]):1-smooth(.3,.5,depth[i]),lip=Math.max(0,-d)/f.w,m=mask[i]*(1-(item.clean?0:gumNear[i])*under*(1-smooth(.02,.05,lip))),k=under*(1-smooth(0,.055,lip));
  for(let c=0;c<3;c++)out[j+c]=out[j+c]*(1-m)+lay[c][i]*(1-k*(item.ramp?[.07,.17,.16]:[.2,.34,.36])[c])*m;
 }
 return {ok:true,patch:{x:X0,y:Y0,width:w,height:h,data:out}};
}

// Step 3, several teeth at once: a fixed bridge or a removable partial denture, made for this mouth.
// spec: {from, to (tooth numbers), left, right (the two ends at the gum line), gum (gum line in the middle), edge (biting edge in the middle),
//        kind: 'bridge' | 'partial', tone}. Teeth share one gum curve, one edge curve and one shade, and keep natural proportions.
export const SPAN_TEETH=[16,15,14,13,12,11,21,22,23,24,25,26];
const VISIBLE={1:1,2:.77,3:.76,4:.62,5:.52,6:.64},LENGTH={1:1,2:.955,3:1,4:.96,5:.94,6:.92},ZENITH={1:0,2:.045,3:-.01,4:.05,5:.07,6:.1};
export function spanTeeth(spec,W,H){
 const px=p=>[p[0]*W,p[1]*H],l=px(spec.left),r=px(spec.right),g=px(spec.gum),d=px(spec.edge),len=Math.hypot(r[0]-l[0],r[1]-l[1]),e=[(r[0]-l[0])/len,(r[1]-l[1])/len],v=[-e[1],e[0]];
 const local=p=>[(p[0]-l[0])*e[0]+(p[1]-l[1])*e[1],(p[0]-l[0])*v[0]+(p[1]-l[1])*v[1]],G=local(g),D=local(d),tall=D[1]-G[1];
 const list=SPAN_TEETH.slice(SPAN_TEETH.indexOf(spec.from),SPAN_TEETH.indexOf(spec.to)+1),sum=list.reduce((a,n)=>a+VISIBLE[n%10],0),bow=x=>{const t=x/len*2-1;return G[1]*(1-t*t);},edge=x=>{const t=x/len*2-1;return G[1]+tall+.35*(bow(x)-G[1])-.03*tall*t*t;};
 let x=0;const at=(a,b)=>[(l[0]+a*e[0]+b*v[0])/W,(l[1]+a*e[1]+b*v[1])/H];
 const teeth=list.map(n=>{const w=len*VISIBLE[n%10]/sum,c=x+w/2;x+=w;const top=bow(c)+tall*ZENITH[n%10],bottom=top+(edge(c)-top)*LENGTH[n%10],h=bottom-top;const tilt=.012*vary(n,3)*h,rise=.012*vary(n,4)*h,drop=.016*vary(n,5)*h;return {n,kind:'crown',neck:at(c-tilt,top+rise),edge:at(c+tilt,bottom+drop),left:w/2/h*1.03,right:w/2/h*1.03,tone:spec.tone??1,shade:[1,1,1,.985,.95,.9,.82][n%10],light:.05*vary(n,6),full:.2};});
 return {teeth,len,tall,l,e,v,bow,edge,at};
}
export function restoreSpan(im,library,spec,colours){
 const {data,width:W,height:H}=im,f=spanTeeth(spec,W,H);if(!f.teeth.length||!(f.len>40)||!(f.tall>24))return {ok:false};
 const out={data:new Uint8ClampedArray(data),width:W,height:H},beside=crownColours(im,f.teeth,colours),shade={...beside,enamel:beside.enamel.map((c,k)=>c*.35+colours.enamel[k]*.65)},gum=colours.gum??[190,115,112],partial=spec.kind==='partial',total=spec.kind==='total',{l,e,v,len,tall}=f,u=len/f.teeth.length,ramp=enamelRamp(im,colours,f),own=ownTeeth(im,colours,f);const lender=own.filter(o=>o.good).sort((a,b)=>b.L-a.L)[0]??null;
 const outlines=f.teeth.map(t=>fittedOutline(t,W,H).map(([x,y])=>[x*W,y*H])),near=[0,0];
 const X=[-1.3*u,len+1.3*u],Y=[-.75*tall,1.25*tall],cs=[[X[0],Y[0]],[X[1],Y[0]],[X[0],Y[1]],[X[1],Y[1]]].map(([a,b])=>[l[0]+a*e[0]+b*v[0],l[1]+a*e[1]+b*v[1]]);
 const x0=Math.max(0,Math.floor(Math.min(...cs.map(c=>c[0])))),x1=Math.min(W,Math.ceil(Math.max(...cs.map(c=>c[0])))),y0=Math.max(0,Math.floor(Math.min(...cs.map(c=>c[1])))),y1=Math.min(H,Math.ceil(Math.max(...cs.map(c=>c[1])))),w=x1-x0,h=y1-y0,n=w*h;
 // old teeth are cleared down to the biting edges of the new ones, not below: what is there belongs to the photo
 const ends1=f.teeth.map(t=>{const x=t.edge[0]*W-l[0],y=t.edge[1]*H-l[1];return [x*e[0]+y*e[1],x*v[0]+y*v[1]];}),low1=a=>{let k=0;while(k<ends1.length-2&&a>ends1[k+1][0])k++;const [p,q]=[ends1[k],ends1[k+1]],t=clamp((a-p[0])/(q[0]-p[0]),0,1);return p[1]+(q[1]-p[1])*t;};
 const hue=Math.min(1,gum[2]/Math.max(1,gum[1])); // below 1 in brown or pigmented gum
 // gum and dark mouth around the span, to replace what is left of the old teeth
 const isGum=new Float32Array(n),isDark=new Float32Array(n),pos=i=>((((i/w)|0)+y0)*W+i%w+x0)*4;
 for(let i=0;i<n;i++){const j=pos(i),r=data[j],g=data[j+1],b=data[j+2];isGum[i]=r>gum[0]*.6&&g/r<.76&&b/Math.max(1,g)>.82*hue?1:0;isDark[i]=r<gum[0]*.85&&g/Math.max(1,r)<.74?1:0;}
 let old=new Float32Array(n);for(let i=0;i<n;i++){const j=pos(i),r=data[j],g=data[j+1],b=data[j+2],m=Math.max(1,r);old[i]=(r>105&&g/m>.79&&b/Math.max(1,g)<.975)||(r>60&&b/Math.max(1,g)<.8*Math.min(1,hue*1.02)&&g/m<.95)?1:0;}
 old=blur(old,w,h,Math.max(1,.03*tall));{ // only groups that reach well below the gum line are teeth or roots; highlights on the gum are not
  const on=new Uint8Array(n),seen=new Uint8Array(n);for(let i=0;i<n;i++)on[i]=old[i]>.5?1:0;old=new Float32Array(n);
  for(let k=0;k<n;k++){if(!on[k]||seen[k])continue;const q=[k];seen[k]=1;let deep=0;for(let t=0;t<q.length;t++){const i=q[t],x=i%w,dx=x+x0-l[0],dy=((i/w)|0)+y0-l[1],a=dx*e[0]+dy*e[1],d=dx*v[0]+dy*v[1]-f.bow(clamp(a,0,len));if(d>.22*tall&&d<.8*tall&&a>.04*u&&a<len-.04*u)deep++;
    for(const o of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w]){if(o<0||o>=n||!on[o]||seen[o])continue;const ex=o%w+x0-l[0],ey=((o/w)|0)+y0-l[1],g=ex*v[0]+ey*v[1],ea=ex*e[0]+ey*e[1];if(g>f.edge(clamp(ea,0,len))+.02*tall||ea<-(g<f.bow(clamp(ea,0,len))+.3*tall?.07:.02)*u||ea>len+(g<f.bow(clamp(ea,0,len))+.3*tall?.07:.02)*u)continue;seen[o]=1;q.push(o);}}
   if(deep>.02*u*tall)for(const i of q)old[i]=1;}
  const wide=blur(old,w,h,Math.max(1,.07*tall)),warm=gum[2]/Math.max(1,gum[1])*.9; // brown rim of a root, darker than its middle
  for(let i=0;i<n;i++){const j=pos(i);const dx=i%w+x0-l[0],dy=((i/w)|0)+y0-l[1],d=dx*v[0]+dy*v[1]-f.bow(clamp(dx*e[0]+dy*e[1],0,len));if(wide[i]>.06&&((data[j+2]/Math.max(1,data[j+1])<warm&&data[j]>50)||(d>-.12*tall&&data[j]>140&&data[j+1]/data[j]>.8)))old[i]=1;}
  old=blur(old,w,h,Math.max(1,.045*tall));for(let i=0;i<n;i++)old[i]=smooth(.08,.5,old[i]);}
 let grain=new Float32Array(n);if(partial||total){let s=7;for(let i=0;i<n;i++){s=(s*1103515245+12345)&0x7fffffff;grain[i]=s/0x7fffffff-.5;}grain=blur(grain,w,h,Math.max(1,.018*tall));}
 // the colour comes from the real gum around, pale mucosa included, never from teeth
 {const rim=blur(old,w,h,Math.max(1,.03*tall));for(let i=0;i<n;i++){const j=pos(i),r=data[j],g=data[j+1],b=data[j+2],dx=i%w+x0-l[0],dy=((i/w)|0)+y0-l[1],a=dx*e[0]+dy*e[1],d=dx*v[0]+dy*v[1]-f.bow(clamp(a,0,len));isGum[i]=rim[i]<.03&&d<.12*tall&&d>-.3*tall&&r>gum[0]*.6&&b/Math.max(1,g)>.93*Math.min(1,hue*1.01)&&g/Math.max(1,r)<.86?1:0;if(rim[i]>.03)isDark[i]=0;}}
 const r1=Math.max(2,.22*tall),r2=Math.max(2,.7*tall),fills=[isGum,isDark].map(k=>{const m=blur(k,w,h,r1),m2=blur(k,w,h,r2);return [0,1,2].map(c=>{const q=new Float32Array(n);for(let i=0;i<n;i++)q[i]=k[i]*data[pos(i)+c];const a=blur(q,w,h,r1),b=blur(q,w,h,r2),o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=(a[i]+b[i]*.05+gum[c]*(k===isGum?1:.4)*.001)/(m[i]+m2[i]*.05+.001);return o;});});
 // fine gum texture from beside the old teeth, softened where two sources meet
 let texture=new Float32Array(n);for(let i=0;i<n;i++){if(old[i]<=.02)continue;for(const o of [.9,-.9,1.6,-1.6,2.3,-2.3]){const sx=Math.round(i%w+o*u*e[0]),sy=Math.round(((i/w)|0)+o*u*e[1]),q=sy*w+sx;if(sx<0||sy<0||sx>=w||sy>=h||!isGum[q]||old[q]>.02)continue;const z=pos(q);texture[i]=clamp((data[z]+data[z+1]+data[z+2]-fills[0][0][q]-fills[0][1][q]-fills[0][2][q])/3,-9,9);break;}}
 {const flat=blur(texture,w,h,Math.max(2,.05*tall));texture=blur(texture,w,h,1);for(let i=0;i<n;i++)texture[i]-=flat[i];}
 const soft=Math.max(.8,.012*tall),real=blur(isGum,w,h,Math.max(1,.05*tall));
 for(let i=0;i<n;i++){
  const j=pos(i),dx=i%w+x0-l[0],dy=((i/w)|0)+y0-l[1],a=dx*e[0]+dy*e[1],b=dx*v[0]+dy*v[1],p=[data[j],data[j+1],data[j+2]],line=f.bow(a),more=.08*u*(1-smooth(.2*tall,.3*tall,b-line)),inside=smooth(-soft,soft,a-.01*len+more)*smooth(-soft,soft,len*.99-a+more);
  if(inside>0&&old[i]>.02){ // old tooth, root or metal inside the span: gum above the gum line, mouth below
   const up=1-smooth(.30*tall,.44*tall,b-line),k=inside*old[i]*(1-smooth(-.05*tall,-.015*tall,b-low1(a)))*smooth(-.46*tall,-.22*tall,b-line),tex=texture[i];
   for(let c=0;c<3;c++)p[c]=p[c]*(1-k)+((fills[0][c][i]+tex)*up+fills[1][c][i]*(1-up))*k;
  }
  if(!partial&&!total&&inside>0&&b>line-.02*tall&&b<line+.52*tall){const k=inside*smooth(-.02*tall,.03*tall,b-line)*(1-smooth(.36*tall,.5*tall,b-line))*smooth(0,.3*u,Math.min(a,len-a))*Math.max(1-smooth(.4,.9,real[i]),smooth(14,40,.299*(fills[0][0][i]-data[j])+.587*(fills[0][1][i]-data[j+1])+.114*(fills[0][2][i]-data[j+2]))),z=1-.10*smooth(.08*tall,.33*tall,b-line);for(let c=0;c<3;c++)p[c]=p[c]*(1-k)+fills[0][c][i]*z*k;}
  if(partial||total){ // the base takes the colour of the real gum at the same place, so it belongs to this mouth
   const ends=Math.min(a+.03*u,len+.03*u-a)/(.45*u),rise=tall*(spec.flange??.2)*Math.pow(clamp(ends,0,1),.5)*(1+.06*Math.cos(a/u*2*Math.PI+Math.PI)),top=line-rise,low=line+.45*tall,fade=total?.16*tall:soft,cover=ends>0?smooth(-fade,fade*.6,b-top)*(1-smooth(-.07*tall,.05*tall,b-low))*(total?smooth(0,.8,ends):1):0;
   const rim=!total&&b<top?(1-smooth(0,.03*tall,top-b))*.05*smooth(0,.3,ends):0;if(rim>0)for(let c=0;c<3;c++)p[c]*=1-rim;
   if(cover>0){const d=(b-top)/(low-top),round=.95+.07*Math.sin(clamp(d*1.4+.12,0,1)*Math.PI),root=1+.02*Math.cos(a/u*2*Math.PI+Math.PI),keep=.75*smooth(.35,.95,real[i]); // part of the real surface light stays
    for(let c=0;c<3;c++){const z=(fills[0][c][i]*(1-keep)+data[j+c]*keep)*round*root+grain[i]*60;p[c]=p[c]*(1-cover)+clamp(z,0,255)*cover;}}
  }
  for(let c=0;c<3;c++)out.data[j+c]=p[c];
 }
 for(const t of f.teeth){const r=restoreTooth(out,library,ramp?{...t,ramp,lender,photo:im}:t,{...shade,gum:null});if(!r.ok)continue;const q=r.patch;for(let y=0;y<q.height;y++)out.data.set(q.data.subarray(y*q.width*4,(y+1)*q.width*4),((q.y+y)*W+q.x)*4);}
 // soft dark spaces where two neighbours meet, as between real teeth
 const light=outlines.map(o=>{const q=o.filter((_,k)=>k%2===0),x=q.map(p=>p[0]),y=q.map(p=>p[1]),m=.06*u;return {q,x0:Math.min(...x)-m,x1:Math.max(...x)+m,y0:Math.min(...y)-m,y1:Math.max(...y)+m};});
 for(let i=0;i<n;i++){const X=i%w+x0,Yy=((i/w)|0)+y0;let hits=0;for(const o of light)if(X>o.x0&&X<o.x1&&Yy>o.y0&&Yy<o.y1)hits++;if(hits<2)continue;const j=pos(i);let a=1e9,b=1e9;for(const o of light){if(X<=o.x0||X>=o.x1||Yy<=o.y0||Yy>=o.y1)continue;const d=toOutline(o.q,X,Yy,near);if(d<a){b=a;a=d;}else if(d<b)b=d;}if(b>.05*u)continue;const k=(1-smooth(0,.03*u,Math.max(0,b)+Math.max(0,-a)*.9))*.30;if(k<=0)continue;out.data[j]*=1-k*.55;out.data[j+1]*=1-k;out.data[j+2]*=1-k*.95;}
 if(partial){ // wire clasps round the two neighbouring teeth, only where a tooth is there to hold them
  const wire=Math.max(1.6,.02*tall);
  for(const side of [-1,1]){const start=side<0?0:len,P=[];for(let k=0;k<=14;k++){const t=k/14;P.push([start+side*u*(-.05+.72*t),tall*(.20+.07*Math.sin(t*Math.PI)-.03*t)]);}
   const m=P[8],mx=Math.round(l[0]+m[0]*e[0]+m[1]*v[0]),my=Math.round(l[1]+m[0]*e[1]+m[1]*v[1]);if(mx<2||my<2||mx>W-3||my>H-3)continue;const j0=(my*W+mx)*4;if(data[j0+1]/Math.max(1,data[j0])<.78||data[j0]<110)continue;
   for(let i=0;i<n;i++){const dx=i%w+x0-l[0],dy=((i/w)|0)+y0-l[1],a=dx*e[0]+dy*e[1],b=dx*v[0]+dy*v[1];if(side*(a-start)<-.15*u||side*(a-start)>u)continue;let best=1e9,sg=0;for(let k=1;k<P.length;k++){const A=P[k-1],B=P[k],ex=B[0]-A[0],ey=B[1]-A[1],t=clamp(((a-A[0])*ex+(b-A[1])*ey)/(ex*ex+ey*ey),0,1),q=Math.hypot(a-A[0]-t*ex,b-A[1]-t*ey);if(q<best){best=q;sg=b-A[1]-t*ey;}}
    const j=pos(i),sh=(1-smooth(wire,wire*2.4,best))*(sg>0?.32:.1),al=1-smooth(wire-.7,wire+.7,best);if(sh<=0&&al<=0)continue;const z=sg/wire,g=clamp(150+95*Math.exp(-(((z+.35)/.35)**2))-55*Math.max(0,z),50,250);for(let c=0;c<3;c++)out.data[j+c]=out.data[j+c]*(1-sh)*(1-al)+(g+[-2,0,5][c])*al;}
  }
 }
 return {ok:true,image:out};
}
export {blur,clamp,smooth,toOutline,vary,labOf};
