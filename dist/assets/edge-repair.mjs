// Repair only the broken part of a front tooth, on the photo itself.
//
// Nothing is pasted from a template. The engine finds the tooth from one tap, works out
// where its natural outline would run, and rebuilds only the missing corner from the same
// tooth's own enamel (mirrored from its intact side and colour-matched to the seam).
// Every pixel outside that corner stays exactly as photographed.
//
// Pure functions on RGBA arrays, so the same code runs in the browser and in the Node tests.
// When it cannot do this safely it says why and draws nothing: a wrong picture shown to a
// patient is worse than no picture.

const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const median=list=>{if(!list.length)return 0;const s=Float64Array.from(list).sort();return s[s.length>>1];};

// ---------------------------------------------------------------- colour
const LIN=new Float32Array(256).map((_,i)=>{const c=i/255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);});
const fLab=t=>t>216/24389?Math.cbrt(t):(24389/27*t+16)/116;
export function labPlanes(data,w,h){
 const n=w*h,L=new Float32Array(n),A=new Float32Array(n),B=new Float32Array(n);
 for(let i=0,j=0;i<n;i++,j+=4){
  const r=LIN[data[j]],g=LIN[data[j+1]],b=LIN[data[j+2]];
  const fx=fLab((.4124564*r+.3575761*g+.1804375*b)/.95047),fy=fLab(.2126729*r+.7151522*g+.0721750*b),fz=fLab((.0193339*r+.1191920*g+.9503041*b)/1.08883);
  L[i]=116*fy-16;A[i]=500*(fx-fy);B[i]=200*(fy-fz);
 }
 return {L,A,B,w,h};
}

// ---------------------------------------------------------------- image grids
export function boxCrop(image,x0,y0,cw,ch,k){
 const w=Math.max(1,Math.floor(cw/k)),h=Math.max(1,Math.floor(ch/k)),out=new Uint8ClampedArray(w*h*4),src=image.data,W=image.width,H=image.height;
 for(let y=0;y<h;y++){
  const ya=Math.max(0,Math.floor(y0+y*k)),yb=Math.min(H,Math.max(ya+1,Math.ceil(y0+(y+1)*k)));
  for(let x=0;x<w;x++){
   const xa=Math.max(0,Math.floor(x0+x*k)),xb=Math.min(W,Math.max(xa+1,Math.ceil(x0+(x+1)*k)));
   let r=0,g=0,b=0,n=0;
   for(let yy=ya;yy<yb;yy++)for(let xx=xa;xx<xb;xx++){const j=(yy*W+xx)*4;r+=src[j];g+=src[j+1];b+=src[j+2];n++;}
   const o=(y*w+x)*4,d=n||1;out[o]=r/d;out[o+1]=g/d;out[o+2]=b/d;out[o+3]=255;
  }
 }
 return {data:out,width:w,height:h};
}
function gaussBlur(src,w,h,sigma){
 const r=Math.max(1,Math.ceil(sigma*2.5)),ker=new Float32Array(2*r+1);let s=0;
 for(let i=-r;i<=r;i++){const v=Math.exp(-i*i/(2*sigma*sigma));ker[i+r]=v;s+=v;}
 for(let i=0;i<ker.length;i++)ker[i]/=s;
 const tmp=new Float32Array(w*h),out=new Float32Array(w*h);
 for(let y=0;y<h;y++){const row=y*w;for(let x=0;x<w;x++){let a=0;for(let i=-r;i<=r;i++){const xx=x+i<0?0:x+i>=w?w-1:x+i;a+=src[row+xx]*ker[i+r];}tmp[row+x]=a;}}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0;for(let i=-r;i<=r;i++){const yy=y+i<0?0:y+i>=h?h-1:y+i;a+=tmp[yy*w+x]*ker[i+r];}out[y*w+x]=a;}
 return out;
}
function squareExtreme(src,w,h,r,max){
 const tmp=new Float32Array(w*h),out=new Float32Array(w*h);
 for(let y=0;y<h;y++){const row=y*w;for(let x=0;x<w;x++){let m=max?-1e9:1e9;for(let i=-r;i<=r;i++){const xx=x+i<0?0:x+i>=w?w-1:x+i,v=src[row+xx];if(max?v>m:v<m)m=v;}tmp[row+x]=m;}}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){let m=max?-1e9:1e9;for(let i=-r;i<=r;i++){const yy=y+i<0?0:y+i>=h?h-1:y+i,v=tmp[yy*w+x];if(max?v>m:v<m)m=v;}out[y*w+x]=m;}
 return out;
}

// ---------------------------------------------------------------- masks and distances
const BIG=1e9;
// squared distance from every pixel to the nearest pixel where feature is set (Felzenszwalb and Huttenlocher)
export function edt2(feature,w,h){
 const out=new Float32Array(w*h),m=Math.max(w,h),f=new Float64Array(m),d=new Float64Array(m),v=new Int32Array(m),z=new Float64Array(m+1);
 const line=n=>{
  let k=0;v[0]=0;z[0]=-Infinity;z[1]=Infinity;
  for(let q=1;q<n;q++){
   let s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*q-2*v[k]);
   while(s<=z[k]){k--;s=((f[q]+q*q)-(f[v[k]]+v[k]*v[k]))/(2*q-2*v[k]);}
   k++;v[k]=q;z[k]=s;z[k+1]=Infinity;
  }
  k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;const t=q-v[k];d[q]=t*t+f[v[k]];}
 };
 for(let x=0;x<w;x++){for(let y=0;y<h;y++)f[y]=feature[y*w+x]?0:BIG;line(h);for(let y=0;y<h;y++)out[y*w+x]=d[y];}
 for(let y=0;y<h;y++){for(let x=0;x<w;x++)f[x]=out[y*w+x];line(w);for(let x=0;x<w;x++)out[y*w+x]=d[x];}
 return out;
}
const not=(m)=>{const o=new Uint8Array(m.length);for(let i=0;i<m.length;i++)o[i]=m[i]?0:1;return o;};
export function dilate(m,w,h,r){const d=edt2(m,w,h),o=new Uint8Array(w*h),t=r*r+1e-6;for(let i=0;i<o.length;i++)o[i]=d[i]<=t?1:0;return o;}
export function erode(m,w,h,r){const d=edt2(not(m),w,h),o=new Uint8Array(w*h),t=r*r+1e-6;for(let i=0;i<o.length;i++)o[i]=m[i]&&d[i]>t?1:0;return o;}
export const open=(m,w,h,r)=>dilate(erode(m,w,h,r),w,h,r);
export const close=(m,w,h,r)=>erode(dilate(m,w,h,r),w,h,r);
// signed distance in pixels: negative inside the mask, positive outside, zero on the edge
export function signedDistance(m,w,h){
 const inside=edt2(not(m),w,h),outside=edt2(m,w,h),o=new Float32Array(w*h);
 for(let i=0;i<o.length;i++)o[i]=m[i]?-(Math.sqrt(inside[i])-.5):Math.sqrt(outside[i])-.5;
 return o;
}
export function componentOf(mask,w,h,seed){
 const out=new Uint8Array(w*h);if(seed<0||!mask[seed])return out;
 const stack=new Int32Array(w*h);let sp=0;stack[sp++]=seed;out[seed]=1;
 while(sp){const p=stack[--sp],x=p%w;
  if(x>0&&mask[p-1]&&!out[p-1]){out[p-1]=1;stack[sp++]=p-1;}
  if(x<w-1&&mask[p+1]&&!out[p+1]){out[p+1]=1;stack[sp++]=p+1;}
  if(p>=w&&mask[p-w]&&!out[p-w]){out[p-w]=1;stack[sp++]=p-w;}
  if(p<w*h-w&&mask[p+w]&&!out[p+w]){out[p+w]=1;stack[sp++]=p+w;}
 }
 return out;
}
// components of a mask, largest first: [{mask, size}]
export function components(mask,w,h,minSize=1){
 const seen=new Uint8Array(w*h),list=[];
 for(let s=0;s<w*h;s++){
  if(!mask[s]||seen[s])continue;
  const c=componentOf(mask,w,h,s);let n=0;for(let i=0;i<c.length;i++)if(c[i]){seen[i]=1;n++;}
  if(n>=minSize)list.push({mask:c,size:n});
 }
 return list.sort((a,b)=>b.size-a.size);
}
function fillHoles(m,w,h){
 const outside=new Uint8Array(w*h),inv=not(m),stack=[];
 for(let x=0;x<w;x++){if(inv[x])stack.push(x);if(inv[(h-1)*w+x])stack.push((h-1)*w+x);}
 for(let y=0;y<h;y++){if(inv[y*w])stack.push(y*w);if(inv[y*w+w-1])stack.push(y*w+w-1);}
 while(stack.length){const p=stack.pop();if(outside[p]||!inv[p])continue;outside[p]=1;const x=p%w;if(x>0)stack.push(p-1);if(x<w-1)stack.push(p+1);if(p>=w)stack.push(p-w);if(p<w*h-w)stack.push(p+w);}
 const o=new Uint8Array(w*h);for(let i=0;i<o.length;i++)o[i]=m[i]||!outside[i]?1:0;return o;
}
const count=m=>{let n=0;for(let i=0;i<m.length;i++)if(m[i])n++;return n;};
function bounds(m,w,h){let x0=w,y0=h,x1=-1,y1=-1;for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}return x1<0?null:{x0,y0,x1,y1};}

