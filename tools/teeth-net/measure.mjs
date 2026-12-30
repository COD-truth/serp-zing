// share of hand-outlined teeth found one by one (overlap over half), on unseen test photos
import fs from 'node:fs';import {execSync} from 'node:child_process';import path from 'node:path';
const A='/home/claude/serp-zing/dist/assets/',F=await import(A+'tooth-finder.mjs?v=0.32'),S=await import(A+'photo-scan.mjs?v=0.32'),b=fs.readFileSync(A+'teeth-net.bin');F.useNetwork(JSON.parse(fs.readFileSync(A+'teeth-net.json')),b.buffer.slice(b.byteOffset,b.byteOffset+b.length));
const D='/home/claude/work/full/d/test/';execSync(`mkdir -p /tmp/ms && python3 - <<'P'
import cv2,glob,os,json
o=[]
for f in sorted(glob.glob('${D}img/*')):
    i=cv2.imread(f);h,w=i.shape[:2];s=min(1,1000/w);i=cv2.resize(i,(round(w*s),round(h*s)),interpolation=cv2.INTER_AREA);n='/tmp/ms/%d.rgba'%len(o);cv2.cvtColor(i,cv2.COLOR_BGR2RGBA).tofile(n);o.append([f,n,i.shape[1],i.shape[0],s])
json.dump(o,open('/tmp/ms/l.json','w'))
P`,{shell:'/bin/bash'});
let ok=0,gt=0,hit=0,pred=0,no={},time=0;const out=[];
for(const [f,n,w,h,s] of JSON.parse(fs.readFileSync('/tmp/ms/l.json'))){const im={width:w,height:h,data:new Uint8ClampedArray(fs.readFileSync(n))},t=Date.now(),r=S.scanPhoto(im);time+=Date.now()-t;const ann=JSON.parse(fs.readFileSync(D+'ann/'+path.basename(f)+'.json')),T=ann.objects.filter(o=>o.classTitle==='Tooth').map(o=>(typeof o.points==='string'?JSON.parse(o.points.replaceAll("'",'"')):o.points).exterior);
 if(!r.ok){no[r.reason]=(no[r.reason]??0)+1;continue;}ok++;const size={},ids=new Set([...r.upper,...r.lower].map(t=>t.id));for(const l of r.label)if(l)size[l]=(size[l]??0)+1;pred+=ids.size;
 for(const P of T){const q=P.map(([x,y])=>[x*s/r.k,y*s/r.k]),x0=Math.max(0,Math.floor(Math.min(...q.map(p=>p[0])))),x1=Math.min(r.gw,Math.ceil(Math.max(...q.map(p=>p[0])))),y0=Math.max(0,Math.floor(Math.min(...q.map(p=>p[1])))),y1=Math.min(r.gh,Math.ceil(Math.max(...q.map(p=>p[1])))),c={};let a=0;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){let o=false;for(let i=0,j=q.length-1;i<q.length;j=i++)if((q[i][1]>y+.5)!==(q[j][1]>y+.5)&&x+.5<(q[j][0]-q[i][0])*(y+.5-q[i][1])/(q[j][1]-q[i][1])+q[i][0])o=!o;if(o){a++;const l=r.label[y*r.gw+x];if(l)c[l]=(c[l]??0)+1;}}
  gt++;if(Object.entries(c).some(([l,n])=>n/(a+size[l]-n)>.5))hit++;}out.push(f);}
console.log({photos:ok,refused:no,teeth:gt,found:hit,recall:(hit/gt).toFixed(3),drawnByApp:pred,precision:(hit/pred).toFixed(3),msPerPhoto:Math.round(time/250)});
