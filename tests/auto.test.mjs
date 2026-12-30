import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {fillHole} from '../dist/assets/fill.mjs';import {useNetwork,runNetwork} from '../dist/assets/tooth-finder.mjs?v=0.33';import {scanPhoto,toothNumber} from '../dist/assets/photo-scan.mjs?v=0.33';import {drawTreatment,placeTeeth,straightEnough,lighter} from '../dist/assets/auto.mjs?v=0.33';import {treatmentOptions,validatePlan} from '../dist/assets/photo-core.mjs?v=0.33';
const net=JSON.parse(readFileSync(new URL('../dist/assets/teeth-net.json',import.meta.url))),raw=readFileSync(new URL('../dist/assets/teeth-net.bin',import.meta.url));useNetwork(net,raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length));
// A drawn mouth: gum, dark inside, upper and lower teeth. No photograph.
const W=720,H=480,enamel=[232,220,200],gum=[204,120,124],wide=[52,56,60,58,62,80,80,62,58,60,56,52],numbers=[16,15,14,13,12,11,21,22,23,24,25,26];
function mouth(missing=[]){
 const data=new Uint8ClampedArray(W*H*4),total=wide.reduce((a,b)=>a+b),x0=(W-total)/2;let s=9;const rnd=()=>((s=(s*1103515245+12345)&0x7fffffff)/0x7fffffff-.5);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=y<170||y>400?gum:[70,24,28],k=0;let a=x0;
  for(let i=0;i<12;i++){const w=wide[i],cx=a+w/2;a+=w;for(const [cy,h,row] of [[205,74,0],[338,66,1]]){if(!row&&missing.includes(numbers[i]))continue;const u=Math.abs(x-cx)/(w*.485),v=Math.abs(y-cy)/h;if(u**3.2+v**3.2<=1){c=enamel;k=-46*Math.max(0,u-.72)-10*Math.max(0,v-.7)*3+10*Math.exp(-(((x-cx)/w+.12)**2)*60);}}}
  const g=rnd()*7;data.set([c[0]+k+g,c[1]+k+g,c[2]+k*1.1+g,255],(y*W+x)*4);}
 return {data,width:W,height:H};
}
const library=(()=>{const w=768,h=1024,data=new Uint8ClampedArray(w*h*4).fill(255);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(y<430?[150,90,80]:[222,206,178],(y*w+x)*4);return {data,width:w,height:h};})();
test('the network runs and gives three maps',()=>{const o=runNetwork(new Float32Array(3*net.size[0]*net.size[1]),...net.size);assert.equal(o.d.length,3*o.w*o.h);assert.ok(o.d.every(Number.isFinite));});
test('a hole is filled from its own zone only, with grain, and nothing else changes',()=>{
 const w=90,h=80,p=new Float32Array(w*h*3),hole=new Uint8Array(w*h),src=new Uint8Array(w*h),zone=new Uint8Array(w*h);for(let i=0;i<w*h;i++){const x=i%w,y=(i/w)|0,top=y<40,z=(x*7+y*13)%11;p.set(top?[200+z,110+z,120+z]:[60+z,20+z,25+z],i*3);zone[i]=top?1:2;if(x>35&&x<55&&y>25&&y<55){hole[i]=1;p.set([255,255,255],i*3);}else src[i]=zone[i];}
 const was=p.slice();assert.ok(fillHole(p,w,h,hole,src,zone));let spread=[];for(let i=0;i<w*h;i++){if(!hole[i]){assert.equal(p[i*3],was[i*3]);continue;}const top=zone[i]===1;assert.ok(top?p[i*3]>180&&p[i*3]<230:p[i*3]<95,'pixel '+i+' '+p[i*3]);if(top)spread.push(p[i*3]);}
 const m=spread.reduce((a,b)=>a+b)/spread.length;assert.ok(Math.sqrt(spread.reduce((a,b)=>a+(b-m)**2,0)/spread.length)>1,'keeps grain');
});
test('scan: finds the gap on a drawn mouth, and the numbers around it',()=>{
 const s=scanPhoto(mouth([11]));assert.ok(s.ok,s.reason);assert.equal(s.status[11],'missing',JSON.stringify([s.status,s.seen]));for(const n of [13,12,21,22,23])assert.ok(s.seen.includes(n),n+' '+s.seen);
});
test('scan: refuses a picture without teeth',()=>{const im=mouth();for(let i=0;i<im.data.length;i+=4)im.data.set([190,120,115],i);assert.equal(scanPhoto(im).ok,false);});
test('implant: the gap is filled, and the standing teeth and the lower teeth are not touched',()=>{
 const im=mouth([11]),before=im.data.slice(),s=scanPhoto(im),o=treatmentOptions(s.status,s.seen).find(o=>o.id==='implant');assert.deepEqual(o.teeth,[11]);const r=drawTreatment(im,library,s,o,s.status);assert.ok(r.ok);assert.deepEqual(im.data,before);
 const at=(d,x,y)=>[...d.slice((y*W+x)*4,(y*W+x)*4+3)],t=r.items[0],x=Math.round(t.neck[0]*W),y=Math.round((t.neck[1]+t.edge[1])/2*H),q=at(r.image.data,x,y);assert.ok(q[0]>190&&q[1]/q[0]>.8,'enamel '+q);
 for(const [x,y] of [[250,205],[470,205],[330,340],[400,340],[20,20]])assert.deepEqual(at(r.image.data,x,y),at(before,x,y));
});
test('a bridge has even teeth in order; a small bridge leaves other gaps alone',()=>{
 const s=scanPhoto(mouth([11])),p=placeTeeth(s,[13,12,11,21,22],s.status,'bridge');for(let i=1;i<p.length;i++)assert.ok(p[i].x>p[i-1].x);assert.ok(p[2].w>p[1].w);assert.ok(p.every(t=>t.h>t.w*.9));
});
test('a version 8 case keeps the numbers and the shown treatment; bad ones are refused',()=>{
 const plan={scaling:0,teeth:[],status:{11:'missing'},auto:{seen:[13,12,21,22],show:'implant:11-11',tone:1}};assert.deepEqual(validatePlan(plan).auto,plan.auto);
 for(const auto of [{seen:[12,13]},{seen:[12,12]},{seen:[41]},{seen:[12],show:'<img>'},{seen:'12'}])assert.throws(()=>validatePlan({...plan,auto}),/invalid/);
});
test('a complete smile gets a makeover and whitening; a gap in front gets no makeover',()=>{
 const im=mouth(),before=im.data.slice(),s=scanPhoto(im),o=treatmentOptions(s.status,s.seen);assert.deepEqual(o.map(x=>x.id),['veneer','white']);assert.ok(!treatmentOptions({11:'missing'},[14,13,12,21,22,23]).some(x=>x.id==='veneer'));assert.deepEqual(treatmentOptions({}),[]);
 const at=(d,x,y)=>[...d.slice((y*W+x)*4,(y*W+x)*4+3)],t=s.upper.find(t=>t.n===11),x=Math.round(t.cx*s.k),y=Math.round(t.cy*s.k);
 for(const k of o){const a=drawTreatment(im,library,s,k,s.status,{light:1}).image.data,b=drawTreatment(im,library,s,k,s.status,{light:2}).image.data;assert.deepEqual(im.data,before);assert.ok(at(a,x,y)[2]>at(before,x,y)[2],k.id);assert.ok(at(b,x,y)[2]>at(a,x,y)[2],k.id+' lighter');assert.deepEqual(at(a,20,20),at(before,20,20));assert.deepEqual(at(a,x,Math.round((t.neck[1]-.3*t.h)*s.k)),at(before,x,Math.round((t.neck[1]-.3*t.h)*s.k)));}
 assert.ok(straightEnough(s,o[0].teeth));const bent={...s,upper:s.upper.map(t=>t.n===13?{...t,neck:[t.neck[0],t.neck[1]-.6*t.h]}:t)};assert.equal(straightEnough(bent,o[0].teeth),false);
 const l=lighter([200,180,150],1);assert.ok(l[0]-l[2]<50&&l[1]>180);
});
test('lower teeth: read upside down, with lower numbers, and drawn back the right way up',()=>{
 const im=mouth(),s=scanPhoto(im,{arch:'lower'});assert.ok(s.ok,s.reason);assert.equal(s.flip,true);assert.deepEqual([11,13,21,26].map(n=>toothNumber(n,'lower')),[41,43,31,36]);assert.equal(toothNumber(11,'upper'),11);
 const n0=s.seen[2],status={[n0]:'weak'},o=treatmentOptions(status,s.seen).find(o=>o.id==='implant');assert.deepEqual(o.teeth,[n0]);const r=drawTreatment(im,library,s,o,status);assert.ok(r.ok);const at=(d,x,y)=>[...d.slice((y*W+x)*4,(y*W+x)*4+3)];assert.deepEqual(at(r.image.data,20,20),at(im.data,20,20));let n=0;for(let i=0;i<im.data.length;i+=4)if(Math.abs(im.data[i]-r.image.data[i])>20){n++;assert.ok(((i/4/W)|0)>H/2-20);}assert.ok(n>300);
});
test('arch and shade step are kept in the case',()=>{const plan={scaling:0,teeth:[],auto:{seen:[13,12,11,21,22],show:'white:13-22',tone:1,arch:'lower',light:2}};assert.deepEqual(validatePlan(plan).auto,plan.auto);assert.throws(()=>validatePlan({...plan,auto:{...plan.auto,light:9}}),/invalid/);});