// ---------------------------------------------------------------- finding the tooth
const TOOTH={darkDrop:28,redRise:8,yellowRise:13,blueDrop:20,lineThreshold:4.2};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const rotate=(v,deg)=>{const t=deg*Math.PI/180,c=Math.cos(t),s=Math.sin(t);return [c*v[0]-s*v[1],s*v[0]+c*v[1]];};
// the tooth's own colour around the tap, ignoring gum and shadow
function tapReference(lab,tx,ty,rad){
 const {L,A,B,w,h}=lab,ls=[],as=[],bs=[];
 for(let y=Math.max(0,Math.round(ty)-rad);y<=Math.min(h-1,Math.round(ty)+rad);y++)for(let x=Math.max(0,Math.round(tx)-rad);x<=Math.min(w-1,Math.round(tx)+rad);x++){
  if((x-tx)*(x-tx)+(y-ty)*(y-ty)>rad*rad)continue;const i=y*w+x;
  if(A[i]<14&&L[i]>45&&L[i]<97){ls.push(L[i]);as.push(A[i]);bs.push(B[i]);}
 }
 return ls.length<10?null:{L:median(ls),a:median(as),b:median(bs)};
}
function enamelLike(lab,ref){
 const {L,A,B}=lab,n=L.length,E=new Uint8Array(n);
 for(let i=0;i<n;i++){
  const l=L[i],a=A[i],b=B[i],glare=l>ref.L+4&&Math.hypot(a,b)<11;
  E[i]=glare||!(l<ref.L-TOOTH.darkDrop||a>ref.a+TOOTH.redRise||b>ref.b+TOOTH.yellowRise||b<ref.b-TOOTH.blueDrop)?1:0;
 }
 return E;
}
// thin dark lines: where the tooth meets its neighbours, the biting edge, cracks
function darkLines(L,w,h,r,thr){
 const s=gaussBlur(L,w,h,.7),closed=squareExtreme(squareExtreme(s,w,h,r,true),w,h,r,false),o=new Uint8Array(w*h);
 for(let i=0;i<o.length;i++)o[i]=closed[i]-s[i]>thr?1:0;
 return o;
}
// Which side of the gum-line marks the tooth is on: the side that looks like enamel, not gum, lip or shadow.
function toothDirection(lab,m,e,W0){
 const {L,A,w,h}=lab,nrm=[-e[1],e[0]],good=[],sc=[];
 for(const sgn of [1,-1]){
  const cx=m[0]+sgn*nrm[0]*W0*.55,cy=m[1]+sgn*nrm[1]*W0*.55,r=W0*.22,ls=[],as=[];let n=0,ok=0;
  for(let y=Math.max(0,Math.floor(cy-r));y<=Math.min(h-1,Math.ceil(cy+r));y++)for(let x=Math.max(0,Math.floor(cx-r));x<=Math.min(w-1,Math.ceil(cx+r));x++){
   if((x-cx)*(x-cx)+(y-cy)*(y-cy)>r*r)continue;n++;const i=y*w+x;ls.push(L[i]);as.push(A[i]);if(A[i]<12&&L[i]>52)ok++;
  }
  good.push(n?ok/n:0);sc.push(n?median(ls)-1.2*median(as):-1e9);
 }
 const pick=k=>k===0?[nrm[0],nrm[1]]:[-nrm[0],-nrm[1]];
 if(Math.max(...good)>=.4&&Math.abs(good[0]-good[1])>=.15)return pick(good[0]>good[1]?0:1);
 if(Math.max(...good)>=.3&&Math.abs(sc[0]-sc[1])>=8)return pick(sc[0]>sc[1]?0:1);
 return null;
}

// ---------------------------------------------------------------- finding the tooth (geodesic version)
// grows a mask outward, one pixel ring at a time, only through pixels where `allowed` is set
function growThrough(m,allowed,w,h,steps){
 let cur=m;
 for(let s=0;s<steps;s++){
  const d=dilate(cur,w,h,1),nx=new Uint8Array(cur);let any=false;
  for(let i=0;i<nx.length;i++)if(d[i]&&!nx[i]&&allowed[i]){nx[i]=1;any=true;}
  if(!any)break;cur=nx;
 }
 return cur;
}
// ---- a small priority queue for the geodesic search
function heapPush(H,key,val){
 if(H.n>=H.k.length){const k=new Float32Array(H.k.length*2),v=new Int32Array(H.v.length*2);k.set(H.k);v.set(H.v);H.k=k;H.v=v;}
 let i=H.n++;const k=H.k,v=H.v;
 while(i>0){const p=(i-1)>>1;if(k[p]<=key)break;k[i]=k[p];v[i]=v[p];i=p;}
 k[i]=key;v[i]=val;
}
function heapPop(H){
 const k=H.k,v=H.v,top=v[0];H.top=k[0];const n=--H.n;
 if(n>0){
  const key=k[n],val=v[n];let i=0;
  for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&k[c+1]<k[c])c++;if(k[c]>=key)break;k[i]=k[c];v[i]=v[c];i=c;}
  k[i]=key;v[i]=val;
 }
 return top;
}
// how strongly the colour changes at every pixel (glare is clipped so that a highlight is not an edge)
function colourEdges(lab,ref){
 const {L,A,B,w,h}=lab,n=w*h,Lc=new Float32Array(n);
 for(let i=0;i<n;i++)Lc[i]=Math.min(L[i],ref.L+6);
 const l=gaussBlur(Lc,w,h,.9),a=gaussBlur(A,w,h,.9),b=gaussBlur(B,w,h,.9),G=new Float32Array(n);
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,lx=l[i+1]-l[i-1],ly=l[i+w]-l[i-w],ax=a[i+1]-a[i-1],ay=a[i+w]-a[i-w],bx=b[i+1]-b[i-1],by=b[i+w]-b[i-w];
  G[i]=.5*Math.sqrt(lx*lx+ly*ly+.5*(ax*ax+ay*ay+bx*bx+by*by));
 }
 return G;
}
// The tooth's own colour: the middle of the tooth, a little above the gum line.
function coreReference(lab,g){
 const {L,A,B,w,h}=lab,ls=[],as=[],bs=[];let n=0;
 const r=Math.ceil(1.1*g.W0);
 for(let y=Math.max(0,Math.floor(g.m[1]-r));y<=Math.min(h-1,Math.ceil(g.m[1]+r));y++)for(let x=Math.max(0,Math.floor(g.m[0]-r));x<=Math.min(w-1,Math.ceil(g.m[0]+r));x++){
  const px=x-g.m[0],py=y-g.m[1],t=px*g.e[0]+py*g.e[1],s=px*g.uInc[0]+py*g.uInc[1];
  if(Math.abs(t)>.3*g.W0||s<.3*g.W0||s>1.0*g.W0)continue;
  n++;const i=y*w+x;if(A[i]<14&&L[i]>45&&L[i]<97){ls.push(L[i]);as.push(A[i]);bs.push(B[i]);}
 }
 return ls.length<Math.max(12,.4*n)?null:{L:median(ls),a:median(as),b:median(bs)};
}
// The tooth is found by letting two regions compete: one grows from the middle of the tooth, the other from everything that
// cannot be tooth (gum below the marks, far to the sides, non-enamel colours). Each pixel joins the region it can reach
// by the path that crosses the fewest colour edges, so the border settles on the real edge of the tooth, and in a flat
// stretch (a neighbour of the same colour with no visible line) halfway between the two.
export function segmentTooth(lab,tap,g,opt={}){
 if(opt.legacy)return segmentToothSlab(lab,tap,g,opt);
 const {w,h}=lab,n=w*h,W0=g.W0;
 const ref=coreReference(lab,g);if(!ref)return {ok:false,reason:'tap-off-tooth'};
 const E=enamelLike(lab,ref),G=colourEdges(lab,ref);
 const beta=opt.edgeCost??2.5,gmax=opt.edgeCap??12,cost=new Float32Array(n);
 for(let i=0;i<n;i++)cost[i]=1+beta*Math.min(G[i],gmax);
 // colours that are clearly not enamel (dark mouth, gum, lip, dark lines) are walls: neither region may grow through them
 const nonE=components(not(E),w,h,opt.minNonEnamel??6),wall=new Uint8Array(n);
 for(const c of nonE)for(let i=0;i<n;i++)if(c.mask[i])wall[i]=1;
 const fg=new Uint8Array(n),bg=new Uint8Array(n),half=W0*(opt.reach??.95);let nFg=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,px=x-g.m[0],py=y-g.m[1],t=px*g.e[0]+py*g.e[1],s=px*g.uInc[0]+py*g.uInc[1];
  if(Math.abs(t)<=.3*W0&&s>=.3*W0&&s<=1.0*W0&&E[i]&&!wall[i]){fg[i]=1;nFg++;}
  else if(!wall[i]&&(s<=-.4*W0||Math.abs(t)>=half||s>=2.4*W0))bg[i]=1;
 }
 if(nFg<.1*W0*W0)return {ok:false,reason:'tap-off-tooth',ref};
 const dist=new Float32Array(n).fill(Infinity),owner=new Uint8Array(n),H={k:new Float32Array(1<<16),v:new Int32Array(1<<16),n:0,top:0};
 for(let i=0;i<n;i++)if(fg[i]||bg[i]){dist[i]=0;owner[i]=fg[i]?1:2;heapPush(H,0,i);}
 while(H.n){
  const i=heapPop(H),d=H.top;if(d>dist[i])continue;
  const x=i%w,y=(i-x)/w,ci=cost[i],o=owner[i];
  for(let dy=-1;dy<=1;dy++){const yy=y+dy;if(yy<0||yy>=h)continue;
   for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy)continue;const xx=x+dx;if(xx<0||xx>=w)continue;
    const j=yy*w+xx;if(wall[j])continue;
    const nd=d+(dx&&dy?.70711:.5)*(ci+cost[j]);
    if(nd<dist[j]){dist[j]=nd;owner[j]=o;heapPush(H,nd,j);}
   }}
 }
 let M0=new Uint8Array(n);for(let i=0;i<n;i++)M0[i]=owner[i]===1?1:0;
 let seed=-1,best=1e18;const cx=g.m[0]+g.uInc[0]*.6*W0,cy=g.m[1]+g.uInc[1]*.6*W0;
 for(let i=0;i<n;i++)if(fg[i]){const x=i%w,y=(i-x)/w,d=(x-cx)*(x-cx)+(y-cy)*(y-cy);if(d<best){best=d;seed=i;}}
 let tooth=componentOf(M0,w,h,seed);
 tooth=close(fillHoles(tooth,w,h),w,h,Math.max(1,Math.round(W0*.02)));
 tooth=open(tooth,w,h,Math.max(1,Math.round(W0*.015)));
 // the rim of a tooth is often translucent, yellower or bluer than its middle: take it in, a few pixels at most, unless it is dark or red
 const room=new Uint8Array(n);
 for(let i=0;i<n;i++)room[i]=(lab.L[i]<ref.L-45||lab.A[i]>ref.A+16||bg[i])?0:1;
 tooth=growThrough(tooth,room,w,h,Math.max(2,Math.round(W0*.07)));
 const comp=components(tooth,w,h,1)[0];if(!comp)return {ok:false,reason:'tap-off-tooth',ref};
 tooth=comp.mask;
 const bb=bounds(tooth,w,h),area=comp.size;
 if(bb.x0<=1||bb.y0<=1||bb.x1>=w-2||bb.y1>=h-2)return {ok:false,reason:'tooth-cut-off',ref,mask:tooth};
 if(area<.3*W0*W0||area>2.6*W0*W0)return {ok:false,reason:'tooth-shape',ref,mask:tooth,area};
 return {ok:true,mask:tooth,ref,bounds:bb,area,edges:G,enamel:E};
}

