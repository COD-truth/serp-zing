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
const SHAPES=Object.fromEntries(Object.entries(RAW).map(([k,P])=>{const c=curve(P),b=box(c),w=b.x1-b.x0,h=b.y1-b.y0;return [k,{...b,w,h,ratio:w/h,unit:c.map(([x,y])=>{const d=(y-b.y0)/h;return [clamp((x-(b.x0+b.x1)/2)/w*fuller(k,d),-.5,.5),d];})}];}));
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
  const c=pass?a:new Float32Array(w*h);for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=b[clamp(y,0,h-1)*w+x];for(let y=0;y<h;y++){c[y*w+x]=s/(2*r+1);s+=b[Math.min(h-1,y+r+1)*w+x]-b[Math.max(0,y-r)*w+x];}}
  a=c;
 }
 return a;
}

// Step 1. Deposits are taken off, not tinted. The surface under them is rebuilt inwards from the clean enamel at their border
// (a membrane that also follows the weak relief of the tooth), so there is no seam and no paint patch. The colour is then evened
// over all the teeth, keeping their own light and shade.
// Brown tissue next to a dark cavity in an upper tooth is left as possible decay; at the necks of lower teeth it is taken as tartar.
// spots: places the dentist tapped because brown left there is tartar. keeps: places tapped because it is decay after all.
// Returns the picture and a mask (0 to 255) of what was cleaned.
export function scaleTeeth(im,colours,strength=.8,spots=[],keeps=[]){
 const {data,width:W,height:H}=im,N=W*H,{L,A,B}=labPlanes(data,W,H),ref=labOf(colours.enamel),lum=(r,g,b)=>.299*r+.587*g+.114*b,E=lum(...colours.enamel),u=W/1500;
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
 gum=blur(gum,W,H,Math.max(1,1.6*u));cavity=blur(cavity,W,H,5*u);const core=new Float32Array(N);for(let i=0;i<N;i++)core[i]=cavity[i]>.55?1:0;const around=blur(core,W,H,20*u);
 const gumWide=blur(gum,W,H,16*u),toothWide=blur(tooth,W,H,16*u),shift=Math.round(.034*W),far=Math.round(.06*W),row=(f,i,d)=>{const j=i+d*W;return j<0||j>=N?0:f[j];};
 for(let i=0;i<N;i++){
  if(gum[i]>.9)continue;
  const below=Math.max(row(gumWide,i,shift),row(gumWide,i,shift>>1)),above=Math.max(row(gumWide,i,-shift),row(gumWide,i,-(shift>>1))),crown=Math.max(row(toothWide,i,-shift),row(toothWide,i,-far));
  const neck=smooth(.12,.4,below-above)*smooth(.2,.5,crown);
  w[i]*=1-smooth(.03,.16,around[i])*(1-neck);
  if(neck>0){const dirt=Math.max(smooth(12,20,B[i]-ref[2]),smooth(20,31,ref[0]-L[i])*smooth(9,16,B[i])*smooth(hue,hue*1.35,B[i]/Math.max(1,A[i])));w[i]=Math.max(w[i],dirt*neck*(1-smooth(.15,.6,gum[i])));}
 }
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
 for(let i=0;i<N;i++){const blue=smooth(6,12,ref[2]-B[i]);area[i]=Math.max(smooth(.02,.25,w[i]),tooth[i]*(1-blue)*(1-smooth(.03,.16,around[i])*(1-w[i])));}
 area=blur(area,W,H,Math.max(1,3*u));
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x,j=i*4,k=w[i]*power;mask[i]=Math.round(255*k);let r=data[j],g=data[j+1],b=data[j+2];
  if(k>.02){
   const base=lum(lo[0][i],lo[1][i],lo[2][i]),fine=lum(r,g,b)-base,relief=fine>0?Math.max(0,fine-12)*.85:Math.max(-34,Math.min(0,fine+6)*.45),warm=smooth(.02,.5,gumWide[i]);
   // roots near the gum are naturally a little darker and warmer
   const part=smooth(.19,.33,read(share,x,y)),shadow=1-.14*Math.max(0,1-Math.abs(part-.6)/.4),v=[0,1,2].map(c=>((read(fill[c],x,y)*(1-warm*[.05,.075,.12][c])+relief)*part+(read(gumFill[c],x,y)+relief)*(1-part))*shadow);if(part<.5)area[i]=0;r=r*(1-k)+v[0]*k;g=g*(1-k)+v[1]*k;b=b*(1-k)+v[2]*k;changed++;
  }
  const t=smooth(.35,.9,area[i])*.6*power*(1-gum[i]);
  if(t>.02){// the necks stay warmer than the edges, as on a clean natural tooth; yellowed enamel is lifted a little
   const y0=lum(r,g,b),warm=1.12+.55*smooth(.02,.45,gumWide[i]),lift=1+.07*t*smooth(3,14,B[i]-ref[2])*(1-smooth(E*.93,E*1.05,y0)),q=y0*lift;const nr=q*(1+eCr*(.6+.4*warm)),nb=q*(1+eCb*warm);if(nb>b+1){r+=(nr-r)*t*(nr<r?.4:.8);b+=(nb-b)*t;g=(y0+(q-y0)*t-.299*r-.114*b)/.587;}} // yellow is only ever taken away, and little is taken from the red, which would turn shaded teeth green
  if(k>.02||t>.02){out[j]=r;out[j+1]=g;out[j+2]=b;}
 }
 return {image:{data:out,width:W,height:H},mask,changed:changed/N};
}

