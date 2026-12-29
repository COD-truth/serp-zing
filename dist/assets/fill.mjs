// Fills a hole in a photo with real pieces of the same photo (nearest-patch search on several scales, after Barnes 2009 and Wexler 2007).
// Nothing is averaged over a distance, so gum keeps its grain and shine. Runs on the phone, no network.
const rnd=s=>()=>((s=Math.imul(s^(s>>>15),2246822519)+0x9e3779b9|0)>>>0)/4294967296;
function half(L){const w=L.w>>1,h=L.h>>1,n=w*h,p=new Float32Array(n*3),hole=new Uint8Array(n),src=new Uint8Array(n),zone=new Uint8Array(n),mute=new Uint8Array(n);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x,q=[2*y*L.w+2*x,2*y*L.w+2*x+1,(2*y+1)*L.w+2*x,(2*y+1)*L.w+2*x+1];let k=0,s=1,m=0;for(const j of q){if(L.hole[j]){hole[i]=1;continue;}if(L.mute[j]){m++;continue;}k++;p[i*3]+=L.p[j*3];p[i*3+1]+=L.p[j*3+1];p[i*3+2]+=L.p[j*3+2];if(!L.src[j])s=0;}if(k)for(let c=0;c<3;c++)p[i*3+c]/=k;if(!k&&m&&!hole[i])mute[i]=1;src[i]=s&&!m&&!hole[i]?L.src[q[0]]:0;zone[i]=L.zone[q[0]];}
 return {w,h,p,hole,src,zone,mute};}