// The first version: the enamel-coloured area around the tap, cut off by dark lines and a fixed-width slab. Kept for comparison.
// The tooth is the enamel-coloured area around the tap, cut off from its neighbours by dark lines
// and by the width the two gum-line marks allow.
function segmentToothSlab(lab,tap,g,opt={}){
 const {w,h}=lab,n=w*h,size=Math.max(w,h);
 const rad=Math.max(3,Math.round(g.W0*.1)),ref=tapReference(lab,tap[0],tap[1],rad);
 if(!ref)return {ok:false,reason:'tap-off-tooth'};
 const E=enamelLike(lab,ref),lineR=Math.max(2,Math.round(g.W0*.035)),lines=dilate(darkLines(lab.L,w,h,lineR,opt.lineThreshold??TOOTH.lineThreshold),w,h,1);
 const half=g.W0*(opt.slab??.6);
 let M0=new Uint8Array(n);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x;if(!E[i]||lines[i])continue;
  const px=x-g.m[0],py=y-g.m[1],lat=px*g.e[0]+py*g.e[1],along=px*g.uInc[0]+py*g.uInc[1];
  if(Math.abs(lat)>half||along<-.3*g.W0||along>2.1*g.W0)continue;
  M0[i]=1;
 }
 M0=open(M0,w,h,1);
 const tix=clamp(Math.round(tap[0]),0,w-1),tiy=clamp(Math.round(tap[1]),0,h-1),rho=clamp(.06*g.W0,1.5,6);
 const core=open(M0,w,h,rho);
 let seed=-1,best=1e18;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(core[i]){const d=(x-tix)*(x-tix)+(y-tiy)*(y-tiy);if(d<best){best=d;seed=i;}}}
 if(seed<0||best>(g.W0*.5)**2)return {ok:false,reason:'tap-off-tooth',ref};
 const grown=dilate(componentOf(core,w,h,seed),w,h,rho+1.5),cand=new Uint8Array(n);
 for(let i=0;i<n;i++)cand[i]=grown[i]&&M0[i]?1:0;
 let tooth=componentOf(cand,w,h,seed);
 tooth=close(fillHoles(tooth,w,h),w,h,Math.max(1,Math.round(g.W0*.02)));
 tooth=open(tooth,w,h,Math.max(1,Math.round(g.W0*.015)));
 const comp=components(tooth,w,h,1)[0];if(!comp)return {ok:false,reason:'tap-off-tooth',ref};
 tooth=comp.mask;
 const bb=bounds(tooth,w,h),area=comp.size;
 if(bb.x0<=1||bb.y0<=1||bb.x1>=w-2||bb.y1>=h-2)return {ok:false,reason:'tooth-cut-off',ref,mask:tooth};
 if(area<.25*g.W0*g.W0||area>2.8*g.W0*g.W0)return {ok:false,reason:'tooth-shape',ref,mask:tooth,area};
 return {ok:true,mask:tooth,ref,bounds:bb,area};
}