// Where a tooth goes: neck and biting edge give its axis and height; left and right are its half-widths, in heights.
export function toothFrame(item,W,H){
 const a=[item.neck[0]*W,item.neck[1]*H],b=[item.edge[0]*W,item.edge[1]*H],h=Math.hypot(b[0]-a[0],b[1]-a[1]),v=[(b[0]-a[0])/h,(b[1]-a[1])/h],e=v[1]>=0?[v[1],-v[0]]:[-v[1],v[0]];
 const half=naturalRatio(item.n)/2,l=(item.left??half)*h,r=(item.right??half)*h;
 return {a,h,v,e,l,r,w:l+r};
}
export const fittedOutline=(item,W,H)=>{const f=toothFrame(item,W,H),m=item.n>20?-1:1;return SHAPES[item.n%10].unit.map(([x,y])=>{const u=m*x*f.w+(f.r-f.l)/2;return [(f.a[0]+u*f.e[0]+y*f.h*f.v[0])/W,(f.a[1]+u*f.e[1]+y*f.h*f.v[1])/H];});};

// Step 2 and 3. library: RGBA of the fictional mouth photo. item: {n, neck, edge, left, right, kind: 'composite' | 'crown', tone}
export function restoreTooth(im,library,item,colours){
 const {data,width:W,height:H}=im,f=toothFrame(item,W,H);if(!(f.h>=20)||!(f.w>=10))return {ok:false};
 const S=SHAPES[item.n%10],m=item.n>20?-1:1,shape=S.unit.map(([x,y])=>[m*x*f.w,y*f.h]).map(p=>[p[0]+(f.r-f.l)/2,p[1]]),pad=Math.ceil(.16*f.w)+3,crown=item.kind!=='composite',tone=item.tone??1;
 const cs=[[-f.l,0],[f.r,0],[-f.l,f.h],[f.r,f.h]].map(([x,y])=>[f.a[0]+x*f.e[0]+y*f.v[0],f.a[1]+x*f.e[1]+y*f.v[1]]);
 const X0=Math.max(0,Math.floor(Math.min(...cs.map(c=>c[0]))-pad)),Y0=Math.max(0,Math.floor(Math.min(...cs.map(c=>c[1]))-pad)),X1=Math.min(W,Math.ceil(Math.max(...cs.map(c=>c[0]))+pad)),Y1=Math.min(H,Math.ceil(Math.max(...cs.map(c=>c[1]))+pad)),w=X1-X0,h=Y1-Y0;
 if(w<8||h<8)return {ok:false};
 const mid=[],p=[0,0,0],near=[0,0];
 // the last few percent at the biting edge are not read: the source tooth has tiny chips there
 const kind=item.n%10,at=(lx,ly,q)=>{const d=ly/f.h;sample(library,(S.x0+S.x1)/2+m*(lx-(f.r-f.l)/2)/f.w*S.w/fuller(kind,clamp(d,0,1)),S.y0+(d>0?d*.95:d)*S.h,q);};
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
 for(let c=0;c<3;c++){const k=target[c]-base[c];for(let i=0;i<n;i++)lay[c][i]=clamp((lay[c][i]+k)*tone,0,255);}
 let mask=new Float32Array(n);const feather=Math.max(.8,.008*f.w);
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
  const under=(1-smooth(.3,.5,depth[i])),lip=Math.max(0,-d)/f.w,m=mask[i]*(1-gumNear[i]*under*(1-smooth(.02,.05,lip))),k=under*(1-smooth(0,.055,lip));
  for(let c=0;c<3;c++)out[j+c]=out[j+c]*(1-m)+lay[c][i]*(1-k*[.2,.34,.36][c])*m;
 }
 return {ok:true,patch:{x:X0,y:Y0,width:w,height:h,data:out}};
}
