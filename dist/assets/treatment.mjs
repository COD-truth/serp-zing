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
 const lit=median(e.map(i=>L[i])),half=e.filter(i=>L[i]>=lit),red=median(half.map(i=>A[i])),bright=half.filter(i=>A[i]<=red); // glare on the gum is redder than enamel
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

// Step 1. Yellow-brown deposits take the enamel colour. strength 0 to 1.
export function scaleTeeth(im,colours,strength=.8){
 const {data,width:W,height:H}=im,N=W*H,{L,A,B}=labPlanes(data,W,H),ref=labOf(colours.enamel);let w=new Float32Array(N);
 for(let i=0;i<N;i++){const over=B[i]-ref[2];if(over<4||L[i]<36)continue;w[i]=smooth(5,17,over)*smooth(36,50,L[i])*(1-smooth(22,30,A[i]))*smooth(1.05,1.5,B[i]/Math.max(1,A[i]));}
 w=blur(w,W,H,Math.max(1,W/900));
 const out=new Uint8ClampedArray(data),lum=(r,g,b)=>.299*r+.587*g+.114*b,E=lum(...colours.enamel);let changed=0;
 for(let i=0;i<N;i++){const k=w[i]*strength;if(k<.02)continue;const j=i*4,Y=lum(data[j],data[j+1],data[j+2]),t=Math.min(1.12,Math.pow(Y/E,.5));for(let c=0;c<3;c++)out[j+c]=data[j+c]*(1-k)+colours.enamel[c]*t*k;changed++;}
 return {image:{data:out,width:W,height:H},changed:changed/N};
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
  if(mask[i]>0)for(let c=0;c<3;c++)out[j+c]=out[j+c]*(1-mask[i])+lay[c][i]*mask[i];
 }
 return {ok:true,patch:{x:X0,y:Y0,width:w,height:h,data:out}};
}