// ---------------------------------------------------------------- its natural outline
function samplePixels(M,w,h,cap){
 let n=0;for(let i=0;i<M.length;i++)if(M[i])n++;
 const step=Math.max(1,Math.floor(n/cap)),xs=[],ys=[];let c=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(M[y*w+x]&&c++%step===0){xs.push(x);ys.push(y);}
 return {xs,ys,total:n};
}
// share of the mask that is still inside the mask after mirroring it across the line through q with direction d
function mirrorOverlap(M,w,h,pts,q,d){
 let hit=0;const n=pts.xs.length;
 for(let i=0;i<n;i++){
  const px=pts.xs[i],py=pts.ys[i],t=2*((px-q[0])*d[0]+(py-q[1])*d[1]),rx=Math.round(2*q[0]-px+t*d[0]),ry=Math.round(2*q[1]-py+t*d[1]);
  if(rx>=0&&rx<w&&ry>=0&&ry<h&&M[ry*w+rx])hit++;
 }
 return hit/(2*n-hit);
}
// The mirror line of the tooth. A chip removes part of the outline, so the line is fitted to the outline that is still there:
// it is the line that maps most of the tooth's edge onto its own edge, and a stretch of edge that has no partner (the chip)
// counts for no more than a fixed amount instead of dragging the line toward itself.
function fitMirror(M,w,h,g){
 const all=samplePixels(M,w,h,6000),at=(x,y)=>[(x-g.m[0])*g.uInc[0]+(y-g.m[1])*g.uInc[1],(x-g.m[0])*g.e[0]+(y-g.m[1])*g.e[1]];
 let sLo=1e9,sHi=-1e9;for(let i=0;i<all.xs.length;i++){const s=at(all.xs[i],all.ys[i])[0];if(s<sLo)sLo=s;if(s>sHi)sHi=s;}
 const len=sHi-sLo,T=[];
 for(let f=.15;f<.56;f+=.05){let lo=1e9,hi=-1e9;for(let i=0;i<all.xs.length;i++){const [s,t]=at(all.xs[i],all.ys[i]);if(s>=sLo+f*len&&s<sLo+(f+.05)*len){if(t<lo)lo=t;if(t>hi)hi=t;}}if(hi-lo>.5*g.W0)T.push((lo+hi)/2);}
 const c0=T.length?median(T):0,sc=sLo+.6*len,mid=[g.m[0]+sc*g.uInc[0]+c0*g.e[0],g.m[1]+sc*g.uInc[1]+c0*g.e[1]];
 // edge pixels of the tooth, away from the gum end (gum colour and glare blur the outline there)
 const inner=erode(M,w,h,1),edge=new Uint8Array(w*h),ex=[],ey=[];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(M[i]&&!inner[i]){edge[i]=1;if(at(x,y)[0]>=sLo+.1*len){ex.push(x);ey.push(y);}}}
 const dist=edt2(edge,w,h),cap=.07*g.W0,step=Math.max(1,Math.floor(ex.length/1500));
 const loss=(q,d)=>{
  let sum=0,n=0;
  for(let i=0;i<ex.length;i+=step){
   const px=ex[i],py=ey[i],t=2*((px-q[0])*d[0]+(py-q[1])*d[1]),rx=Math.round(2*q[0]-px+t*d[0]),ry=Math.round(2*q[1]-py+t*d[1]);
   sum+=rx>=0&&rx<w&&ry>=0&&ry<h?Math.min(cap,Math.sqrt(dist[ry*w+rx])):cap;n++;
  }
  return n?sum/n:cap;
 };
 const trial=(deg,t)=>{const d=rotate(g.uInc,deg),q=[mid[0]+t*g.e[0],mid[1]+t*g.e[1]];return {deg,t,d,q,loss:loss(q,d)};};
 let best={loss:1e9};
 for(let deg=-10;deg<=10;deg+=1)for(let t=-.14*g.W0;t<=.14*g.W0;t+=g.W0/50){const r=trial(deg,t);if(r.loss<best.loss)best=r;}
 const d0=best.deg,t1=best.t;
 for(let deg=d0-1;deg<=d0+1;deg+=.25)for(let t=t1-g.W0/50;t<=t1+g.W0/50;t+=g.W0/200){const r=trial(deg,t);if(r.loss<best.loss)best=r;}
 const pts={xs:[],ys:[]};for(let i=0;i<all.xs.length;i++)if(at(all.xs[i],all.ys[i])[0]>=sLo+.4*len){pts.xs.push(all.xs[i]);pts.ys.push(all.ys[i]);}
 return {q:best.q,d:best.d,deg:best.deg,score:mirrorOverlap(M,w,h,pts,best.q,best.d),edgeFit:1-best.loss/cap,sLo,sHi};
}
function mirrorOf(M,w,h,q,d){
 const R=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const t=2*((x-q[0])*d[0]+(y-q[1])*d[1]),rx=Math.round(2*q[0]-x+t*d[0]),ry=Math.round(2*q[1]-y+t*d[1]);if(rx>=0&&rx<w&&ry>=0&&ry<h&&M[ry*w+rx])R[y*w+x]=1;}
 return R;
}
// Where the tooth would end if it were whole: the tooth joined with its own reflection, in the biting-edge half only.
export function completeOutline(M,w,h,g,axis,opt={}){
 const n=w*h,R=mirrorOf(M,w,h,axis.q,axis.d),areaM=count(M);
 let sLo=1e9,sHi=-1e9;
 const along=(x,y)=>(x-axis.q[0])*axis.d[0]+(y-axis.q[1])*axis.d[1],lat=(x,y)=>(x-axis.q[0])*-axis.d[1]+(y-axis.q[1])*axis.d[0];
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(M[y*w+x]){const s=along(x,y);if(s<sLo)sLo=s;if(s>sHi)sHi=s;}
 const zone=sLo+(opt.zoneStart??.45)*(sHi-sLo),raw=new Uint8Array(n);let tLo=1e9,tHi=-1e9;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(!(M[i]||R[i]))continue;if(along(x,y)<zone)continue;const t=lat(x,y);if(t<tLo)tLo=t;if(t>tHi)tHi=t;if(R[i]&&!M[i])raw[i]=1;}
 const Wt=tHi-tLo,ra=Math.max(1.2,.025*Wt);
 let A=open(raw,w,h,ra);
 const keep=new Uint8Array(n);for(const c of components(A,w,h,Math.max(3,Math.round(.008*areaM))))for(let i=0;i<n;i++)if(c.mask[i])keep[i]=1;
 A=dilate(keep,w,h,ra+.5);for(let i=0;i<n;i++)A[i]=A[i]&&raw[i]?1:0;
 const near=dilate(A,w,h,2.5),flat=new Float32Array(n);for(let i=0;i<n;i++)flat[i]=M[i]||A[i]?1:0;
 const soft=gaussBlur(flat,w,h,Math.max(1,.012*Wt)),whole=new Uint8Array(n),added=new Uint8Array(n);
 for(let i=0;i<n;i++){whole[i]=M[i]||(soft[i]>.5&&near[i])?1:0;added[i]=whole[i]&&!M[i]?1:0;}
 const edge=gaussBlur(whole,w,h,Math.max(1.2,.013*Wt));
 return {whole,added,soft:edge,mirror:R,width:Wt,areaAdded:count(added),areaTooth:areaM,zoneStart:zone};
}

// ---------------------------------------------------------------- rebuilding the missing enamel
function bilinear(f,w,h,x,y){
 x=clamp(x,0,w-1);y=clamp(y,0,h-1);
 const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1),fx=x-x0,fy=y-y0;
 return (f[y0*w+x0]*(1-fx)+f[y0*w+x1]*fx)*(1-fy)+(f[y1*w+x0]*(1-fx)+f[y1*w+x1]*fx)*fy;
}
function bilinearRGB(data,W,H,x,y,out){
 x=clamp(x,0,W-1);y=clamp(y,0,H-1);
 const x0=Math.floor(x),y0=Math.floor(y),x1=Math.min(W-1,x0+1),y1=Math.min(H-1,y0+1),fx=x-x0,fy=y-y0,a=(y0*W+x0)*4,b=(y0*W+x1)*4,c=(y1*W+x0)*4,d=(y1*W+x1)*4;
 for(let k=0;k<3;k++)out[k]=(data[a+k]*(1-fx)+data[b+k]*fx)*(1-fy)+(data[c+k]*(1-fx)+data[d+k]*fx)*fy;
}
// Poisson blending: the new enamel keeps the texture of its source, and its colour is pulled
// smoothly to match the tooth where the two meet. known = pixels held at the photographed colour.
function poissonFill(omega,known,S,valid,I,w,h,iters){
 const n=w*h,list=[];for(let i=0;i<n;i++)if(omega[i])list.push(i);
 const C=[0,1,2].map(c=>Float32Array.from(I[c]));
 const off=[0,0,0];let cnt=0;const ringMean=[0,0,0];let rc=0;
 for(let i=0;i<n;i++)if(known[i]){for(let c=0;c<3;c++)ringMean[c]+=I[c][i];rc++;if(valid[i]){for(let c=0;c<3;c++)off[c]+=I[c][i]-S[c][i];cnt++;}}
 if(!rc)return null;
 for(let c=0;c<3;c++){ringMean[c]/=rc;off[c]=cnt?off[c]/cnt:0;}
 for(const i of list)for(let c=0;c<3;c++)C[c][i]=valid[i]?S[c][i]+off[c]:ringMean[c];
 const state=new Uint8Array(n);for(let i=0;i<n;i++)state[i]=omega[i]?1:known[i]?2:0;
 for(let it=0;it<iters;it++){
  for(const p of list){
   const x=p%w,nb=[x>0?p-1:-1,x<w-1?p+1:-1,p>=w?p-w:-1,p<n-w?p+w:-1];
   for(let c=0;c<3;c++){
    let sum=0,k=0;
    for(const q of nb){if(q<0||!state[q])continue;sum+=C[c][q];k++;if(valid[p]&&valid[q])sum+=S[c][p]-S[c][q];}
    if(k)C[c][p]+=1.7*(sum/k-C[c][p]);
   }
  }
 }
 return {C,offset:off};
}
const FAIL=(reason,extra={})=>({ok:false,reason,...extra});
export const REPAIR_REASONS={
 'tooth-too-small':['Dent trop petite sur la photo. Rapprochez-vous ou agrandissez.','Tooth too small in the photo. Move closer or zoom in.'],
 'side-unclear':['Impossible de voir de quel côté se trouve la dent. Placez les deux repères sur le bord de la gencive.','Cannot tell which side of the marks the tooth is on. Place both marks on the gum edge.'],
 'tap-off-tooth':['Les repères ne sont pas sur une dent bien éclairée.','The marks are not on a well-lit tooth.'],
 'tooth-cut-off':['La dent touche le bord de la photo. Recadrez avec plus de marge.','The tooth touches the photo edge. Reframe with more margin.'],
 'tooth-shape':['Contour de la dent non fiable (dents voisines collées ou reflets).','The tooth outline is not reliable (touching neighbours or glare).'],
 'not-symmetric':['Cette dent n’est pas assez symétrique pour reconstruire le bord automatiquement.','This tooth is not symmetric enough to rebuild its edge automatically.'],
 'no-defect':['Aucune partie manquante assez grande n’a été détectée.','No missing part large enough was detected.'],
 'too-large':['La partie manquante est trop grande pour un aperçu automatique.','The missing part is too large for an automatic preview.'],
 'no-intact-side':['Pas assez de dent intacte pour reprendre sa texture.','Not enough intact tooth to borrow its texture from.'],
 'texture-mismatch':['La teinte des deux côtés de la dent est trop différente.','The two sides of the tooth differ too much in colour.'],
 'edge-invalid':['Les trois repères du bord doivent dessiner un coin arrondi : début, sommet, fin.','The three edge marks must outline a rounded corner: start, tip, end.']
};

