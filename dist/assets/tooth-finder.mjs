// Finds teeth and decay on a photo with a small neural network that runs on the device. No photo leaves the phone.
// Network: MobileNetV3-small features (timm, Apache-2.0) with a light decoder, trained on the public Dentalai photos (CC BY 4.0).
const MEAN=[.485,.456,.406],STD=[.229,.224,.225];
let net=null;
export function useNetwork(json,buffer){net={...json,ops:json.ops,buf:buffer};for(const o of net.ops)for(const c of o.t==='conv'?[o]:o.t==='se'?[o.r,o.e]:[]){const per=c.k*c.k*c.i/c.g,q=new Int8Array(buffer,c.w[0],c.o*per),s=new Float32Array(buffer,c.w[1],c.o),W=new Float32Array(c.o*per);for(let a=0;a<c.o;a++)for(let b=0;b<per;b++)W[a*per+b]=q[a*per+b]*s[a];c.W=W;c.B=new Float32Array(buffer,c.w[2],c.o);}return net;}
export const hasNetwork=()=>!!net;
function conv(x,c){
 const {w,h,d}=x,k=c.k,s=c.s,p=c.p,W=Math.floor((w+2*p-k)/s)+1,H=Math.floor((h+2*p-k)/s)+1,n=W*H,out=new Float32Array(c.o*n),V=c.W;
 if(k===1&&c.g===1){for(let o=0;o<c.o;o++){const y=out.subarray(o*n,(o+1)*n).fill(c.B[o]);let i=0;for(;i+3<c.i;i+=4){const a=V[o*c.i+i],b=V[o*c.i+i+1],e=V[o*c.i+i+2],f=V[o*c.i+i+3],A=i*n,B=A+n,E=B+n,F=E+n;for(let q=0;q<n;q++)y[q]+=a*d[A+q]+b*d[B+q]+e*d[E+q]+f*d[F+q];}for(;i<c.i;i++){const a=V[o*c.i+i],A=i*n;for(let q=0;q<n;q++)y[q]+=a*d[A+q];}}}
 else{const per=c.i/c.g;for(let o=0;o<c.o;o++){const y=out.subarray(o*n,(o+1)*n).fill(c.B[o]);for(let j=0;j<per;j++){const base=(c.g===1?j:o)*w*h;for(let a=0;a<k;a++)for(let b=0;b<k;b++){const v=V[(o*per+j)*k*k+a*k+b];if(!v)continue;const X0=Math.max(0,Math.ceil((p-b)/s)),X1=Math.min(W,Math.floor((w-1+p-b)/s)+1);for(let Y=0;Y<H;Y++){const sy=Y*s+a-p;if(sy<0||sy>=h)continue;let q=base+sy*w+X0*s+b-p,t=Y*W+X0;for(let X=X0;X<X1;X++,q+=s)y[t++]+=v*d[q];}}}}}
 if(c.a==='r')for(let i=0;i<out.length;i++){if(out[i]<0)out[i]=0;}else if(c.a==='h')for(let i=0;i<out.length;i++){const v=out[i];out[i]=v<=-3?0:v>=3?v:v*(v+3)/6;}
 return {w:W,h:H,d:out};
}
export function runNetwork(d,w,h){ // d: planar, normalised RGB
 let x={w,h,d},held=null;const kept=[],taps=[];
 for(const o of net.ops){
  if(o.t==='conv')x=conv(x,o);else if(o.t==='keep')kept.push(x);else if(o.t==='tap')taps[o.n]=x;else if(o.t==='from')x=taps[o.n];else if(o.t==='hold')held=x;
  else if(o.t==='add'){const k=kept.pop().d;for(let i=0;i<k.length;i++)x.d[i]+=k[i];}
  else if(o.t==='se'){const n=x.w*x.h,c=x.d.length/n,m=new Float32Array(c);for(let a=0;a<c;a++){let s=0;for(let i=a*n;i<(a+1)*n;i++)s+=x.d[i];m[a]=s/n;}const r=conv({w:1,h:1,d:m},{...o.r,a:'r'}),e=conv(r,o.e).d;for(let a=0;a<c;a++){const g=Math.min(1,Math.max(0,e[a]/6+.5));for(let i=a*n;i<(a+1)*n;i++)x.d[i]*=g;}}
  else if(o.t==='up'){const n=x.w*x.h,c=x.d.length/n;for(let a=0;a<c;a++)for(let Y=0;Y<x.h;Y++){const sy=Math.floor(Y*held.h/x.h)*held.w;for(let X=0;X<x.w;X++)x.d[a*n+Y*x.w+X]+=held.d[a*held.w*held.h+sy+Math.floor(X*held.w/x.w)];}}
 }
 return x;
}
// Photo -> probability maps for tooth, tooth centre and decay, on a grid that covers the photo exactly
export function findMaps(im){
 const [w,h]=net.size,s=Math.min(w/im.width,h/im.height),nw=Math.round(im.width*s),nh=Math.round(im.height*s),ox=(w-nw)>>1,oy=(h-nh)>>1,d=new Float32Array(3*w*h);for(let c=0;c<3;c++)d.fill(-MEAN[c]/STD[c],c*w*h,(c+1)*w*h);
 for(let y=0;y<nh;y++){const y0=Math.floor(y*im.height/nh),y1=Math.max(y0+1,Math.floor((y+1)*im.height/nh)),sy=Math.max(1,(y1-y0)>>2);for(let x=0;x<nw;x++){const x0=Math.floor(x*im.width/nw),x1=Math.max(x0+1,Math.floor((x+1)*im.width/nw)),sx=Math.max(1,(x1-x0)>>2);let r=0,g=0,b=0,k=0;for(let Y=y0;Y<y1;Y+=sy)for(let X=x0;X<x1;X+=sx){const j=(Y*im.width+X)*4;r+=im.data[j];g+=im.data[j+1];b+=im.data[j+2];k++;}const i=(y+oy)*w+x+ox;d[i]=(r/k/255-MEAN[0])/STD[0];d[w*h+i]=(g/k/255-MEAN[1])/STD[1];d[2*w*h+i]=(b/k/255-MEAN[2])/STD[2];}}
 const o=runNetwork(d,w,h),n=o.w*o.h,sig=v=>1/(1+Math.exp(-v));
 return {at(c,u,v){const x=Math.min(o.w-1,Math.max(0,(ox+u*nw)*o.w/w-.5)),y=Math.min(o.h-1,Math.max(0,(oy+v*nh)*o.h/h-.5)),a=x|0,b=y|0,a1=Math.min(o.w-1,a+1),b1=Math.min(o.h-1,b+1),fx=x-a,fy=y-b,D=o.d,q=c*n;return sig((D[q+b*o.w+a]*(1-fx)+D[q+b*o.w+a1]*fx)*(1-fy)+(D[q+b1*o.w+a]*(1-fx)+D[q+b1*o.w+a1]*fx)*fy);}};
}
