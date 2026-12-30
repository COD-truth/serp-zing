// Draws one treatment on the photo from the scan: old teeth out, real gum back, new teeth exactly in the places found.
import {restoreTooth,fittedOutline,photoColours,blur,clamp,smooth,toOutline,vary} from './treatment.mjs?v=0.32';
import {fillHole} from './fill.mjs?v=0.32';
import {WIDTH} from './photo-scan.mjs?v=0.32';
import {AUTO_ORDER} from './photo-core.mjs?v=0.32';
const ZENITH={1:0,2:.05,3:-.01,4:.04,5:.05,6:.07},SHORT={1:0,2:.035,3:0,4:.03,5:.05,6:.07},TURN=[1,1,1,.985,.95,.9,.82];
const lum=(r,g,b)=>.299*r+.587*g+.114*b;

// Where every drawn tooth goes, in grid units of the scan
export function placeTeeth(scan,numbers,status,kind='bridge'){
 const {upper,unit,neckLine,edgeLine,tall}=scan,here=new Map(upper.map(t=>[t.n,t])),stays=n=>here.has(n)&&!status[n],O=AUTO_ORDER,box={};
 for(const n of O)if(stays(n)){const t=here.get(n);box[n]=[t.left,t.right];}
 // runs without a standing tooth share the space between their neighbours in natural proportions
 for(let i=0;i<O.length;i++){if(box[O[i]])continue;let j=i;while(j<O.length&&!box[O[j]])j++;const run=O.slice(i,j),sum=run.reduce((a,n)=>a+WIDTH[n%10],0),L=i?box[O[i-1]][1]:null,R=j<O.length?box[O[j]][0]:null;
  let a=L,s=unit*.95;if(L!==null&&R!==null)s=(R-L)/sum;else if(L===null&&R!==null)a=R-s*sum;else if(L===null)a=scan.middle-s*sum/2;for(const n of run){box[n]=[a,a+s*WIDTH[n%10]];a+=s*WIDTH[n%10];}i=j-1;}
 // a bridge or a full denture is made as one piece: sizes follow natural proportions, old positions only guide them
 const even=kind==='total'?1:kind==='bridge'?.65:0;if(even&&numbers.length>2){const A=box[numbers[0]][0],Z=box[numbers.at(-1)][1],sum=numbers.reduce((a,n)=>a+WIDTH[n%10],0);let x=A;for(const n of numbers){const w=(Z-A)*WIDTH[n%10]/sum;box[n]=[box[n][0]*(1-even)+x*even,box[n][1]*(1-even)+(x+w)*even];x+=w;}}
 // front teeth of a new bridge or denture are higher than wide; the biting line comes down a little when the old one was worn
 let drop=0;if(even&&numbers.length>3){const c=numbers.filter(n=>n%10===1);for(const n of c){const [a,b]=box[n],x=(a+b)/2;drop=Math.max(drop,Math.min((b-a)*1.2-(edgeLine(x)-neckLine(x)),.3*(edgeLine(x)-neckLine(x))));}}
 return numbers.map(n=>{let [a,b]=box[n];const c=(a+b)/2,k=n%10,own=stays(n)?here.get(n):null,w=Math.max(b-a,unit*.3),line=neckLine(c),low=edgeLine(c)+drop*[1,1,1,.95,.8,.6,.4,.3][k],h0=low-line;let top=line+h0*ZENITH[k],end=low-h0*SHORT[k];if(own){const z=kind==='total'?.15:kind==='bridge'?.5:.65,q=drop?.1:kind==='total'?.1:kind==='bridge'?.45:.85;top=top*(1-z)+own.neck[1]*z;end=end*(1-q)+own.edge[1]*q;}
  end+=.012*vary(n,5)*h0;const h=Math.max(end-top,w*.9),tilt=.014*vary(n,3)*h+(own?clamp(own.e[0],-.12,.12)*h*.3:0);
  return {n,kind:'crown',neck:[(c-tilt)/scan.gw,top/scan.gh],edge:[(c+tilt)/scan.gw,(top+h)/scan.gh],left:w/2/h*1.02,right:w/2/h*1.02,tone:1,shade:TURN[k],light:.05*vary(n,6),full:.2,clean:true,match:true,x:c,w,h,top,end:top+h};});
}
// The patient's enamel, darkest to brightest, from the healthy teeth that stay (or, without any, all healthy ones)
function enamelOf(im,scan,status,drawn){
 const {gw,gh,k,label,C,D,upper,lower}=scan,low=new Set(lower.map(t=>t.id)),ok=t=>t.decay<.12&&!status[t.n],stay=upper.filter(t=>ok(t)&&t.n%10<=5);
 for(const set of [[...stay,...lower.filter(t=>t.decay<.05&&Math.abs(t.cx-scan.middle)<2.2*scan.unit)],lower.filter(t=>t.decay<.12),[...upper,...lower]]){const ids=new Set(set.map(t=>t.id)),bins=Array.from({length:256},()=>[0,0,0,0]);let n=0;
  for(let i=0;i<gw*gh;i++){if(!ids.has(label[i])||C[i]<.75||D[i]>.25||(low.has(label[i])&&i%3))continue;const x=Math.min(im.width-1,Math.round((i%gw+.5)*k)),y=Math.min(im.height-1,Math.round((((i/gw)|0)+.5)*k)),j=(y*im.width+x)*4,r=im.data[j],g=im.data[j+1],b=im.data[j+2];if(g/Math.max(1,r)<.78||r<90)continue;const q=bins[Math.round(lum(r,g,b))];q[0]+=r;q[1]+=g;q[2]+=b;q[3]++;n++;}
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
export function drawTreatment(im,library,full,option,status,{tone=1}={}){
 const scan={...full,k:im.width/full.gw}; // the picture may be smaller than the scanned one
 const W=im.width,H=im.height,{gw,gh,k,label,T,D,upper,neckLine,edgeLine}=scan,colours=photoColours(im),gum=colours.gum??[190,115,112],drawn=new Set(option.teeth),items=placeTeeth(scan,option.teeth,status,option.kind).map(t=>({...t,tone}));if(!items.length)return {ok:false};
 const tall=median(items.map(t=>t.h))*k,u=median(items.map(t=>t.w))*k,out={data:new Uint8ClampedArray(im.data),width:W,height:H},ramp=enamelOf(im,scan,status,drawn),own=lenders(im,scan,status);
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
  if(label[g]&&!gone.has(label[g]))safe[i]=1;if(gone.has(label[g]))old[i]=1;if(weak.has(label[g])||(D[g]>.4&&inside[x]))rough[i]=1;
  for(const t of upper)if(status[t.n]&&gone.has(t.id)&&X/k>t.left-.12*t.w&&X/k<t.right+.12*t.w&&Y/k>neckLine(X/k)-.3*t.h&&Y/k<t.edge[1]&&(b/Math.max(1,gg)<.93*hue||gg/Math.max(1,r)>.82))rough[i]=1; // rest of a root above the outline
  isGum[i]=r>gum[0]*.55&&gg/r<.80&&b/Math.max(1,gg)>.86*hue&&T[g]<.3?1:0;}
 const near1=blur(old,w,h,Math.max(2,.055*u)),near2=blur(rough,w,h,Math.max(2,.09*u)),teethIn=new Float32Array(n).fill(9);
 // distance to the new teeth: their inside needs no gum
 const pt=[0,0];for(const o of outlines){const q=o.filter((_,a)=>a%2===0),bx=[Math.min(...q.map(p=>p[0])),Math.max(...q.map(p=>p[0])),Math.min(...q.map(p=>p[1])),Math.max(...q.map(p=>p[1]))];for(let Y=Math.max(y0,Math.floor(bx[2]));Y<Math.min(y1,bx[3]);Y++)for(let X=Math.max(x0,Math.floor(bx[0]));X<Math.min(x1,bx[1]);X++){const i=(Y-y0)*w+X-x0,d=toOutline(q,X,Y,pt);if(d<teethIn[i])teethIn[i]=d;}}
 const deep=-Math.max(3,.05*u);let any=0;
 for(let i=0;i<n;i++){const x=i%w,Y=((i/w)|0)+y0,line=neckLine((x+x0)/k)*k;
  if(near1[i]>.03||(near2[i]>.05&&!isGum[i])||near2[i]>.3)hole[i]=1;
  if(inside[x]&&Y>line-.1*tall&&Y<B[x]&&!isGum[i]&&tooth[i]<.5)hole[i]=1;if(safe[i])hole[i]=0; // teeth that stay are never touched; the ridge has shrunk: gum down to the new necks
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
 const target=ramp?ramp[10]:colours.enamel;
 for(const t of order){const type=t.n%10,lender=own.map(o=>({o,c:Math.abs(o.n%10-type)*5-o.L*.15+((o.n>20)===(t.n>20)?0:1)+(ramp?Math.abs(o.warm-(ramp[9][0]-ramp[9][2]))*.5:0)+o.spread*.9})).sort((a,b)=>a.c-b.c)[0]?.o??null;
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