// image: {data: RGBA, width, height}. marks: {a:[x,y], b:[x,y]}, the two edges of the tooth at the gum line, as fractions of the photo.
// Returns {ok:true, patch:{x,y,width,height,data}, report} or {ok:false, reason, report}.
export function repairBrokenTooth(image,marks,options={}){
 const W=image.width,H=image.height,pa=[marks.a[0]*W-.5,marks.a[1]*H-.5],pb=[marks.b[0]*W-.5,marks.b[1]*H-.5];
 const W0n=Math.hypot(pb[0]-pa[0],pb[1]-pa[1]);
 if(!(W0n>=40))return FAIL('tooth-too-small');
 const e=[(pb[0]-pa[0])/W0n,(pb[1]-pa[1])/W0n],m0=[(pa[0]+pb[0])/2,(pa[1]+pb[1])/2];
 const k=Math.max(1,W0n/(options.analysisWidth??110)),half=2.3*W0n;
 const cx0=Math.max(0,Math.floor(m0[0]-half)),cy0=Math.max(0,Math.floor(m0[1]-half)),cx1=Math.min(W,Math.ceil(m0[0]+half)),cy1=Math.min(H,Math.ceil(m0[1]+half));
 const crop=boxCrop(image,cx0,cy0,cx1-cx0,cy1-cy0,k),w=crop.width,h=crop.height,n=w*h;
 const toA=p=>[(p[0]-cx0+.5)/k-.5,(p[1]-cy0+.5)/k-.5],toN=p=>[cx0+(p[0]+.5)*k-.5,cy0+(p[1]+.5)*k-.5];
 const lab=labPlanes(crop.data,w,h),mA=toA(m0),W0=W0n/k,report={scale:k,toothWidthPx:Math.round(W0n)};
 const uInc=toothDirection(lab,mA,e,W0);if(!uInc)return FAIL('side-unclear',{report});
 const g={m:mA,e,uInc,W0},tap=[mA[0]+uInc[0]*.55*W0,mA[1]+uInc[1]*.55*W0];
 const seg=segmentTooth(lab,tap,g,options);
 const debug=options.debug?{crop:{x0:cx0,y0:cy0,k,w,h},g,tap,seg}:null;
 if(!seg.ok)return FAIL(seg.reason,{report,debug});
 const M=seg.mask,axis=fitMirror(M,w,h,g);
 report.symmetry=+axis.score.toFixed(3);report.edgeFit=+axis.edgeFit.toFixed(3);report.axisAngle=+axis.deg.toFixed(1);
 if(debug)debug.axis=axis;
 if(axis.score<(options.minSymmetry??.72))return FAIL('not-symmetric',{report,debug});
 const done=completeOutline(M,w,h,g,axis,options);
 report.addedPct=+(100*done.areaAdded/done.areaTooth).toFixed(2);
 if(debug)Object.assign(debug,{done});
 if(done.areaAdded<(options.minAdded??.012)*done.areaTooth)return FAIL('no-defect',{report,debug});
 if(done.areaAdded>(options.maxAdded??.32)*done.areaTooth)return FAIL('too-large',{report,debug});
 const bandPx=clamp((options.band??.045)*done.width,2,7),feather=clamp(.03*done.width,1.5,4);
 const grow=dilate(done.added,w,h,bandPx+feather+.5),omega=new Uint8Array(n);
 for(let i=0;i<n;i++)omega[i]=grow[i]&&(M[i]||done.added[i])?1:0;
 const near=dilate(omega,w,h,1.5),Mer=erode(M,w,h,1.5),omegaGuard=dilate(omega,w,h,1.5),known=new Uint8Array(n);
 for(let i=0;i<n;i++)known[i]=near[i]&&!omega[i]&&Mer[i]?1:0;
 // analysis-scale planes and the mirrored source for every pixel that matters
 const I=[new Float32Array(n),new Float32Array(n),new Float32Array(n)],S=[new Float32Array(n),new Float32Array(n),new Float32Array(n)],valid=new Uint8Array(n),tmp=[0,0,0];
 for(let i=0;i<n;i++){I[0][i]=crop.data[i*4];I[1][i]=crop.data[i*4+1];I[2][i]=crop.data[i*4+2];}
 const q=axis.q,d=axis.d;let nOmega=0,nValid=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x;if(!(omega[i]||known[i]))continue;
  const t=2*((x-q[0])*d[0]+(y-q[1])*d[1]),rx=2*q[0]-x+t*d[0],ry=2*q[1]-y+t*d[1];
  bilinearRGB(crop.data,w,h,rx,ry,tmp);S[0][i]=tmp[0];S[1][i]=tmp[1];S[2][i]=tmp[2];
  const ix=Math.round(rx),iy=Math.round(ry),inside=ix>=0&&ix<w&&iy>=0&&iy<h;
  valid[i]=inside&&M[iy*w+ix]&&!omegaGuard[iy*w+ix]?1:0;
  if(omega[i]&&(done.added[i])){nOmega++;if(valid[i])nValid++;}
 }
 report.validPct=+(100*nValid/Math.max(1,nOmega)).toFixed(1);
 if(nValid<(options.minValid??.5)*nOmega)return FAIL('no-intact-side',{report,debug});
 let rs=0,rn=0;const mo=[0,0,0];
 for(let i=0;i<n;i++)if(known[i]&&valid[i]){for(let c=0;c<3;c++)mo[c]+=I[c][i]-S[c][i];rn++;}
 if(rn<8)return FAIL('no-intact-side',{report,debug});
 for(let c=0;c<3;c++)mo[c]/=rn;
 for(let i=0;i<n;i++)if(known[i]&&valid[i]){let s=0;for(let c=0;c<3;c++)s+=(I[c][i]-S[c][i]-mo[c])**2;rs+=s/3;}
 report.seamSpread=+Math.sqrt(rs/rn).toFixed(1);report.seamShift=mo.map(v=>+v.toFixed(1));
 if(report.seamSpread>(options.maxSeamSpread??16))return FAIL('texture-mismatch',{report,debug});
 const solved=poissonFill(omega,known,S,valid,I,w,h,options.iterations??320);
 if(!solved)return FAIL('no-intact-side',{report,debug});
 // fields that the full-resolution render reads
 const phiAdded=signedDistance(done.added,w,h),O=[new Float32Array(n),new Float32Array(n),new Float32Array(n)],V=new Float32Array(n);
 for(let i=0;i<n;i++)if(omega[i]){V[i]=valid[i];if(valid[i])for(let c=0;c<3;c++)O[c][i]=solved.C[c][i]-S[c][i];}
 const Vs=gaussBlur(V,w,h,.8);
 const bo=bounds(omega,w,h),pad=3;
 const nx0=Math.max(0,Math.floor(toN([bo.x0-pad,0])[0])),nx1=Math.min(W-1,Math.ceil(toN([bo.x1+pad,0])[0])),ny0=Math.max(0,Math.floor(toN([0,bo.y0-pad])[1])),ny1=Math.min(H-1,Math.ceil(toN([0,bo.y1+pad])[1]));
 const pw=nx1-nx0+1,ph=ny1-ny0+1,out=new Uint8ClampedArray(pw*ph*4),bandN=bandPx*k,featN=feather*k,outGrow=options.grow??.1;
 const qn=toN(q),srcPix=[0,0,0];let changed=0;
 for(let y=0;y<ph;y++)for(let x=0;x<pw;x++){
  const X=nx0+x,Y=ny0+y,o=(y*pw+x)*4,s=(Y*W+X)*4;
  out[o]=image.data[s];out[o+1]=image.data[s+1];out[o+2]=image.data[s+2];out[o+3]=image.data[s+3];
  const ax=(X-cx0+.5)/k-.5,ay=(Y-cy0+.5)/k-.5;
  if(ax<0||ay<0||ax>w-1||ay>h-1)continue;
  const dA=bilinear(phiAdded,w,h,ax,ay)*k,cover=bilinear(done.soft,w,h,ax,ay);
  const aSeam=clamp((bandN+featN-dA)/featN,0,1),aOut=smooth(.5-outGrow-.3,.5-outGrow+.3,cover),alpha=aSeam*aOut;
  if(alpha<=0)continue;
  const t=2*((X-qn[0])*d[0]+(Y-qn[1])*d[1]),rx=2*qn[0]-X+t*d[0],ry=2*qn[1]-Y+t*d[1];
  bilinearRGB(image.data,W,H,rx,ry,srcPix);
  const v=clamp(bilinear(Vs,w,h,ax,ay),0,1);
  for(let c=0;c<3;c++){
   const lift=bilinear(O[c],w,h,ax,ay),flat=bilinear(solved.C[c],w,h,ax,ay),fill=v*(srcPix[c]+lift)+(1-v)*flat;
   out[o+c]=clamp(Math.round(image.data[s+c]*(1-alpha)+fill*alpha),0,255);
  }
  if(out[o]!==image.data[s]||out[o+1]!==image.data[s+1]||out[o+2]!==image.data[s+2])changed++;
 }
 report.changedPx=changed;
 if(debug)Object.assign(debug,{omega,known,valid,solved,W0});
 return {ok:true,patch:{x:nx0,y:ny0,width:pw,height:ph,data:out},report,debug};
}