// p: RGB floats; hole: 1 where to fill; src: zone number (1..n) that a pixel may serve as source for, 0 = never; zone: zone number of each hole pixel
export function fillHole(p,w,h,hole,src,zone,{trust=null,mute=new Uint8Array(w*h),seed=5}={}){
 const R=3,rand=rnd(seed),levels=[{w,h,p,hole,src,zone,mute}];// a coarser scale is only useful while every zone still has enough whole pieces to copy
 const need=new Set();for(let i=0;i<w*h;i++)if(hole[i])need.add(zone[i]);
 const rich=L=>{const r=2,c={};for(let y=r;y<L.h-r;y++)for(let x=r;x<L.w-r;x++){const z=L.src[y*L.w+x];if(!z||(c[z]??0)>60)continue;let ok=true;for(let b=-r;ok&&b<=r;b++)for(let a=-r;a<=r;a++)if(!L.src[(y+b)*L.w+x+a]){ok=false;break;}if(ok)c[z]=(c[z]??0)+1;}return [...need].every(z=>(c[z]??0)>40);};
 while(Math.min(levels.at(-1).w,levels.at(-1).h)>40&&levels.length<5){const next=half(levels.at(-1));if(!rich(next))break;levels.push(next);}
 let up=null;
 for(let l=levels.length-1;l>=0;l--){
  const L=levels[l],{w,h}=L,n=w*h,P=L.p,r=l?R:2,list=[],good={};
  // a source centre needs its whole patch free and in one zone
  const bad=new Int32Array((w+1)*(h+1));for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=L.src[y*w+x]?0:1;bad[(y+1)*(w+1)+x+1]=bad[y*(w+1)+x+1]+s;}}
  const free=new Uint8Array(n);for(let y=r;y<h-r;y++)for(let x=r;x<w-r;x++){const a=bad[(y+r+1)*(w+1)+x+r+1]-bad[(y-r)*(w+1)+x+r+1]-bad[(y+r+1)*(w+1)+x-r]+bad[(y-r)*(w+1)+x-r];if(!a){const z=L.src[y*w+x];free[y*w+x]=z;(good[z]??=[]).push(y*w+x);}}
  const near=new Uint8Array(n);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(L.hole[y*w+x])for(let b=-r;b<=r;b++)for(let a=-r;a<=r;a++){const X=x+a,Y=y+b;if(X>=r&&Y>=r&&X<w-r&&Y<h-r)near[Y*w+X]=1;}
  for(let i=0;i<n;i++)if(near[i])list.push(i);
  const zoneOf=i=>L.zone[i]&&good[L.zone[i]]?L.zone[i]:+Object.keys(good)[0],pick=z=>good[z][(rand()*good[z].length)|0];if(!Object.keys(good).length)return false;
  // depth in the hole: the border knows best
  const conf=new Float32Array(n);{let cur=[];const d=new Int16Array(n).fill(-1);for(let i=0;i<n;i++)if(!L.hole[i]){d[i]=L.mute[i]?-2:0;conf[i]=1;}for(let i=0;i<n;i++)if(!d[i]){for(const o of [i-1,i+1,i-w,i+w])if(o>=0&&o<n&&d[o]<0){d[o]=1;cur.push(o);}}let k=1;while(cur.length){const nx=[];for(const i of cur){conf[i]=Math.pow(1.25,-k)+.02;for(const o of [i-1,i+1,i-w,i+w])if(o>=0&&o<n&&d[o]<0){d[o]=k+1;nx.push(o);}}cur=nx;k++;}}
  const N=new Int32Array(n).fill(-1);
  if(up){for(const i of list){const x=i%w,y=(i/w)|0,j=Math.min(up.h-1,y>>1)*up.w+Math.min(up.w-1,x>>1),t=up.N[j];if(t>=0){const c=(((t/up.w)|0)*2+(y&1))*w+(t%up.w)*2+(x&1);if(c<n&&free[c]===zoneOf(i))N[i]=c;}if(N[i]<0)N[i]=pick(zoneOf(i));}}
  else{ // coarsest scale: start from the border inwards
   const order=list.filter(i=>L.hole[i]).sort((a,b)=>conf[b]-conf[a]);for(const i of order){let s=0;const c=[0,0,0];for(const o of [i-1,i+1,i-w,i+w,i-w-1,i-w+1,i+w-1,i+w+1])if(o>=0&&o<n&&((!L.hole[o]&&!L.mute[o])||conf[o]<0)){s++;for(let k=0;k<3;k++)c[k]+=P[o*3+k];}if(s){for(let k=0;k<3;k++)P[i*3+k]=c[k]/s;conf[i]=-conf[i];}}
   for(let i=0;i<n;i++)conf[i]=Math.abs(conf[i]);for(const i of list)N[i]=pick(zoneOf(i));}
  const dist=(i,t,stop)=>{let s=0;for(let b=-r;b<=r;b++){let a=(i+b*w-r)*3,q=(t+b*w-r)*3;for(let k=0;k<=2*r;k++){if(L.mute[i+b*w-r+k]){a+=3;q+=3;continue;}const d=P[a++]-P[q++],e=P[a++]-P[q++],f=P[a++]-P[q++];s+=d*d+e*e+f*f;}if(s>=stop)return s;}return s;};
  const D=new Float32Array(n),vote=last=>{const S=new Float32Array(n*3),K=new Float32Array(n),big=[...list].map(i=>D[i]).sort((a,b)=>a-b),sig=Math.max(60*(2*r+1)**2/9,big[(big.length*.6)|0]);
   for(const i of list){const g=Math.exp(-D[i]/sig)*conf[i]+1e-6,t=N[i];for(let b=-r;b<=r;b++)for(let a=-r;a<=r;a++){const o=i+b*w+a;if(!L.hole[o])continue;const q=t+b*w+a,k=last?g*Math.exp(-(a*a+b*b)/.5):g;K[o]+=k;S[o*3]+=k*P[q*3];S[o*3+1]+=k*P[q*3+1];S[o*3+2]+=k*P[q*3+2];}}
   for(let i=0;i<n;i++)if(L.hole[i]&&K[i]>0)for(let c=0;c<3;c++)P[i*3+c]=S[i*3+c]/K[i];};
  if(up){for(const i of list)D[i]=1;vote();}
  const rounds=l>=3?8:l===2?5:l===1?3:2;
  for(let e=0;e<rounds;e++){
   for(const i of list)D[i]=dist(i,N[i],1e12);
   for(let pass=0;pass<2;pass++){const f=pass?-1:1;for(let k=0;k<list.length;k++){const i=list[f>0?k:list.length-1-k],z=zoneOf(i);
     for(const o of [i-f,i-f*w]){if(o<0||o>=n||!near[o])continue;const t=N[o]+(i-o);if(t<0||t>=n||free[t]!==z||t===N[i])continue;const d=dist(i,t,D[i]);if(d<D[i]){D[i]=d;N[i]=t;}}
     for(let rad=Math.max(w,h)>>(l?0:3);rad>=1;rad>>=1){const c=N[i],x=c%w+Math.round((rand()*2-1)*rad),y=((c/w)|0)+Math.round((rand()*2-1)*rad);if(x<r||y<r||x>=w-r||y>=h-r)continue;const t=y*w+x;if(free[t]!==z)continue;const d=dist(i,t,D[i]);if(d<D[i]){D[i]=d;N[i]=t;}}}}
   vote(e===rounds-1&&l===0);
  }
  up={N,w,h};
 }
 // the last step of light at the seams is spread inwards, so no edge shows
 const n=w*h,at=[],id=new Int32Array(n).fill(-1);for(let i=0;i<n;i++)if(hole[i]){id[i]=at.length;at.push(i);}
 for(let c=0;c<3;c++){const v=new Float32Array(at.length),fix=new Uint8Array(at.length);
  at.forEach((i,k)=>{let s=0,m=0;for(const o of [i-1,i+1,i-w,i+w])if(o>=0&&o<n&&!hole[o]&&(trust?trust[o]===zone[i]:src[o]===zone[i])){s+=p[o*3+c];m++;}if(m){let q=p[i*3+c],g=1;for(const o of [i-1,i+1,i-w,i+w])if(o>=0&&o<n&&hole[o]){q+=p[o*3+c];g++;}v[k]=clampTo(s/m-q/g,zone[i]===2?120:45);fix[k]=1;}});
  const f=v.slice();for(let e=0;e<60;e++)for(let q=0;q<at.length;q++){const k=e&1?at.length-1-q:q,i=at[k];let s=0,m=0;for(const o of [i-1,i+1,i-w,i+w])if(o>=0&&o<n&&id[o]>=0&&zone[o]===zone[i]){s+=v[id[o]];m++;}if(m)v[k]=fix[k]?(f[k]*2+s/m)/3:s/m*.985;}
  at.forEach((i,k)=>{p[i*3+c]+=v[k];});}
 return true;
}
const clampTo=(x,a)=>x<-a?-a:x>a?a:x;
