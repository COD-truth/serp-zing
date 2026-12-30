// Reads a front photo: outlines every tooth, separates upper from lower, guesses the numbers, finds gaps and broken teeth.
// The result is a proposal for the dentist to check, never a diagnosis.
import {findMaps} from './tooth-finder.mjs?v=0.33';
import {SPAN_ORDER,AUTO_ORDER} from './photo-core.mjs?v=0.33';
const smoothStep=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const mid=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[s.length>>1]:0;};
export const WIDTH={1:1,2:.77,3:.84,4:.7,5:.64,6:.86,7:.7};
export const LOWER_WIDTH={1:.62,2:.68,3:.8,4:.8,5:.78,6:1.05,7:.95};
const ORDER=AUTO_ORDER;
export const flipRows=im=>{const {width:w,height:h,data}=im,out=new Uint8ClampedArray(data.length);for(let y=0;y<h;y++)out.set(data.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4);return {width:w,height:h,data:out};};
// arch 'lower': the photo is read upside down, so that the lower teeth hang from their gum like upper ones.
// Teeth keep upper codes inside (11 stands for 41, 21 for 31); toothNumber gives the real number.
export const toothNumber=(n,arch)=>arch==='lower'?(n<20?n+30:n+10):n;
export function scanPhoto(photo,{arch='upper'}={}){
 const flip=arch==='lower',im=flip?flipRows(photo):photo,widths=flip?LOWER_WIDTH:WIDTH;
 const W=im.width,H=im.height,maps=findMaps(photo),gw=Math.min(560,W),k=W/gw,gh=Math.round(H/k),N=gw*gh,T=new Float32Array(N),C=new Float32Array(N),D=new Float32Array(N);
 for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const i=y*gw+x,u=(x+.5)/gw,v=flip?1-(y+.5)/gh:(y+.5)/gh;T[i]=maps.at(0,u,v);C[i]=maps.at(1,u,v);D[i]=maps.at(2,u,v);}
 // one group of centre pixels = one tooth; the rest of the tooth goes to the nearest centre
 const label=new Int16Array(N),teeth=[];const queue=[];
 for(let s=0;s<N;s++){if(label[s]||C[s]<.5)continue;const id=teeth.length+1,q=[s];label[s]=id;for(let a=0;a<q.length;a++){const i=q[a],x=i%gw;for(const o of [x?i-1:-1,x<gw-1?i+1:-1,i-gw,i+gw])if(o>=0&&o<N&&!label[o]&&C[o]>=.5){label[o]=id;q.push(o);}}
  teeth.push({id});queue.push(...q);}
 // grown from the sure middle outwards, so the border falls in the valley between two neighbours
 for(const low of [.4,.3,.2,.12,.06,.02,-1]){let edge=queue;while(edge.length){const next=[];for(const i of edge){const x=i%gw;for(const o of [x?i-1:-1,x<gw-1?i+1:-1,i-gw,i+gw])if(o>=0&&o<N&&!label[o]&&T[o]>=.5&&C[o]>=low){label[o]=label[i];next.push(o);queue.push(o);}}edge=next;}}
 // crumbs: small pieces of a broken tooth belong together, or to the tooth they touch
 {const size=[0,...teeth.map(()=>0)],rot=[0,...teeth.map(()=>0)];for(let i=0;i<N;i++)if(label[i]){size[label[i]]++;if(D[i]>.5)rot[label[i]]++;}
  const usual=mid(size.slice(1).filter(z=>z>N*.002))||N*.01;
  for(let round=0;round<6;round++){const touch=new Map();for(let y=0;y<gh-1;y++)for(let x=0;x<gw-1;x++){const i=y*gw+x,a=label[i];if(!a)continue;for(const o of [i+1,i+gw]){const b=label[o];if(b&&b!==a){const k=Math.min(a,b)*4096+Math.max(a,b);touch.set(k,(touch.get(k)??0)+1);}}}
   let best=null;for(const [k,len] of touch){const a=Math.floor(k/4096),b=k%4096,small=Math.min(size[a],size[b]),both=size[a]+size[b],rotten=rot[a]/size[a]>.2&&rot[b]/size[b]>.2;if((small<.16*usual&&len>.35*Math.sqrt(small))||(rotten&&small<.45*usual&&both<1.3*usual)){if(!best||small<best.small)best={a:size[a]>size[b]?a:b,b:size[a]>size[b]?b:a,small};}}
   if(!best)break;for(let i=0;i<N;i++)if(label[i]===best.b)label[i]=best.a;size[best.a]+=size[best.b];rot[best.a]+=rot[best.b];size[best.b]=0;rot[best.b]=0;}}
 const px=teeth.map(()=>[]);for(let i=0;i<N;i++)if(label[i])px[label[i]-1].push(i);
 const rgb=(x,y)=>{const j=(Math.min(H-1,Math.max(0,Math.round(y*k)))*W+Math.min(W-1,Math.max(0,Math.round(x*k))))*4;return [im.data[j],im.data[j+1],im.data[j+2]];};
 const list=[],typical=mid(px.map(q=>q.length).filter(z=>z>N*.002));
 teeth.forEach((t,a)=>{const q=px[a];if(q.length<Math.max(N*.0006,.12*typical))return;let sx=0,sy=0,bad=0;for(const i of q){sx+=i%gw;sy+=(i/gw)|0;if(D[i]>.5)bad++;}const cx=sx/q.length,cy=sy/q.length;let xx=0,yy=0,xy=0;for(const i of q){const x=i%gw-cx,y=((i/gw)|0)-cy;xx+=x*x;yy+=y*y;xy+=x*y;}
  // long axis, kept within 25 degrees of upright: front teeth stand
  let g=.5*Math.atan2(2*xy,yy-xx);g=Math.max(-.44,Math.min(.44,yy>xx*1.15?g:0));const e=[Math.sin(g),Math.cos(g)],f=[e[1],-e[0]],A=[],B=[];for(const i of q){const x=i%gw-cx,y=((i/gw)|0)-cy;A.push(x*e[0]+y*e[1]);B.push(x*f[0]+y*f[1]);}A.sort((x,y)=>x-y);B.sort((x,y)=>x-y);const at=(S,z)=>S[Math.min(S.length-1,Math.max(0,Math.round(z*(S.length-1))))];
  const a0=at(A,.012),a1=at(A,.988),b0=at(B,.02),b1=at(B,.98),pink=s=>{let n=0,m=0;for(const z of [.12,.2,.3])for(const w of [-.25,0,.25]){const c=s<0?a0-z*(a1-a0):a1+z*(a1-a0),x=cx+e[0]*c+f[0]*w*(b1-b0),y=cy+e[1]*c+f[1]*w*(b1-b0);if(x<0||y<0||x>=gw||y>=gh)continue;const i=(y|0)*gw+(x|0);if(T[i]>.5)continue;const [r,gg]=rgb(x,y);n++;if(r>70&&gg/r<.8)m+=r/255;}return n?m/n:0;};
  list.push({id:t.id,cx,cy,e,f,a0,a1,b0,b1,area:q.length,decay:bad/q.length,up:pink(-1)-pink(1),left:Math.min(...q.map(i=>i%gw)),right:Math.max(...q.map(i=>i%gw))});});
 if(list.length<3)return {ok:false,reason:'few-teeth',count:list.length};
 // the line between the two rows: agrees best with where the gum is, and slopes a little if the head was turned
 let best=null;for(let slope=-.2;slope<=.2;slope+=.05)for(let y=gh*.1;y<gh*.95;y+=gh*.02){let s=0;for(const t of list){const d=y+slope*(t.cx-gw/2)-t.cy,h=(t.a1-t.a0);s+=(d>0?1:-1)*Math.max(-.5,Math.min(.5,t.up))*Math.min(1,Math.abs(d)/(h*.3));}s-=Math.abs(slope)*.4;if(!best||s>best.s)best={s,y,slope};}
 for(const t of list)t.upper=t.cy<best.y+best.slope*(t.cx-gw/2);
 let upper=list.filter(t=>t.upper).sort((a,b)=>a.cx-b.cx);
 // second pieces of the same tooth, one above the other
 upper=upper.filter(t=>!upper.some(o=>o!==t&&o.area>t.area*1.5&&Math.min(o.right,t.right)-Math.max(o.left,t.left)>.6*(t.right-t.left)));
 if(upper.length<2)return {ok:false,reason:'few-upper',count:list.length};
 // two neighbours seen as one: far wider than the others and wider than high; cut where it is thinnest
 {const usualW=mid(upper.map(t=>t.b1-t.b0)),more=[];for(const t of upper){const w=t.right-t.left,h=t.a1-t.a0;if(w<1.3*usualW||w<1.12*h||t.decay>.4)continue;const count=new Array(w+1).fill(0),q=px[t.id-1];for(const i of q)count[i%gw-t.left]++;let cut=0,low=1e9;for(let x=Math.round(.3*w);x<=.7*w;x++){const c=(count[x-1]??0)+count[x]+(count[x+1]??0)+Math.abs(x-w/2)*.05*h/w;if(c<low){low=c;cut=x;}}
   const top=[...count].sort((a,b)=>b-a)[Math.round(.15*w)];if(low/3>.74*top)continue; // no waist: one wide tooth
   const id=teeth.length+1;teeth.push({id});const A=q.filter(i=>i%gw-t.left<=cut),C2=q.filter(i=>i%gw-t.left>cut);for(const i of C2)label[i]=id;px[t.id-1]=A;px.push(C2);
   const part=(q,id)=>{let x0=1e9,x1=-1,y0=1e9,y1=-1,sx=0,sy=0,bad=0;for(const i of q){const x=i%gw,y=(i/gw)|0;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);sx+=x;sy+=y;if(D[i]>.5)bad++;}const cx=sx/q.length,cy=sy/q.length;return {id,cx,cy,e:[0,1],f:[1,0],a0:y0-cy,a1:y1-cy,b0:x0-cx,b1:x1-cx,area:q.length,decay:bad/q.length,up:t.up,left:x0,right:x1,upper:true};};
   more.push([t,part(A,t.id),part(C2,id)]);}
  for(const [t,a,b] of more)upper.splice(upper.indexOf(t),1,a,b);}
 for(const t of upper){t.h=t.a1-t.a0;t.w=t.b1-t.b0;t.neck=[t.cx+t.e[0]*t.a0,t.cy+t.e[1]*t.a0];t.edge=[t.cx+t.e[0]*t.a1,t.cy+t.e[1]*t.a1];}
 const n=upper.length,order=ORDER,V=order.map(a=>widths[a%10]);let win=null;
 // which numbers fit the widths and the gaps best?
 const wBig=Math.max(...upper.map(t=>t.w));
 const front3=upper.filter(t=>Math.abs(t.cx-gw/2)<.32*gw&&t.decay<.3&&t.h>.95*t.w),wMain=Math.max(...(front3.length?front3:upper).map(t=>t.w)); // a space holds two teeth only when it is clearly wider than the widest front tooth
 for(let s=wBig*.75;s<=wBig*1.7;s*=1.05)for(let a=0;a<order.length;a++){let p=a,cost=(upper[0].w/s-V[a])**2,num=[a],bad=false;
  for(let i=1;i<n&&!bad;i++){const gap=(upper[i].left-upper[i-1].right)/s;let pick=null,sum=0;for(let m=0;p+1+m<order.length&&m<7;m++){const c=1.6*(gap-sum*.96)**2+(upper[i].w/s-V[p+1+m])**2*(upper[i].decay>.25?.3:1)+(m&&gap<.35?1.5:0)+.09*m+(!m&&gap>.45?1:0)+(m?6*Math.max(0,sum*.96-(upper[i].left-upper[i-1].right)/wMain-.42)**2:0); // the fewest teeth that fill the space; an open space is never ignored
    if(!pick||c<pick.c)pick={c,m};sum+=V[p+1+m];}if(!pick){bad=true;break;}cost+=pick.c;p+=1+pick.m;num.push(p);}
  if(bad)continue;
  // the middle of the mouth lies between 11 and 21
  const iL=order.indexOf(11);let x=null;for(let i=0;i<n;i++)if(num[i]===iL)x=upper[i].right;else if(num[i]===iL+1&&x===null)x=upper[i].left;if(x===null){let i=num.findIndex(z=>z>iL);if(i<0)x=upper[n-1].right+s*(iL-num[n-1]);else if(i===0)x=upper[0].left-s*(num[0]-iL-1);else{const A=upper[i-1].right,B=upper[i].left,l=V.slice(num[i-1]+1,iL+1).reduce((q,z)=>q+z,0),r=V.slice(iL+1,num[i]).reduce((q,z)=>q+z,0);x=A+(B-A)*l/Math.max(.01,l+r);}}
  cost+=.5*((x-gw/2)/s)**2;if(!win||cost<win.cost)win={cost,num,s,x};}
 if(!win)return {ok:false,reason:'unclear',count:list.length}; // more teeth than one row can hold
 upper.forEach((t,i)=>{t.n=order[win.num[i]];});
 // the gum line and the biting line, from the teeth that look whole
 const tall=mid(upper.filter(t=>t.decay<.15).map(t=>t.h))||mid(upper.map(t=>t.h)),whole=upper.filter(t=>t.decay<.15&&t.h>.75*tall),fit=(key,list)=>{const P=(list.length>=2?list:upper).map(t=>t[key]),k=P.length>=4?3:2;let w=P.map(()=>1),c=[0,0,0];for(let r=0;r<6;r++){const M=Array.from({length:k},()=>new Float64Array(k+1));P.forEach(([x,y],i)=>{const z=[1,(x-win.x)/gw,((x-win.x)/gw)**2];for(let a=0;a<k;a++){for(let b=0;b<k;b++)M[a][b]+=w[i]*z[a]*z[b];M[a][k]+=w[i]*z[a]*y;}});for(let a=0;a<k;a++)M[a][a]+=1e-4*(a===2?40:1);for(let a=0;a<k;a++){for(let b=0;b<k;b++)if(b!==a){const f=M[b][a]/M[a][a];for(let c=a;c<=k;c++)M[b][c]-=f*M[a][c];}}c=[0,0,0].map((_,a)=>a<k?M[a][k]/M[a][a]:0);w=P.map(([x,y])=>{const z=(x-win.x)/gw,d=Math.abs(y-c[0]-c[1]*z-c[2]*z*z);return 1/Math.max(1,d/(.06*tall));});}return x=>{const z=(x-win.x)/gw;return c[0]+c[1]*z+c[2]*z*z;};};
 const neckLine=fit('neck',whole),edgeLine=fit('edge',whole.filter(t=>t.n%10<=5));
 // the teeth of one row, seen from the front, lie on one gentle curve; an open mouth or a side view does not
 {const off=mid(upper.map(t=>Math.abs(t.neck[1]-neckLine(t.neck[0])))),bend=Math.max(...[.15,.85].map(z=>Math.abs(neckLine(z*gw)-neckLine(gw/2))));if(off>.3*tall||bend>1.6*tall||tall>.75*gh)return {ok:false,reason:'few-upper',count:list.length};}
 const status={},heights=upper.filter(t=>t.n%10<=3).map(t=>t.h).sort((a,b)=>a-b),front=heights[Math.floor(.75*(heights.length-1))]??tall; // a front tooth much lower than the others is broken or a root
 const inRow=upper.filter(t=>SPAN_ORDER.includes(t.n));for(const t of inRow){const short=t.h<.62*tall&&t.edge[1]<edgeLine(t.cx)-.2*tall;const stump=t.n%10<=3&&t.h<.68*front;if(t.decay>.3||stump||(short&&t.n%10<=5))status[t.n]='weak';}
 const first=order.indexOf(upper[0].n),last=order.indexOf(upper[n-1].n);for(let a=first+1;a<last;a++)if(!upper.some(t=>t.n===order[a]))status[order[a]]='missing';
 // a gap must look empty: tooth-like pixels there mean that the scan is unsure, and an unsure scan is not shown
 for(let i=1;i<n;i++){const a=upper[i-1],b=upper[i];if(!order.slice(order.indexOf(a.n)+1,order.indexOf(b.n)).length)continue;let c=0,m=0;for(let x=a.right+2;x<b.left-1;x++){const y0=neckLine(x)+.35*tall,y1=neckLine(x)+.7*tall;for(let y=Math.max(0,Math.round(y0));y<Math.min(gh,y1);y++){m++;const [r,g,bl]=rgb(x,y);if(T[y*gw+x]>.35||(r>150&&g/r>.82&&bl/r>.62))c++;}}if(!m||c/m>.45)return {ok:false,reason:'unclear',count:list.length};}
 return {ok:true,arch,flip,widths,W,H,k,gw,gh,label,T,C,D,upper,lower:list.filter(t=>!t.upper),middle:win.x,unit:win.s,tall,neckLine,edgeLine,status,seen:upper.map(t=>t.n),fit:win.cost/n};
}