// ---------------------------------------------------------------- by hand: three taps on the missing edge
// The dentist taps where the intact edge ends, the tip of the corner as it should be, and where the intact edge begins
// again. A smooth curve (a parabola through the three points) is the new edge. Only what lies between that curve and the
// broken edge is repainted, from the enamel right next to it; every other pixel stays as photographed. The engine decides
// nothing about the shape: the dentist does. That is why this works on any tooth in any photo.
function labOne(r,g,b,o){
 const R=LIN[Math.round(clamp(r,0,255))],G=LIN[Math.round(clamp(g,0,255))],Bl=LIN[Math.round(clamp(b,0,255))];
 const fx=fLab((.4124564*R+.3575761*G+.1804375*Bl)/.95047),fy=fLab(.2126729*R+.7151522*G+.0721750*Bl),fz=fLab((.0193339*R+.1191920*G+.9503041*Bl)/1.08883);
 o[0]=116*fy-16;o[1]=500*(fx-fy);o[2]=200*(fy-fz);
}
// 1 = clearly the same enamel as the reference, 0 = clearly something else (dark mouth, gum, lip)
function enamelKeep(l,a,b,ref){
 const dl=l<ref.L?ref.L-l:.35*(l-ref.L),da=a-ref.a,db=b-ref.b;
 return 1-smooth(14,28,Math.sqrt(dl*dl+da*da+db*db));
}
function fillPolygon(poly,w,h){
 const m=new Uint8Array(w*h),n=poly.length;
 for(let y=0;y<h;y++){
  const xs=[];
  for(let i=0;i<n;i++){const a=poly[i],b=poly[(i+1)%n];if((a[1]<=y&&b[1]>y)||(b[1]<=y&&a[1]>y))xs.push(a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]));}
  xs.sort((p,q)=>p-q);
  for(let j=0;j+1<xs.length;j+=2){const x0=Math.max(0,Math.ceil(xs[j]-.5)),x1=Math.min(w-1,Math.floor(xs[j+1]-.5));for(let x=x0;x<=x1;x++)m[y*w+x]=1;}
 }
 return m;
}
// the same noise every time (the tests and the saved cases must not change from one run to the next)
function hashNoise(x,y,c){
 let s=0;
 for(let j=0;j<4;j++){let v=(Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(c*4+j+1,2246822519))|0;v=Math.imul(v^(v>>>13),1274126177);v^=v>>>16;s+=(v>>>0)/4294967296;}
 return (s-2)*1.7320508;
}
function segDist(px,py,a,b){
 const vx=b[0]-a[0],vy=b[1]-a[1],l2=vx*vx+vy*vy;
 let t=l2>0?((px-a[0])*vx+(py-a[1])*vy)/l2:0;t=t<0?0:t>1?1:t;
 const x=a[0]+t*vx-px,y=a[1]+t*vy-py;return Math.sqrt(x*x+y*y);
}
// solves a 3x3 linear system; null when it is singular
function solve3(A,b){
 const M=A.map((r,i)=>[...r,b[i]]);
 for(let c=0;c<3;c++){
  let p=c;for(let r=c+1;r<3;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;
  if(Math.abs(M[p][c])<1e-9)return null;
  [M[c],M[p]]=[M[p],M[c]];
  for(let r=c+1;r<3;r++){const f=M[r][c]/M[c][c];for(let j=c;j<4;j++)M[r][j]-=f*M[c][j];}
 }
 const x=[0,0,0];
 for(let r=2;r>=0;r--){let s=M[r][3];for(let j=r+1;j<3;j++)s-=M[r][j]*x[j];x[r]=s/M[r][r];}
 return x;
}
export function repairByEdge(image,edge,options={}){
 const W=image.width,H=image.height,P=[edge.p[0]*W-.5,edge.p[1]*H-.5],T=[edge.tip[0]*W-.5,edge.tip[1]*H-.5],Q=[edge.q[0]*W-.5,edge.q[1]*H-.5];
 const dx=Q[0]-P[0],dy=Q[1]-P[1],L=Math.hypot(dx,dy);
 if(!(L>=24))return FAIL('edge-invalid');
 const Mc=[(P[0]+Q[0])/2,(P[1]+Q[1])/2];let nx=-dy/L,ny=dx/L;
 let bulge=(T[0]-Mc[0])*nx+(T[1]-Mc[1])*ny;
 if(bulge<0){nx=-nx;ny=-ny;bulge=-bulge;}
 const slide=((T[0]-Mc[0])*dx+(T[1]-Mc[1])*dy)/L;
 if(bulge<.05*L||bulge>1.4*L||Math.abs(slide)>.9*L)return FAIL('edge-invalid');
 const inward=[-nx,-ny],ctrl=[2*T[0]-Mc[0],2*T[1]-Mc[1]],report={chordPx:Math.round(L),bulgePct:Math.round(100*bulge/L)};
 const k=Math.max(1,L/(options.analysisWidth??90)),half=1.5*L+bulge;
 const cx0=Math.max(0,Math.floor(Mc[0]-half)),cy0=Math.max(0,Math.floor(Mc[1]-half)),cx1=Math.min(W,Math.ceil(Mc[0]+half)),cy1=Math.min(H,Math.ceil(Mc[1]+half));
 const crop=boxCrop(image,cx0,cy0,cx1-cx0,cy1-cy0,k),w=crop.width,h=crop.height,n=w*h;
 const toA=p=>[(p[0]-cx0+.5)/k-.5,(p[1]-cy0+.5)/k-.5];
 // the enamel next to the break: a strip just inside the chord, ignoring glare and shadow
 const px=[0,0,0],lb=[0,0,0],ls=[],as=[],bs=[];
 for(let iu=0;iu<=10;iu++)for(let id=0;id<=7;id++){
  const u=.1+.8*iu/10,d=(.12+.45*id/7)*L,X=P[0]+dx*u+inward[0]*d,Y=P[1]+dy*u+inward[1]*d;
  if(X<0||Y<0||X>W-1||Y>H-1)continue;
  bilinearRGB(image.data,W,H,X,Y,px);labOne(px[0],px[1],px[2],lb);
  if(lb[0]<30||lb[0]>98)continue;ls.push(lb[0]);as.push(lb[1]);bs.push(lb[2]);
 }
 if(ls.length<14)return FAIL('tap-off-tooth',{report});
 const ref={L:median(ls),a:median(as),b:median(bs)};
 if(ref.L<38||ref.a>26)return FAIL('tap-off-tooth',{report});
 report.reference=[ref.L,ref.a,ref.b].map(v=>+v.toFixed(1));
 // the new tooth: the area between the new edge and a line a little inside the broken edge
 const unit=[dx/L,dy/L],inset=.03*L,arcN=[];
 for(let i=0;i<=64;i++){const t=i/64,a=(1-t)*(1-t),b=2*(1-t)*t,c=t*t;arcN.push([a*P[0]+b*ctrl[0]+c*Q[0],a*P[1]+b*ctrl[1]+c*Q[1]]);}
 const shape=(m)=>arcN.concat([[Q[0]-unit[0]*inset+inward[0]*m,Q[1]-unit[1]*inset+inward[1]*m],[P[0]+unit[0]*inset+inward[0]*m,P[1]+unit[1]*inset+inward[1]*m]]);
 const polyN=shape((options.margin??.45)*L),deepN=shape((options.deep??.85)*L);
 const region=fillPolygon(polyN.map(toA),w,h),deepRegion=fillPolygon(deepN.map(toA),w,h),lab=labPlanes(crop.data,w,h),keep=new Float32Array(n);
 for(let i=0;i<n;i++)keep[i]=enamelKeep(lab.L[i],lab.A[i],lab.B[i],ref);
 // Beyond that line, a deeper notch is repainted too, but only its non-enamel pixels (dark mouth, gum), and only where they
// join the new tooth through non-enamel pixels: a dark crack farther inside the tooth stays as photographed. The yellowish
// band of a fresh fracture (dentine) is treated the same way, also just beside the two ends of the break.
 const m=(options.margin??.45)*L;
 // where every analysis pixel lies: u along the chord from P to Q, v depth inward from the chord line (photo pixels)
 const uA=new Float32Array(n),vA=new Float32Array(n);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,X=(x+.5)*k-.5+cx0-P[0],Y=(y+.5)*k-.5+cy0-P[1];uA[i]=X*unit[0]+Y*unit[1];vA[i]=X*inward[0]+Y*inward[1];}
 const scarOn=(options.scar??1)>0,scarLike=(l,a,b)=>{const dl=ref.L-l;return dl>=6&&dl<=34&&b-ref.b>=8&&a-ref.a<=9;};
 const scarA=new Uint8Array(n),flare=new Uint8Array(n),nearReg=dilate(region,w,h,Math.max(1.5,.1*L/k));
 if(scarOn)for(let i=0;i<n;i++){scarA[i]=scarLike(lab.L[i],lab.A[i],lab.B[i])?1:0;flare[i]=nearReg[i]&&vA[i]>=.03*L&&vA[i]<=.85*L&&uA[i]>=-.14*L&&uA[i]<=1.14*L?1:0;}
 const deepPaint=new Uint8Array(n),queue=[];
 for(let i=0;i<n;i++)if(region[i]&&(keep[i]<.5||scarA[i])){deepPaint[i]=1;queue.push(i);}
 for(let qi=0;qi<queue.length;qi++){
  const j=queue[qi],x=j%w;
  for(const q of [x>0?j-1:-1,x<w-1?j+1:-1,j>=w?j-w:-1,j<n-w?j+w:-1])if(q>=0&&!deepPaint[q]&&((deepRegion[q]&&keep[q]<.5)||(flare[q]&&scarA[q]))){deepPaint[q]=1;queue.push(q);}
 }
 const deepOnly=new Uint8Array(n);let nDeep=0,nNon=0;
 for(let i=0;i<n;i++){if(deepPaint[i]&&!region[i]){deepOnly[i]=1;nDeep++;}if(region[i]&&keep[i]<.5)nNon++;}
 const nRegion=count(region);
 report.paintedPct=+(100*(nNon+nDeep)/Math.max(1,nRegion)).toFixed(1);
 if(nNon<.08*nRegion||nNon<10)return FAIL('no-defect',{report});
 // the new colour comes from the enamel of this tooth only: what joins, through enamel, the strip just inside the new tooth
 // (a neighbouring tooth across a gap does not join it)
 const U=new Uint8Array(n);for(let i=0;i<n;i++)U[i]=region[i]||deepOnly[i]?1:0;
 const Ud=dilate(U,w,h,1),near=dilate(Ud,w,h,Math.max(3,.3*L/k)),reached=new Uint8Array(n),stack=[];
 for(let i=0;i<n;i++)if(!Ud[i]&&keep[i]>=.6&&vA[i]>=m&&vA[i]<=m+.3*L&&uA[i]>=.05*L&&uA[i]<=.95*L){reached[i]=1;stack.push(i);}
 if(stack.length<8)for(let i=0;i<n;i++)reached[i]=!Ud[i]&&near[i]&&keep[i]>=.6?1:0;
 else for(let qi=0;qi<stack.length;qi++){
  const j=stack[qi],x=j%w;
  for(const q of [x>0?j-1:-1,x<w-1?j+1:-1,j>=w?j-w:-1,j<n-w?j+w:-1])if(q>=0&&!reached[q]&&!Ud[q]&&keep[q]>=.5&&vA[q]>=-.15*L&&vA[q]<=m+1.1*L&&uA[q]>=-.4*L&&uA[q]<=1.4*L){reached[q]=1;stack.push(q);}
 }
 const known=new Uint8Array(n),wide=[];let nKnown=0;
 for(let i=0;i<n;i++){
  if(!reached[i]||Ud[i]||keep[i]<.6)continue;
  if(near[i]){known[i]=1;nKnown++;}
  if(vA[i]>=m-.05*L&&vA[i]<=m+1.0*L&&uA[i]>=-.1*L&&uA[i]<=1.1*L)wide.push(i);
 }
 if(nKnown<20)return FAIL('tap-off-tooth',{report});
 const Is=[0,1,2].map(c=>{const a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=crop.data[i*4+c];return gaussBlur(a,w,h,.8);});
 // shading: a gentle plane (fitted on the enamel just inside, robustly) carries the tooth's own light-to-dark gradient into the new part
 const reach=(m+bulge)/L+.05,cap=options.shadeCap??22,shade=options.shade??0,coef=[];
 const fitPlane=(c,noDepth)=>{
  const y=Is[c];let c0=0,c1=0,c2=0;
  if(wide.length>=30&&shade>0){
   const wt=new Float32Array(wide.length).fill(1);
   for(let it=0;it<4;it++){
    let a00=0,a01=0,a02=0,a11=0,a12=0,a22=0,b0=0,b1=0,b2=0;
    for(let t=0;t<wide.length;t++){const i=wide[t],f1=uA[i]/L-.5,f2=(vA[i]-m)/L,q=wt[t];a00+=q;a01+=q*f1;a02+=q*f2;a11+=q*f1*f1;a12+=q*f1*f2;a22+=q*f2*f2;b0+=q*y[i];b1+=q*f1*y[i];b2+=q*f2*y[i];}
    const ridge=1e-3*a00,sol=solve3([[a00,a01,a02],[a01,a11+ridge,a12],[a02,a12,a22+ridge]],[b0,b1,b2]);
    if(!sol)break;
    [c0,c1,c2]=sol;
    const res=wide.map(i=>Math.abs(y[i]-(c0+c1*(uA[i]/L-.5)+c2*(vA[i]-m)/L))),sc=Math.max(1.5,1.4826*median(res));
    for(let t=0;t<wide.length;t++)wt[t]=res[t]<=1.5*sc?1:1.5*sc/res[t];
   }
   c1=clamp(.8*shade*c1,-cap,cap);c2=noDepth?0:clamp(.8*shade*c2,-cap/reach,cap/reach);
   let sw=0,sv=0;for(let t=0;t<wide.length;t++){const i=wide[t];sw+=wt[t];sv+=wt[t]*(y[i]-c1*(uA[i]/L-.5)-c2*(vA[i]-m)/L);}
   c0=sv/Math.max(sw,1e-6);
  }else{
   const seam=[];for(let i=0;i<n;i++)if(known[i]&&vA[i]>=m&&vA[i]<=m+.3*L&&uA[i]>=0&&uA[i]<=L)seam.push(y[i]);
   if(seam.length>=12)c0=median(seam);else{let sv=0,sw=0;for(let i=0;i<n;i++)if(known[i]){sv+=y[i];sw++;}c0=sv/sw;}
  }
  return [c0,c1,c2];
 };
 // the tooth is often brighter inside (a reflection) than at its edge, so the gradient is only ever carried towards the edge as a darkening
 // the tooth is usually a little darker or more translucent right at its edge than inside: measured on the intact edge on
 // both sides of the break, then carried along the new edge
 const edgeOff=[0,0,0],firm=new Uint8Array(n);for(let i=0;i<n;i++)firm[i]=keep[i]>=.85?1:0;
 const firmE=erode(firm,w,h,1),edgeIdx=[],seamIdx=[];
 for(let i=0;i<n;i++){
  if(!reached[i]||Ud[i]||!firmE[i])continue;
  if((uA[i]<-.02*L||uA[i]>1.02*L)&&uA[i]>=-.4*L&&uA[i]<=1.4*L&&vA[i]>=.02*L&&vA[i]<=.25*L)edgeIdx.push(i);
  else if(known[i]&&vA[i]>=m&&vA[i]<=m+.3*L&&uA[i]>=0&&uA[i]<=L)seamIdx.push(i);
 }
 const tone=options.edgeTone??1,toneCap=options.toneCap??14;
 if(tone>0&&edgeIdx.length>=12&&seamIdx.length>=12)for(let c=0;c<3;c++)edgeOff[c]=clamp(tone*(median(edgeIdx.map(i=>Is[c][i]))-median(seamIdx.map(i=>Is[c][i]))),-toneCap,toneCap);
 report.edgeTone=edgeOff.map(v=>+v.toFixed(1));
 const probe=fitPlane(1,false),noDepth=!(options.shadeUp??false)&&probe[2]<0;
 for(let c=0;c<3;c++)coef.push(fitPlane(c,noDepth));
 report.shade=coef.map(v=>+v[2].toFixed(1));
 const planeAt=(c,i)=>coef[c][0]+coef[c][1]*(uA[i]/L-.5)+coef[c][2]*clamp((vA[i]-m)/L,-reach,1.2)+edgeOff[c]*(1-smooth(.1*L,m,vA[i]));
 // what the plane cannot explain (local colour, the seam) is carried in from the surrounding enamel, smoothly
 const Rz=[0,1,2].map(()=>new Float32Array(n)),list=[];
 for(let i=0;i<n;i++){if(known[i])for(let c=0;c<3;c++)Rz[c][i]=Is[c][i]-planeAt(c,i);else if(Ud[i])list.push(i);}
 for(let it=0;it<(options.iterations??260);it++)for(const p of list){
  const x=p%w;let k4=0;const sum=[0,0,0];
  for(const q of [x>0?p-1:-1,x<w-1?p+1:-1,p>=w?p-w:-1,p<n-w?p+w:-1]){if(q<0||!(Ud[q]||known[q]))continue;k4++;for(let c=0;c<3;c++)sum[c]+=Rz[c][q];}
  if(k4)for(let c=0;c<3;c++)Rz[c][p]+=1.7*(sum[c]/k4-Rz[c][p]);
 }
 const Bf=[0,1,2].map(c=>{const a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=planeAt(c,i)+(known[i]||Ud[i]?Rz[c][i]:0);return a;});
 // the grain of this photo, measured on the enamel next to the break (used where no texture can be copied)
 const hp=[[],[],[]];
 for(let iu=0;iu<=16;iu++)for(let id=0;id<=10;id++){
  const u=.1+.8*iu/16,d=(.12+.45*id/10)*L,X=Math.round(P[0]+dx*u+inward[0]*d),Y=Math.round(P[1]+dy*u+inward[1]*d);
  if(X<1||Y<1||X>=W-1||Y>=H-1)continue;
  for(let c=0;c<3;c++){let nb=0;for(let yy=-1;yy<=1;yy++)for(let xx=-1;xx<=1;xx++)if(xx||yy)nb+=image.data[((Y+yy)*W+X+xx)*4+c];hp[c].push(image.data[(Y*W+X)*4+c]-nb/8);}
 }
 const sigma=hp.map(a=>{if(a.length<20)return 0;let m1=0;for(const v of a)m1+=v;m1/=a.length;let v2=0;for(const v of a)v2+=(v-m1)*(v-m1);return Math.min(6,Math.sqrt(v2/a.length)/1.0607);});
 report.grain=sigma.map(v=>+v.toFixed(1));
 // texture: the fine detail of this tooth's own enamel, mirrored across the inner line, so the new part has real grain and streaks
 const sigHp=Math.max(1.2,.012*L),vOf=(X,Y)=>(X-P[0])*inward[0]+(Y-P[1])*inward[1];
 let tx0=1e9,ty0=1e9,tx1=-1e9,ty1=-1e9;
 for(const v of polyN){const dv=2*(m-vOf(v[0],v[1])),r=[v[0]+dv*inward[0],v[1]+dv*inward[1]];for(const p of [v,r]){tx0=Math.min(tx0,p[0]);ty0=Math.min(ty0,p[1]);tx1=Math.max(tx1,p[0]);ty1=Math.max(ty1,p[1]);}}
 const tpad=Math.ceil(3*sigHp)+8,tbx0=Math.max(0,Math.floor(tx0-tpad)),tby0=Math.max(0,Math.floor(ty0-tpad)),tbx1=Math.min(W-1,Math.ceil(tx1+tpad)),tby1=Math.min(H-1,Math.ceil(ty1+tpad));
 const texGain=options.texture??1,nat=boxCrop(image,tbx0,tby0,tbx1-tbx0+1,tby1-tby0+1,1),tw=nat.width,th=nat.height,HP=[],hpClamp=[];
 let gate=null;
 if(texGain>0&&tw>=4&&th>=4){
  const g2=new Float32Array(tw*th);
  for(let c=0;c<3;c++){
   const ch=new Float32Array(tw*th);for(let i=0;i<tw*th;i++)ch[i]=nat.data[i*4+c];
   const bl=gaussBlur(ch,tw,th,sigHp);for(let i=0;i<ch.length;i++){ch[i]-=bl[i];g2[i]+=ch[i]/3;}
   HP.push(ch);hpClamp.push(Math.max(1,3.7*median(Array.from(ch,Math.abs))));
  }
  // a patch of the tooth with strong structure (the edge of a reflection, a crack) is not copied: that would draw it twice
  const sq=new Float32Array(tw*th);for(let i=0;i<sq.length;i++)sq[i]=g2[i]*g2[i];
  const en=gaussBlur(sq,tw,th,2*sigHp+1),sr=Math.max(.5,1.4826*median(Array.from(g2,Math.abs)));
  gate=new Float32Array(tw*th);for(let i=0;i<gate.length;i++)gate[i]=1-smooth(2.2*sr,3.6*sr,Math.sqrt(en[i]));
 }
 const useTex=HP.length===3&&gate!==null;
 // render at the photo's own resolution: a crisp anti-aliased new edge, soft seams on the inside, nothing changes elsewhere
 const Ub=gaussBlur(Float32Array.from(deepOnly),w,h,.8),nPoly=polyN.length,featherIn=Math.max(2,(options.feather??.14)*L),featherLat=Math.max(1.5,.03*L);
 const scarSoft=lv=>{const dl=ref.L-lv[0];return smooth(4,8,dl)*(1-smooth(34,40,dl))*smooth(6,10,lv[2]-ref.b)*(1-smooth(8,13,lv[1]-ref.a));};
 let bx0=1e9,by0=1e9,bx1=-1e9,by1=-1e9;for(const v of polyN.concat(deepN)){bx0=Math.min(bx0,v[0]);by0=Math.min(by0,v[1]);bx1=Math.max(bx1,v[0]);by1=Math.max(by1,v[1]);}
 const pad=3,nx0=Math.max(0,Math.floor(bx0-pad)),ny0=Math.max(0,Math.floor(by0-pad)),nx1=Math.min(W-1,Math.ceil(bx1+pad)),ny1=Math.min(H-1,Math.ceil(by1+pad));
 const pw=nx1-nx0+1,ph=ny1-ny0+1,out=new Uint8ClampedArray(pw*ph*4),hpv=[0,0,0];let changed=0;
 for(let y=0;y<ph;y++)for(let x=0;x<pw;x++){
  const X=nx0+x,Y=ny0+y,o=(y*pw+x)*4,s=(Y*W+X)*4;
  out[o]=image.data[s];out[o+1]=image.data[s+1];out[o+2]=image.data[s+2];out[o+3]=image.data[s+3];
  const a=toA([X,Y]);if(a[0]<0||a[1]<0||a[0]>w-1||a[1]>h-1)continue;
  let dArc=1e9,dIn=1e9,dLat=1e9,cross=0;
  for(let e=0;e<nPoly;e++){
   const pa=polyN[e],pb=polyN[e+1<nPoly?e+1:0],d=segDist(X,Y,pa,pb);
   if(e<64){if(d<dArc)dArc=d;}else if(e===65){if(d<dIn)dIn=d;}else if(d<dLat)dLat=d;
   if((pa[1]<=Y&&pb[1]>Y)||(pb[1]<=Y&&pa[1]>Y)){if(pa[0]+(Y-pa[1])*(pb[0]-pa[0])/(pb[1]-pa[1])>X)cross^=1;}
  }
  const inside=cross===1;
  let alpha=clamp(.5-(inside?-dArc:dArc),0,1)*(inside?smooth(0,featherIn,dIn)*smooth(0,featherLat,dLat):1);
  if(!inside&&dArc>1)alpha=0;
  if(Ub){const u=clamp(bilinear(Ub,w,h,a[0],a[1])*1.25,0,1);if(u>0){labOne(image.data[s],image.data[s+1],image.data[s+2],lb);alpha=Math.max(alpha,u*Math.max(1-enamelKeep(lb[0],lb[1],lb[2],ref),scarOn?scarSoft(lb):0));}}
  if(alpha<=.004)continue;
  let ws=0;
  const vN=vOf(X,Y);
  if(useTex&&vN<m-.5){
   const rd=2*(m-vN),RX=X+rd*inward[0],RY=Y+rd*inward[1],ra=toA([RX,RY]);
   ws=smooth(.5,.85,bilinear(keep,w,h,ra[0],ra[1]))*clamp(bilinear(gate,tw,th,RX-tbx0,RY-tby0),0,1);
   if(ws>0)for(let c=0;c<3;c++)hpv[c]=clamp(bilinear(HP[c],tw,th,RX-tbx0,RY-tby0),-hpClamp[c],hpClamp[c]);
  }
  for(let c=0;c<3;c++){
   const fill=bilinear(Bf[c],w,h,a[0],a[1])+(ws>0?texGain*ws*hpv[c]:0)+(1-ws)*sigma[c]*(options.grain??.5)*hashNoise(X,Y,c);
   out[o+c]=clamp(Math.round(image.data[s+c]*(1-alpha)+fill*alpha),0,255);
  }
  if(out[o]!==image.data[s]||out[o+1]!==image.data[s+1]||out[o+2]!==image.data[s+2])changed++;
 }
 report.changedPx=changed;
 if(changed<12)return FAIL('no-defect',{report});
 return {ok:true,patch:{x:nx0,y:ny0,width:pw,height:ph,data:out},report};
}
