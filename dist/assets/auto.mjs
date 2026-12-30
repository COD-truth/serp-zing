// Draws one treatment on the photo from the scan: old teeth out, real gum back, new teeth exactly in the places found.
import {restoreTooth,fittedOutline,photoColours,blur,clamp,smooth,toOutline,vary,naturalOutline} from './treatment.mjs?v=0.33';
import {fillHole} from './fill.mjs?v=0.33';
import {flipRows} from './photo-scan.mjs?v=0.33';
import {AUTO_ORDER} from './photo-core.mjs?v=0.33';
const ZENITH={1:0,2:.05,3:-.01,4:.04,5:.05,6:.07},SHORT={1:0,2:.035,3:0,4:.03,5:.05,6:.07},TURN=[1,1,1,.985,.95,.9,.82];
const lum=(r,g,b)=>.299*r+.587*g+.114*b;

// Where every drawn tooth goes, in grid units of the scan
export function placeTeeth(scan,numbers,status,kind='bridge',twins=[]){
 const {upper,unit,neckLine,edgeLine,tall,widths:WIDTH}=scan,here=new Map(upper.map(t=>[t.n,t])),stays=n=>here.has(n)&&!status[n],O=AUTO_ORDER,box={};
 for(const n of O)if(stays(n)){const t=here.get(n);box[n]=[t.left,t.right];}
 // runs without a standing tooth share the space between their neighbours in natural proportions
 for(let i=0;i<O.length;i++){if(box[O[i]])continue;let j=i;while(j<O.length&&!box[O[j]])j++;const run=O.slice(i,j),sum=run.reduce((a,n)=>a+WIDTH[n%10],0),L=i?box[O[i-1]][1]:null,R=j<O.length?box[O[j]][0]:null;
  let a=L,s=unit*.95;if(L!==null&&R!==null)s=(R-L)/sum;else if(L===null&&R!==null)a=R-s*sum;else if(L===null)a=scan.middle-s*sum/2;for(const n of run){box[n]=[a,a+s*WIDTH[n%10]];a+=s*WIDTH[n%10];}i=j-1;}
 // a bridge or a full denture is made as one piece: sizes follow natural proportions, old positions only guide them
 const even=kind==='total'?1:kind==='bridge'?.65:0;if(even&&numbers.length>2){const A=box[numbers[0]][0],Z=box[numbers.at(-1)][1],sum=numbers.reduce((a,n)=>a+WIDTH[n%10],0);let x=A;for(const n of numbers){const w=(Z-A)*WIDTH[n%10]/sum;box[n]=[box[n][0]*(1-even)+x*even,box[n][1]*(1-even)+(x+w)*even];x+=w;}}
 // front teeth of a new bridge or denture are higher than wide; the biting line comes down a little when the old one was worn
 let drop=0;if(even&&numbers.length>3){const c=numbers.filter(n=>n%10===1);for(const n of c){const [a,b]=box[n],x=(a+b)/2;drop=Math.max(drop,Math.min((b-a)*1.2-(edgeLine(x)-neckLine(x)),.3*(edgeLine(x)-neckLine(x))));}}
 return numbers.map(n=>{let [a,b]=box[n];const c=(a+b)/2,k=n%10,own=stays(n)?here.get(n):null,w=Math.max(b-a,unit*.3),line=neckLine(c),low=edgeLine(c)+drop*[1,1,1,.95,.8,.6,.4,.3][k],h0=low-line;let top=line+h0*ZENITH[k],end=low-h0*SHORT[k];if(own){const z=kind==='total'?.15:kind==='bridge'?.5:.65,q=drop?.1:kind==='total'?.1:kind==='bridge'?.45:.85;top=top*(1-z)+own.neck[1]*z;end=end*(1-q)+own.edge[1]*q;}
 // the same tooth of the other side, when it is healthy, gives height, gum level and outline: its mirror image
  const other=n>20?n-10:n+10,pair=kind==='bridge'||kind==='total'?null:twins.find(o=>o.n===other),t2=pair&&here.get(other);let outline=null;
  if(t2){top=line+(t2.neck[1]-neckLine(t2.cx));end=edgeLine(c)+(t2.edge[1]-edgeLine(t2.cx));outline=mirrorOutline(pair,n);if(!toothlike(outline,n))outline=null;}else end+=.02*h0;
  // between two standing teeth the new one cannot sit far above or below them
  if(!own&&!drop){const i=O.indexOf(n),a=here.get(O[i-1]),b=here.get(O[i+1]);if(a&&b&&stays(a.n)&&stays(b.n)){const m=(t2?.24:.14)*Math.min(a.h,b.h);top=clamp(top,Math.min(a.neck[1],b.neck[1])-m,Math.max(a.neck[1],b.neck[1])+m);end=clamp(end,Math.min(a.edge[1],b.edge[1])-m,Math.max(a.edge[1],b.edge[1])+m);}}
  if(!t2)end+=.012*vary(n,5)*h0;const h=Math.max(end-top,w*(t2?.6:.8)),tilt=.014*vary(n,3)*h+(own?clamp(own.e[0],-.12,.12)*h*.3:0);
  return {n,kind:'crown',neck:[(c-tilt)/scan.gw,top/scan.gh],edge:[(c+tilt)/scan.gw,(top+h)/scan.gh],left:w/2/h*1.05,right:w/2/h*1.05,...(outline?{outline}:{}),tone:1,shade:TURN[k],light:.05*vary(n,6),full:.2,clean:true,match:true,x:c,w,h,top,end:top+h};});
}
// Lighter enamel: brighter and less yellow, with less effect where it is already bright
export function lighter([r,g,b],s,fade=.40){const l=lum(r,g,b),n=Math.min(252,l+s*21*Math.pow(Math.max(0,1-l/256),.6)*smooth(40,130,l)),q=1-fade*s;return [n+(r-l)*q,n+(g-l)*q,n+(b-l)*q].map(v=>clamp(v,0,255));}
// Whitening: only natural enamel changes; shape, surface, gum and cavities stay as photographed
function whiten(im,scan,s){
 const W=im.width,H=im.height,out=new Uint8ClampedArray(im.data),sure=enamelMask(im,scan);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const m=sure(x,y);if(m<=0)continue;const j=(y*W+x)*4,q=lighter([im.data[j],im.data[j+1],im.data[j+2]],s);for(let c=0;c<3;c++)out[j+c]=im.data[j+c]*(1-m)+q[c]*m;}
 return {data:out,width:W,height:H};
}
// how surely a pixel is healthy enamel, from the finder and from the colour between gum and enamel on this photo
function enamelMask(im,{gw,gh,T,D}){
 const W=im.width,H=im.height,at=(M,u,v)=>{const x=clamp(u*gw-.5,0,gw-1.001),y=clamp(v*gh-.5,0,gh-1.001),a=x|0,b=y|0,p=x-a,q=y-b,i=b*gw+a;return (M[i]*(1-p)+M[i+1]*p)*(1-q)+(M[i+gw]*(1-p)+M[i+gw+1]*p)*q;},G=[],E=[];
 for(let i=0;i<gw*gh;i+=5){const X=Math.min(W-1,((i%gw)+.5)/gw*W|0),Y=Math.min(H-1,(((i/gw)|0)+.5)/gh*H|0),j=(Y*W+X)*4,r=im.data[j];if(r<70)continue;const q=im.data[j+1]/r;if(T[i]>.85&&D[i]<.2)E.push(q);else if(T[i]<.05&&q<.8)G.push(q);}
 const e=E.length?median(E):.88,g=Math.min(e-.12,G.length?median(G):.62),lo=g+(e-g)*.35,hi=g+(e-g)*.7;
 return (x,y)=>{const u=(x+.5)/W,v=(y+.5)/H,t=at(T,u,v);if(t<.25)return 0;const j=(y*W+x)*4;return smooth(.25,.6,t)*smooth(lo,hi,im.data[j+1]/Math.max(1,im.data[j]))*(1-smooth(.25,.6,at(D,u,v)));};
}
// A makeover is only drawn on front teeth that already stand in one row: crowding or high canines need other treatment first.
export function straightEnough(scan,numbers){
 const L=numbers.map(n=>scan.upper.find(t=>t.n===n)).filter(Boolean),h=median(L.map(t=>t.h));
 return L.length>=4&&L.every(t=>{const c=t.n%10;if(t.left<2||t.right>scan.gw-3)return c>1;return Math.abs(t.neck[1]-scan.neckLine(t.cx))<(c===2?.24:.18)*h&&t.edge[1]>scan.edgeLine(t.cx)-(c===2?.26:.2)*h&&t.edge[1]<scan.edgeLine(t.cx)+(c===1?.5:.24)*h&&t.h>(c===1?.7:.6)*h;})&&L.every((t,i)=>{const q=L[i+1];return !q||Math.min(t.right,q.right)-Math.max(t.left,q.left)<.3*Math.min(t.right-t.left,q.right-q.left);});
}
// Smile makeover (veneers): the patient's own front teeth are reshaped, never redrawn. The gum line stays; the biting edges come
// onto one curve, small gaps close, chips fill up, and the shade becomes even. Turned or crowded teeth are not straightened.
function makeover(im,full,numbers,s){
 const {gw,gh,label,upper,edgeLine,unit}=full,W=im.width,H=im.height,k=W/gw,out=new Uint8ClampedArray(im.data),sure=enamelMask(im,full),row=upper.map(t=>({...t,edge:[t.edge[0],Math.min(t.edge[1],Math.max(edgeLine(t.cx)+.07*t.h,t.neck[1]+.6*t.h))]})).map(t=>({...t,h:t.edge[1]-t.neck[1]})).sort((a,b)=>a.cx-b.cx),here=new Map(row.map(t=>[t.n,t])),L=numbers.filter(n=>here.has(n)&&here.get(n).left>1&&here.get(n).right<gw-2),low={}; // a piece of a lower tooth taken for this one is cut off at the biting line
 // new biting level of each tooth: never shorter, at most a fifth longer, the same on both sides
 const cut={1:0,2:.055,3:.0};for(const n of L){const t=here.get(n);low[n]=clamp(edgeLine(t.cx)-cut[n%10]*t.h,t.edge[1]+.01*t.h,t.edge[1]+(n%10===3?.03:.16)*t.h);}
 for(const n of L)if(n<20&&L.includes(n+10)){const a=here.get(n),b=here.get(n+10),d=Math.max(low[n]-edgeLine(a.cx),low[n+10]-edgeLine(b.cx));low[n]=clamp(edgeLine(a.cx)+d,low[n],a.edge[1]+.2*a.h);low[n+10]=clamp(edgeLine(b.cx)+d,low[n+10],b.edge[1]+.2*b.h);}
 const jobs=L.map(n=>{const t=here.get(n),i=row.indexOf(t),p=row[i-1],q=row[i+1],y0=Math.floor(t.neck[1]-1),y1=Math.ceil(t.edge[1]+1),N=y1-y0+1,x0=t.left,M=t.right-t.left+1,l=new Float32Array(N).fill(1e9),r=new Float32Array(N).fill(-1),top=new Float32Array(M).fill(1e9),end=new Float32Array(M).fill(-1);
  for(let y=Math.max(0,y0-6);y<Math.min(gh,y1+6);y++)for(let x=t.left;x<=t.right;x++)if(label[y*gw+x]===t.id){const a=clamp(y-y0,0,N-1);l[a]=Math.min(l[a],x);r[a]=Math.max(r[a],x+1);end[x-x0]=Math.max(end[x-x0],y+1);top[x-x0]=Math.min(top[x-x0],y);}
  for(let a=1;a<N;a++){if(r[a]<0){l[a]=l[a-1];r[a]=r[a-1];}}for(let a=N-2;a>=0;a--)if(r[a]<0){l[a]=l[a+1];r[a]=r[a+1];}for(let a=1;a<M;a++)if(end[a]<0)end[a]=end[a-1];
  const even=(A,z)=>{const B=A.slice();for(let round=0;round<3;round++){const C=B.slice();for(let a=0;a<A.length;a++){let c=0,m=0;for(let q=-z;q<=z;q++){const e=clamp(a+q,0,A.length-1);c+=C[e];m++;}B[a]=c/m;}}return B;};
  // towards the edge the sides stay as wide as the widest part: the new corners are cut from there
  const cutAt=Math.round(.62*N);const mainL=[...l.slice(Math.round(.2*N),Math.round(.95*N))].sort((a,b)=>a-b),mainR=[...r.slice(Math.round(.2*N),Math.round(.95*N))].sort((a,b)=>b-a),wl=mainL[Math.round(.15*mainL.length)],wr=mainR[Math.round(.15*mainR.length)];const l2=l.slice(),r2=r.slice();for(let a=0;a<N;a++){const z=smooth(.35*N,cutAt,a);l2[a]=l[a]*(1-z)+wl*z;r2[a]=r[a]*(1-z)+wr*z;}
  const gapL=p?t.left-p.right:1e9,gapR=q?q.left-t.right:1e9;return {n,t,y0,N,x0,M,l:even(l2,2),r:even(r2,2),end:even(end,2),addL:gapL>0&&gapL<.28*unit&&L.includes(p.n)&&n%10<3&&p.n%10<3?gapL/2:0,addR:gapR>0&&gapR<.28*unit&&L.includes(q.n)&&n%10<3&&q.n%10<3?gapR/2:0,low:low[n]};});
 // one shade for all: the usual colour of these teeth, lighter by the chosen step
 const R=[],G=[],B=[];for(const o of jobs)for(let y=o.t.neck[1]+.3*o.t.h;y<o.t.edge[1]-.15*o.t.h;y+=2)for(let x=o.t.cx-.25*o.t.w;x<o.t.cx+.25*o.t.w;x+=2){const j=(Math.min(H-1,y*k|0)*W+Math.min(W-1,x*k|0))*4;R.push(im.data[j]);G.push(im.data[j+1]);B.push(im.data[j+2]);}if(!R.length)return {data:out,width:W,height:H};
 const usual=[median(R),median(G),median(B)],goal=lighter(usual,s*2,.13),lg=lum(...goal),tone=goal.map(v=>v-lg),lu=lum(...usual),px=[0,0,0];
 // where no enamel is seen (gaps, stains, dark borders) the surface is continued from the enamel around it
 const bx=Math.max(0,Math.floor((Math.min(...jobs.map(o=>o.t.left))-2)*k)),by=Math.max(0,Math.floor((Math.min(...jobs.map(o=>o.y0))-2)*k)),bw=Math.min(W,Math.ceil((Math.max(...jobs.map(o=>o.t.right))+3)*k))-bx,bh=Math.min(H,Math.ceil((Math.max(...jobs.map(o=>o.t.edge[1]))+3)*k))-by,bn=bw*bh,usable=new Float32Array(bn),clean=[0,1,2].map(()=>new Float32Array(bn));
 for(let i=0;i<bn;i++){const x=i%bw+bx,y=((i/bw)|0)+by,j=(y*W+x)*4,l=lum(im.data[j],im.data[j+1],im.data[j+2]);usable[i]=sure(x,y)*smooth(.36,.52,l/lu);for(let c=0;c<3;c++)clean[c][i]=im.data[j+c];}
 {const thin=blur(usable,bw,bh,Math.max(1,.012*unit*k));for(let i=0;i<bn;i++)usable[i]*=smooth(.6,.95,thin[i]);const steps=[.03,.08,.2,.5].map(z=>Math.max(1.5,z*unit*k)),ws=steps.map(z=>blur(usable,bw,bh,z));for(let c=0;c<3;c++){const src=new Float32Array(bn);for(let i=0;i<bn;i++)src[i]=clean[c][i]*usable[i];const bs=steps.map(z=>blur(src,bw,bh,z));for(let i=0;i<bn;i++){let left=1-usable[i],v=clean[c][i]*usable[i];if(left<=0)continue;for(let z=0;z<4&&left>.001;z++){const w=ws[z][i],a=left*(z===3?1:smooth(.05,.4,w));if(w>1e-4){v+=a*bs[z][i]/w;left-=a;}}clean[c][i]=v+left*usual[c];}}}
 const take=(x,y)=>{x=clamp(x-bx,0,bw-1.001);y=clamp(y-by,0,bh-1.001);const a=x|0,b=y|0,p=x-a,q=y-b,j=b*bw+a;for(let c=0;c<3;c++){const M=clean[c];px[c]=(M[j]*(1-p)+M[j+1]*p)*(1-q)+(M[j+bw]*(1-p)+M[j+bw+1]*p)*q;}};
 const lin=(A,z)=>{z=clamp(z,0,A.length-1.001);const a=z|0;return A[a]*(1-z+a)+A[a+1]*(z-a);};
 for(const o of jobs){const {t}=o,h0=t.edge[1]-t.neck[1],left=o.n<20,type=o.n%10;
  // brightness of this tooth against the others, evened out by two thirds
  const own=[];for(let y=t.neck[1]+.3*t.h;y<t.edge[1]-.15*t.h;y+=2)for(let x=t.cx-.25*t.w;x<t.cx+.25*t.w;x+=2){const j=(Math.min(H-1,y*k|0)*W+Math.min(W-1,x*k|0))*4;own.push(lum(im.data[j],im.data[j+1],im.data[j+2]));}const even=own.length?clamp((lu-median(own))*.6,-16,24):0;
  const paint=(j,m,side,ease)=>{const l=lum(...px),q=lighter(px,s*2,.13),n0=lum(...q),lq=n0+even*ease,shine=1-smooth(232,250,l);for(let e=0;e<3;e++){const hue=(q[e]-n0)*(.25+.75*(1-shine))+tone[e]*.8*shine,n=clamp((lq+hue)*(1-side*[.6,1,1.05][e]),0,255);out[j+e]=out[j+e]*(1-m)+n*m;}};
  if(type===3){ // a canine keeps its own shape: it only takes the new shade
   if(own.length&&Math.abs(lu-median(own))>42)continue; // in deep shade, or a dead tooth: left as it is
   const X0=Math.max(0,Math.floor((t.left-1)*k)),X1=Math.min(W,Math.ceil((t.right+2)*k)),Y0=Math.max(0,Math.floor((t.neck[1]-4)*k)),Y1=Math.min(H,Math.ceil((t.edge[1]+3)*k)),bw2=X1-X0,bh2=Y1-Y0;if(bw2<4||bh2<4)continue;const mine=new Float32Array(bw2*bh2);for(let i=0;i<mine.length;i++){const X=i%bw2+X0,Y=((i/bw2)|0)+Y0;mine[i]=label[Math.min(gh-1,(Y+.5)/k|0)*gw+Math.min(gw-1,(X+.5)/k|0)]===t.id?1:0;}
   const soft=blur(mine,bw2,bh2,Math.max(1,.8*k));for(let i=0;i<mine.length;i++){const X=i%bw2+X0,Y=((i/bw2)|0)+Y0,m=smooth(.3,.7,soft[i])*sure(X,Y);if(m<=0)continue;const j=(Y*W+X)*4;for(let c=0;c<3;c++)px[c]=im.data[j+c];paint(j,m,0,smooth(.02,.2,((Y/k)-t.neck[1])/t.h));}continue;}
  const X0=Math.max(0,Math.floor((t.left-o.addL-1)*k)),X1=Math.min(W,Math.ceil((t.right+o.addR+3)*k)),Y0=Math.max(0,Math.floor((o.y0-6)*k)),Y1=Math.min(H,Math.ceil((o.low+2)*k)),f=Math.max(.7,.006*t.w*k)/k;
  for(let Y=Y0;Y<Y1;Y++)for(let X=X0;X<X1;X++){const x=(X+.5)/k,y=(Y+.5)/k,d=(y-t.neck[1])/(o.low-t.neck[1]),open=smooth(.12,.5,d),a=clamp(y,o.y0,o.y0+o.N-1)-o.y0,dl=lin(o.l,a)-o.addL*open,dr=lin(o.r,a)+o.addR*open,u=(x-dl)/(dr-dl);if(u<-.03||u>1.03)continue;
   const c=clamp(u,0,1),v=(left?1-c:c)*2-1; // v: -1 at the middle of the mouth, 1 at the outer side
   const e0=Math.abs(v),round=type===3?.20*Math.pow(Math.abs(v+.08),1.55)+.05*Math.pow(e0,8):(v<0?.05:type===2?.15:.10)*Math.pow(e0,v<0?4:2.8)+(type===2?.07:.045)*Math.pow(e0,12),bottom=o.low-round*h0;
   const inside=Math.min((x-dl),(dr-x),(bottom-y)),al=smooth(-f,f,inside);if(al<=0)continue;
   // from here on up the tooth is untouched; below, its own surface is stretched to the new edge
   const oldEnd=Math.min(t.edge[1],lin(o.end,c*(o.M-1)))-.035*h0,keep=t.neck[1]+.30*h0,z=clamp((y-keep)/Math.max(1,bottom-keep),0,1),sy=y<=keep?y:keep+(Math.max(keep+1,oldEnd)-keep)*z,b=clamp(sy,o.y0,o.y0+o.N-1)-o.y0,sl=lin(o.l,b),sr=lin(o.r,b),inset=.035*(sr-sl)*open,sx=sl+inset+(sr-sl-2*inset)*c;
   take(sx*k-.5,sy*k-.5);const m=Math.max(sure(clamp(sx*k|0,0,W-1),clamp(sy*k|0,0,H-1)),smooth(.45,.8,d)*.9)*al;if(m<=0)continue;const side=(Math.exp(-(((x-dl)/(.022*t.w))**2))+Math.exp(-(((dr-x)/(.022*t.w))**2)))*open*.18;paint((Y*W+X)*4,m,side,smooth(.02,.2,d));}}
 return {data:out,width:W,height:H};
}
// a worn, chipped or half-hidden tooth is no model for its twin
function toothlike(P,n){
 const ideal=naturalOutline(n),span=(Q,y)=>{const x=[];for(let i=0;i<Q.length;i++){const a=Q[i],b=Q[(i+1)%Q.length];if((a[1]>y)!==(b[1]>y))x.push(a[0]+(y-a[1])/(b[1]-a[1])*(b[0]-a[0]));}return x.length?[Math.min(...x),Math.max(...x)]:[0,0];};
 let off=0;for(let y=.1;y<.95;y+=.1){const a=span(P,y),b=span(ideal,y);off+=Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]);}return off/18<.055;
}
// outline of a real tooth, smoothed and turned round, in the units that restoreTooth draws with
function mirrorOutline(o,n){
 const N=o.R.length,a=[],b=[];for(let k=0;k<=10;k++){let c=0,s=0;for(let i=0;i<N;i++){c+=o.R[i]*Math.cos(k*i/N*2*Math.PI);s+=o.R[i]*Math.sin(k*i/N*2*Math.PI);}a.push(c/N*(k?2:1));b.push(s/N*2);}
 const P=[];for(let i=0;i<72;i++){const t=i/72*2*Math.PI;let r=0;for(let k=0;k<=10;k++)r+=(a[k]*Math.cos(k*t)+(k?b[k]*Math.sin(k*t):0))*(k>7?.5:1);P.push([-r*Math.cos(t),r*Math.sin(t)]);}
 const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),m=n>20?-1:1;return P.map(([x,y])=>[m*((x-x0)/(x1-x0)-.5),(y-y0)/(y1-y0)]);
}
// The patient's enamel, darkest to brightest, from the healthy teeth that stay (or, without any, all healthy ones)
function enamelOf(im,scan,status,drawn,centre=null){
 const {gw,gh,k,label,C,D,upper,lower}=scan,low=new Set(lower.map(t=>t.id)),far=new Set(centre===null?[]:[...upper,...lower].filter(t=>Math.abs(t.cx-centre)>1.7*scan.unit).map(t=>t.id)),ok=t=>t.decay<.12&&!status[t.n],stay=upper.filter(t=>ok(t)&&t.n%10<=5);
 for(const set of [[...stay,...lower.filter(t=>t.decay<.05&&Math.abs(t.cx-scan.middle)<2.2*scan.unit)],lower.filter(t=>t.decay<.12),[...upper,...lower]]){const ids=new Set(set.map(t=>t.id)),bins=Array.from({length:256},()=>[0,0,0,0]);let n=0;
  for(let i=0;i<gw*gh;i++){if(!ids.has(label[i])||C[i]<.75||D[i]>.25||(low.has(label[i])&&i%3)||(far.has(label[i])&&i%5))continue; // the nearest teeth count most: light falls off to the sides
   const x=Math.min(im.width-1,Math.round((i%gw+.5)*k)),y=Math.min(im.height-1,Math.round((((i/gw)|0)+.5)*k)),j=(y*im.width+x)*4,r=im.data[j],g=im.data[j+1],b=im.data[j+2];if(g/Math.max(1,r)<.78||r<90)continue;const q=bins[Math.round(lum(r,g,b))];q[0]+=r;q[1]+=g;q[2]+=b;q[3]++;n++;}
  if(n<120)continue;const out=[];let seen=0,b=0;for(let a=0;a<16;a++){const want=n*(.04+.94*(a+1)/16),c=[0,0,0,0];while(b<256&&seen<want){for(let z=0;z<4;z++)c[z]+=bins[b][z];seen+=bins[b][3];b++;}out.push(c[3]?c.slice(0,3).map(z=>z/c[3]):out.at(-1)??[200,185,160]);}return out;}
 return null;
}
// Outlines of the patient's own healthy upper teeth, which lend their real surface
function lenders(im,scan,status){
 const {gw,gh,k,label,upper,D}=scan,out=[];
 for(const t of upper){if(status[t.n]||t.decay>.04||t.n%10>4)continue;const R=[];let cut=false;for(let a=0;a<96;a++){const c=Math.cos(a/96*2*Math.PI),z=Math.sin(a/96*2*Math.PI);let r=1;while(r<gw){const x=Math.round(t.cx+c*r),y=Math.round(t.cy+z*r);if(x<0||y<0||x>=gw||y>=gh){cut=true;break;}if(label[y*gw+x]!==t.id)break;r+=.5;}R.push(r);}
  if(cut)continue;const S=R.map((_,a)=>(R[(a+95)%96]+2*R[a]+R[(a+1)%96])/4);let area=0,rough=0;for(let a=0;a<96;a++){area+=.5*R[a]*R[(a+1)%96]*Math.sin(2*Math.PI/96);rough+=Math.abs(S[(a+3)%96]-S[a])/S[a]/96;}
  const ratio=(R[24]+R[72])/(R[0]+R[48]);if(ratio<.85||ratio>2.3||area/t.area<.88||rough>.13)continue;
  let l=0,q=0,bad=0,warm=0,warm2=0;for(let a=0;a<96;a+=2)for(const f of [.2,.4,.6,.85]){const x=Math.round((t.cx+Math.cos(a/96*2*Math.PI)*S[a]*f)*k),y=Math.round((t.cy+Math.sin(a/96*2*Math.PI)*S[a]*f)*k),j=(Math.min(im.height-1,y)*im.width+Math.min(im.width-1,x))*4;l+=lum(im.data[j],im.data[j+1],im.data[j+2]);q++;{const z=im.data[j]-im.data[j+2];warm+=z;warm2+=z*z;}if(im.data[j+2]/Math.max(1,im.data[j])<.6||im.data[j]<120||im.data[j+1]/Math.max(1,im.data[j])<.8)bad++;}
  if(bad/q>.06)continue;out.push({n:t.n,cx:t.cx*k,cy:t.cy*k,R:S.map(r=>r*k*.90),L:l/q,warm:warm/q,spread:Math.sqrt(Math.max(0,warm2/q-(warm/q)**2))});}
 return out;
}
export function drawTreatment(im,library,full,option,status,look={}){
 if(!full.flip)return drawUpright(im,library,full,option,status,look);
 const r=drawUpright(flipRows(im),library,full,option,status,look);return r.ok?{...r,image:flipRows(r.image)}:r;
}
function drawUpright(im,library,full,option,status,{tone=1,light:level=1}={}){
 if(option.kind==='white')return {ok:true,image:whiten(im,{...full},[.55,1.05,1.7][level]),items:[]};
 if(option.kind==='veneer')return {ok:true,image:makeover(im,full,option.teeth,[.15,.8,1.5][level]),items:[]};
 const scan={...full,k:im.width/full.gw}; // the picture may be smaller than the scanned one
 const W=im.width,H=im.height,{gw,gh,k,label,T,D,upper,neckLine,edgeLine}=scan,colours=photoColours(im),gum=colours.gum??[190,115,112],drawn=new Set(option.teeth),own=lenders(im,scan,status),items=placeTeeth(scan,option.teeth,status,option.kind,own.map(o=>({...o,R:o.R.map(r=>r/scan.k/.9)}))).map(t=>({...t,tone}));if(!items.length)return {ok:false};
 const tall=median(items.map(t=>t.h))*k,u=median(items.map(t=>t.w))*k,out={data:new Uint8ClampedArray(im.data),width:W,height:H},all=enamelOf(im,scan,status,drawn);
 // ---- region
 const gone=new Set(upper.filter(t=>drawn.has(t.n)).map(t=>t.id)),weak=new Set(upper.filter(t=>status[t.n]&&gone.has(t.id)).map(t=>t.id)),xs=items.flatMap(t=>[t.x-t.w/2,t.x+t.w/2]);for(const t of upper)if(gone.has(t.id))xs.push(t.left,t.right);
 const x0=Math.max(0,Math.floor(Math.min(...xs)*k-.7*u)),x1=Math.min(W,Math.ceil(Math.max(...xs)*k+.7*u)),mids=[x0,(x0+x1)/2,x1].map(x=>x/k),y0=Math.max(0,Math.floor(Math.min(...mids.map(neckLine),...items.map(t=>t.top))*k-.55*tall)),y1=Math.min(H,Math.ceil(Math.max(...mids.map(edgeLine),...items.map(t=>t.end))*k+.25*tall)),w=x1-x0,h=y1-y0,n=w*h;
 const P=new Float32Array(n*3),hole=new Uint8Array(n),src=new Uint8Array(n),zone=new Uint8Array(n),old=new Float32Array(n),rough=new Float32Array(n),tooth=new Float32Array(n),hue=Math.min(1,gum[2]/Math.max(1,gum[1])),isGum=new Uint8Array(n),safe=new Uint8Array(n);
 const outlines=items.map(t=>fittedOutline(t,W,H).map(([x,y])=>[x*W,y*H]));
 // height of the gum edge over the span: at the neck of each new tooth, lower between two of them (papilla)
 const order=[...items].sort((a,b)=>a.x-b.x),joins=[];for(let a=1;a<order.length;a++)if(Math.abs((order[a].x-order[a].w/2)-(order[a-1].x+order[a-1].w/2))<.35*scan.unit)joins.push((order[a].x-order[a].w/2+order[a-1].x+order[a-1].w/2)/2);
 for(const t of upper)if(!gone.has(t.id))for(const [q,z] of [[t.right,order[0].x-order[0].w/2],[t.left,order.at(-1).x+order.at(-1).w/2]])if(Math.abs(q-z)<.3*scan.unit)joins.push((q+z)/2);
 const spanned=x=>order.some(t=>x>t.x-t.w/2-.02*t.w&&x<t.x+t.w/2+.02*t.w),B=new Float32Array(w),inside=new Uint8Array(w);
 for(let x=0;x<w;x++){const X=(x+x0)/k;let t=order[0];for(const o of order)if(Math.abs(o.x-X)<Math.abs(t.x-X))t=o;let base=neckLine(X)*k*.4+t.top*k*.6+.05*tall,j=1e9;for(const q of joins)j=Math.min(j,Math.abs(q-X)*k);B[x]=base+.33*tall*Math.pow(Math.max(0,1-j/(.46*u)),1.3);inside[x]=spanned(X)?1:0;}
 for(let i=0;i<n;i++){const x=i%w,y=(i/w)|0,X=x+x0,Y=y+y0,j=(Y*W+X)*4,g=Math.min(gh-1,(Y/k)|0)*gw+Math.min(gw-1,(X/k)|0),r=im.data[j],gg=im.data[j+1],b=im.data[j+2];P[i*3]=r;P[i*3+1]=gg;P[i*3+2]=b;zone[i]=Y<B[x]?1:2;tooth[i]=T[g];
  if(label[g]&&!gone.has(label[g]))safe[i]=1;if(gone.has(label[g]))old[i]=1;if(weak.has(label[g])||(D[g]>.4&&inside[x]&&Y<edgeLine(X/k)*k+.06*tall))rough[i]=1;
  for(const t of upper)if(status[t.n]&&gone.has(t.id)&&X/k>t.left-.12*t.w&&X/k<t.right+.12*t.w&&Y/k>neckLine(X/k)-.3*t.h&&Y/k<t.edge[1]&&(b/Math.max(1,gg)<.93*hue||gg/Math.max(1,r)>.82))rough[i]=1; // rest of a root above the outline
  isGum[i]=r>gum[0]*.55&&gg/r<.80&&b/Math.max(1,gg)>.86*hue&&T[g]<.3?1:0;}
 const near1=blur(old,w,h,Math.max(2,.055*u)),near2=blur(rough,w,h,Math.max(2,.09*u)),teethIn=new Float32Array(n).fill(9);
 // distance to the new teeth: their inside needs no gum
 const pt=[0,0];for(const o of outlines){const q=o.filter((_,a)=>a%2===0),bx=[Math.min(...q.map(p=>p[0])),Math.max(...q.map(p=>p[0])),Math.min(...q.map(p=>p[1])),Math.max(...q.map(p=>p[1]))];for(let Y=Math.max(y0,Math.floor(bx[2]));Y<Math.min(y1,bx[3]);Y++)for(let X=Math.max(x0,Math.floor(bx[0]));X<Math.min(x1,bx[1]);X++){const i=(Y-y0)*w+X-x0,d=toOutline(q,X,Y,pt);if(d<teethIn[i])teethIn[i]=d;}}
 // the ridge is only brought down where there is gum above it, not in the dark beside the last tooth
 const ridge=new Uint8Array(w);for(let x=0;x<w;x++){const line=neckLine((x+x0)/k)*k-y0;let c=0,m=0;for(let y=Math.max(0,Math.round(line-.34*tall));y<line-.12*tall&&y<h;y++){m++;if(isGum[y*w+x])c++;}ridge[x]=m&&c/m>.6?1:0;}
 const deep=-Math.max(3,.05*u);let any=0;
 for(let i=0;i<n;i++){const x=i%w,Y=((i/w)|0)+y0,line=neckLine((x+x0)/k)*k;
  if(near1[i]>.03||(near2[i]>.05&&!isGum[i])||near2[i]>.3)hole[i]=1;
  if(inside[x]&&ridge[x]&&Y>line-.1*tall&&Y<B[x]&&!isGum[i]&&tooth[i]<.5)hole[i]=1;if(safe[i])hole[i]=0; // teeth that stay are never touched; the ridge has shrunk: gum down to the new necks
  if(hole[i]){any++;continue;}
  if(near1[i]>.02||near2[i]>.02)continue;
  if(isGum[i]&&Y>line-.42*tall&&Y<line+.30*tall)src[i]=1;else if(tooth[i]<.2&&P[i*3+1]/Math.max(1,P[i*3])<.76&&Y>B[x]+.05*tall&&Y<line+1.15*tall)src[i]=2;}
 {const m=blur(Float32Array.from(src,z=>z===1?1:0),w,h,2),wide=blur(Float32Array.from(src,z=>z===1?1:0),w,h,Math.max(2,.08*u));
  for(let i=0;i<n;i++){if(src[i]===1&&m[i]<.5&&wide[i]<.5)src[i]=0;else if(!src[i]&&!hole[i]&&!safe[i]&&wide[i]>.55&&tooth[i]<.3&&near1[i]<=.02&&near2[i]<=.02&&P[i*3]>gum[0]*.55)src[i]=1;} // wet shine is part of the gum
  // too little gum left to copy between the necks: take more of it, further from the teeth
  const enough=()=>{let c=0;for(let y=3;y<h-3;y+=2)for(let x=3;x<w-3;x+=2){const i=y*w+x;if(src[i]===1&&src[i-3*w-3]===1&&src[i-3*w+3]===1&&src[i+3*w-3]===1&&src[i+3*w+3]===1&&src[i-3]===1&&src[i+3]===1&&src[i-3*w]===1&&src[i+3*w]===1)c++;}return c>150;};
  if(!enough())for(let i=0;i<n;i++){const Y=((i/w)|0)+y0,line=neckLine((i%w+x0)/k)*k;if(!src[i]&&!hole[i]&&isGum[i]&&Y<Math.max(line,B[i%w]-.1*tall)&&near1[i]<=.02&&near2[i]<=.02)src[i]=1;}}
 if(any){ // the part hidden behind the new teeth only gets a calm colour
  const mute=new Uint8Array(n),known=Float32Array.from(src,z=>z===1?1:0),a=blur(known,w,h,Math.max(3,.5*u)),col=[0,1,2].map(c=>{const q=new Float32Array(n);for(let i=0;i<n;i++)q[i]=known[i]*P[i*3+c];return blur(q,w,h,Math.max(3,.5*u));});
  for(let i=0;i<n;i++)if(hole[i]&&teethIn[i]<deep){hole[i]=0;mute[i]=1;src[i]=0;for(let c=0;c<3;c++)P[i*3+c]=a[i]>.004?col[c][i]/a[i]:gum[c];}
  const trust=new Uint8Array(n);for(let i=0;i<n;i++)trust[i]=isGum[i]?1:tooth[i]<.2?2:0;
  fillHole(P,w,h,hole,src,zone,{trust,mute});
  // soft shade under the gum edge, so the mouth behind lies deeper
  for(let i=0;i<n;i++){if(!hole[i]||zone[i]!==2)continue;const x=i%w,d=((i/w)|0)+y0-B[x],s=.72+.28*smooth(0,.3*tall,d);for(let c=0;c<3;c++)P[i*3+c]*=s;}
  const soft=blur(Float32Array.from(hole),w,h,Math.max(1,.02*u));for(let i=0;i<n;i++){const j=(((i/w)|0)+y0)*W*4+(i%w+x0)*4,s=hole[i]?smooth(.45,.85,soft[i]):teethIn[i]<deep&&near1[i]>.1?1:0;if(s>0)for(let c=0;c<3;c++)out.data[j+c]=im.data[j+c]*(1-s)+P[i*3+c]*s;}
 }
 // ---- new teeth
 const alone=option.kind==='implant'||option.kind==='partial';
 for(const t of order){const ramp=(alone&&enamelOf(im,scan,status,drawn,t.x))||all,target=ramp?ramp[10]:colours.enamel,type=t.n%10,lender=own.map(o=>({o,c:Math.abs(o.n%10-type)*5-o.L*.15+((o.n>20)===(t.n>20)?0:1)+(ramp?Math.abs(o.warm-(ramp[9][0]-ramp[9][2]))*.5:0)+o.spread*.9})).sort((a,b)=>a.c-b.c)[0]?.o??null;
  const r=restoreTooth(out,library,ramp?{...t,ramp,lender,photo:im}:t,{enamel:target,gum:null});if(!r.ok)continue;const q=r.patch;for(let y=0;y<q.height;y++)out.data.set(q.data.subarray(y*q.width*4,(y+1)*q.width*4),((q.y+y)*W+q.x)*4);}
 // where two neighbours meet: a short warm shade
 const light=outlines.map(o=>{const q=o.filter((_,a)=>a%2===0),x=q.map(p=>p[0]),y=q.map(p=>p[1]),m=.06*u;return {q,x0:Math.min(...x)-m,x1:Math.max(...x)+m,y0:Math.min(...y)-m,y1:Math.max(...y)+m};});
 for(let i=0;i<n;i++){const X=i%w+x0,Y=((i/w)|0)+y0,hit=light.filter(o=>X>o.x0&&X<o.x1&&Y>o.y0&&Y<o.y1);if(hit.length<2)continue;let a=1e9,b=1e9;for(const o of hit){const d=toOutline(o.q,X,Y,pt);if(d<a){b=a;a=d;}else if(d<b)b=d;}if(b>.05*u)continue;const s=(1-smooth(0,.03*u,Math.max(0,b)+Math.max(0,-a)*.9))*.3,j=(Y*W+X)*4;out.data[j]*=1-s*.55;out.data[j+1]*=1-s;out.data[j+2]*=1-s*.95;}
 if(option.kind==='partial')clasps(out,scan,order,status,drawn,tall);
 return {ok:true,image:out,items};
}
// wire clasps, only on standing teeth beside the denture, following their real outline
function clasps(out,scan,order,status,drawn,tall){
 const {gw,gh,k,label,upper}=scan,W=out.width,H=out.height,O=AUTO_ORDER,wire=Math.max(1.5,.017*tall);
 for(const [first,side] of [[order[0],-1],[order.at(-1),1]]){const t=upper.find(t=>t.n===O[O.indexOf(first.n)+side]);if(!t||status[t.n]||drawn.has(t.n)||t.decay>.3)continue;
  const start=(side<0?t.right:t.left)*k,wide=(t.right-t.left)*k,h=t.h*k,y=t.neck[1]*k,L=[];for(let a=0;a<=16;a++){const z=a/16;L.push([start+side*wide*(-.12+.86*z),y+h*(.50+.10*Math.sin(z*Math.PI)-.10*z)]);}
  const bx=[Math.min(L[0][0],L[16][0])-6*wire,Math.max(L[0][0],L[16][0])+6*wire];
  for(let Y=Math.max(0,Math.floor(y+.3*h));Y<Math.min(H,y+.8*h);Y++)for(let X=Math.max(0,Math.floor(bx[0]));X<Math.min(W,bx[1]);X++){let best=1e9,sg=0;for(let a=1;a<L.length;a++){const A=L[a-1],B=L[a],ex=B[0]-A[0],ey=B[1]-A[1],z=clamp(((X-A[0])*ex+(Y-A[1])*ey)/(ex*ex+ey*ey),0,1),q=Math.hypot(X-A[0]-z*ex,Y-A[1]-z*ey);if(q<best){best=q;sg=Y-A[1]-z*ey;}}
   if(best>wire*3)continue;const g=Math.min(gh-1,(Y/k)|0)*gw+Math.min(gw-1,(X/k)|0),on=label[g]===t.id||side*(X-start)<0,sh=on?(1-smooth(wire,wire*2.6,best))*(sg>0?.30:.08):0,al=on?1-smooth(wire-.7,wire+.7,best):0;if(sh<=0&&al<=0)continue;const z=sg/wire,v=clamp(150+95*Math.exp(-(((z+.35)/.35)**2))-55*Math.max(0,z),50,250),j=(Y*W+X)*4;for(let c=0;c<3;c++)out.data[j+c]=out.data[j+c]*(1-sh)*(1-al)+(v+[-2,0,5][c])*al;}}
}
function median(a){const s=[...a].sort((x,y)=>x-y);return s[s.length>>1];}
