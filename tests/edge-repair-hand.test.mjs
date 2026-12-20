import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {repairByEdge,REPAIR_REASONS} from '../dist/assets/edge-repair.mjs';
import {scene,apply,isTooth,distanceTo} from './edge-repair-scene.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');

// The dentist's three taps on the missing corner, worked out from the drawn scene: where the break starts, the corner tip as it
// should be, where the break ends. They come from the true outline of the tooth before it was chipped.
function cornerTaps(s){
 const {tooth,removed,W,H}=s,pts=[];
 for(let y=2;y<H-2;y++)for(let x=2;x<W-2;x++){
  const i=y*W+x;if(!tooth[i]||tooth[i-1]&&tooth[i+1]&&tooth[i-W]&&tooth[i+W])continue;
  let near=false;for(let dy=-2;dy<=2&&!near;dy++)for(let dx=-2;dx<=2;dx++)if(removed[(y+dy)*W+x+dx]){near=true;break;}
  if(near)pts.push([x,y]);
 }
 let far=0,P=null,Q=null;
 for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){const d=Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1]);if(d>far){far=d;P=pts[i];Q=pts[j];}}
 const nx=-(Q[1]-P[1])/far,ny=(Q[0]-P[0])/far;let tip=P,depth=-1;
 for(const p of pts){const d=Math.abs((p[0]-P[0])*nx+(p[1]-P[1])*ny);if(d>depth){depth=d;tip=p;}}
 return {edge:{p:[P[0]/W,P[1]/H],tip:[tip[0]/W,tip[1]/H],q:[Q[0]/W,Q[1]/H]},chord:far};
}
const moved=(a,b)=>{const out=[];for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])out.push(i/4);return out;};

for(const side of [1,-1]){
 test(`three taps rebuild a chipped corner on the ${side>0?'right':'left'} and nothing else`,()=>{
  const s=scene({chip:{side,radius:.45}}),t=cornerTaps(s),r=repairByEdge(s.image,t.edge);
  assert.equal(r.ok,true,String(r.reason));
  const fixed=apply(s.image,r.patch),{W,H}=s;
  let missing=0,rebuilt=0,spill=0;const near=distanceTo(s.removed,W,H,6);
  for(let i=0;i<W*H;i++){
   if(s.removed[i]){missing++;if(isTooth(fixed,i))rebuilt++;}
   else if(near[i]<=6&&!s.tooth[i]&&isTooth(fixed,i)&&!isTooth(s.image.data,i))spill++;
  }
  assert.ok(rebuilt/missing>.8,`only ${(100*rebuilt/missing).toFixed(0)}% of the missing corner was rebuilt`);
  assert.ok(spill<.05*missing,`the new edge spills ${spill} px outside the real outline`);
  const changed=moved(fixed,s.image.data),reach=distanceTo(s.removed,W,H,80);
  assert.ok(changed.length>0);
  assert.equal(changed.filter(i=>reach[i]>.7*t.chord).length,0,'pixels changed far away from the broken corner');
  // the rebuilt part takes the colour of the tooth's own enamel
  let sum=[0,0,0],n=0;for(let i=0;i<W*H;i++)if(s.removed[i]&&isTooth(fixed,i)){for(let k=0;k<3;k++)sum[k]+=fixed[i*4+k];n++;}
  const ref=repairByEdge(s.image,t.edge).report.reference;
  assert.ok(Math.abs(ref[0]-88)<8,'enamel reference is light: '+ref);
  assert.ok(sum[0]/n>205&&sum[1]/n>190&&sum[2]/n>160,'rebuilt colour: '+sum.map(v=>Math.round(v/n)));
 });
}

test('the three taps give the same pixels every time and in either direction',()=>{
 const s=scene({chip:{side:1,radius:.45}}),t=cornerTaps(s),one=repairByEdge(s.image,t.edge),two=repairByEdge(s.image,t.edge),back=repairByEdge(s.image,{p:t.edge.q,tip:t.edge.tip,q:t.edge.p});
 assert.equal(one.ok&&two.ok&&back.ok,true);
 assert.deepEqual(Array.from(one.patch.data),Array.from(two.patch.data));
 assert.equal(back.patch.x,one.patch.x);assert.equal(back.patch.y,one.patch.y);
 assert.deepEqual(Array.from(back.patch.data),Array.from(one.patch.data));
});

test('taps a few pixels off still rebuild the corner',()=>{
 const s=scene({chip:{side:-1,radius:.45}}),t=cornerTaps(s),{W,H}=s;
 for(const j of [2,4]){
  const move=(pt,dx,dy)=>[pt[0]+dx*j/W,pt[1]+dy*j/H],e=t.edge,r=repairByEdge(s.image,{p:move(e.p,1,-1),tip:move(e.tip,-1,1),q:move(e.q,1,1)});
  assert.equal(r.ok,true,`${j} px off: ${r.reason}`);
  const fixed=apply(s.image,r.patch);let missing=0,rebuilt=0;
  for(let i=0;i<W*H;i++)if(s.removed[i]){missing++;if(isTooth(fixed,i))rebuilt++;}
  assert.ok(rebuilt/missing>.75,`${j} px off: rebuilt ${(100*rebuilt/missing).toFixed(0)}%`);
 }
});

test('a whole tooth is left alone and the reason is "no-defect"',()=>{
 const s=scene(),r=repairByEdge(s.image,{p:[.44,.5],tip:[.5,.6],q:[.56,.5]});
 assert.equal(r.ok,false);assert.equal(r.reason,'no-defect');assert.equal(r.patch,undefined);
});

test('taps that do not outline a rounded corner are refused with "edge-invalid"',()=>{
 const s=scene({chip:{side:1,radius:.45}}),{edge:{p,tip,q}}=cornerTaps(s);
 for(const [name,e] of [['all on one spot',{p:[.5,.5],tip:[.5,.5],q:[.5,.5]}],['marks too close',{p:[.5,.5],tip:[.505,.51],q:[.51,.5]}],['tip far away',{p,tip:[tip[0],tip[1]+.5],q:q}],['tip on the straight line',{p,tip:[(p[0]+q[0])/2,(p[1]+q[1])/2],q}]]){
  const r=repairByEdge(s.image,e);
  assert.equal(r.ok,false,name);assert.equal(r.reason,'edge-invalid',name);assert.ok(r.reason in REPAIR_REASONS);
 }
});

test('taps on bare gum or in the dark mouth do not produce a picture',()=>{
 const s=scene({chip:{side:1,radius:.45}});
 for(const e of [{p:[.40,.25],tip:[.42,.28],q:[.48,.25]},{p:[.40,.9],tip:[.42,.93],q:[.48,.9]}]){
  const r=repairByEdge(s.image,e);
  assert.equal(r.ok,false);assert.ok(r.reason in REPAIR_REASONS,String(r.reason));assert.equal(r.patch,undefined);
 }
});

test('every refusal reason, edge-invalid included, has a French and an English sentence',()=>{
 assert.ok('edge-invalid' in REPAIR_REASONS);
 for(const [reason,[fr,en]] of Object.entries(REPAIR_REASONS)){
  assert.ok(typeof fr==='string'&&fr.length>12,reason);assert.ok(typeof en==='string'&&en.length>12,reason);assert.notEqual(fr,en);
 }
});

// The fictional demo photo has one real broken incisor (tooth 11). Node cannot decode WebP, so Python with Pillow cuts out the
// mouth half exactly as the app does; where Python or Pillow is missing this test reports a skip.
function demoMouth(){
 const dir=mkdtempSync(join(tmpdir(),'serp-zing-hand-'));
 try{
  const out=join(dir,'mouth.rgba'),code='import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGBA");w=im.width//2\nm=im.crop((w,0,2*w,im.height))\nopen(sys.argv[2],"wb").write(m.tobytes())\nprint(m.width,m.height)';
  for(const exe of ['python3','python']){
   const r=spawnSync(exe,['-I','-c',code,join(root,'dist/assets/demo-phone.webp'),out],{encoding:'utf8'});
   if(r.error)continue;
   if(r.status!==0)return null;
   const [width,height]=r.stdout.trim().split(' ').map(Number),raw=readFileSync(out);
   return {width,height,data:new Uint8ClampedArray(raw.buffer,raw.byteOffset,raw.length)};
  }
  return null;
 }finally{rmSync(dir,{recursive:true,force:true});}
}

test('on the demo photo the three taps rebuild only the chipped corner of tooth 11',t=>{
 const image=demoMouth();
 if(!image)return t.skip('Python with Pillow (and WebP support) is not available');
 const edge={p:[.531,.52],tip:[.5617,.5322],q:[.596,.537]},r=repairByEdge(image,edge);
 assert.equal(r.ok,true,String(r.reason));
 const {patch}=r,copy=new Uint8ClampedArray(image.data);
 for(let y=0;y<patch.height;y++)copy.set(patch.data.subarray(y*patch.width*4,(y+1)*patch.width*4),((patch.y+y)*image.width+patch.x)*4);
 let x0=1e9,y0=1e9,x1=-1,y1=-1;const changed=moved(copy,image.data);
 for(const p of changed){const x=p%image.width,y=Math.floor(p/image.width);if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
 assert.ok(changed.length>500&&changed.length<3500,'changed pixels: '+changed.length);
 assert.ok(x0>=395&&x1<=480&&y0>=500&&y1<=565,`changes stay at the chip: x ${x0}-${x1}, y ${y0}-${y1}`);
 assert.deepEqual(Array.from(repairByEdge(image,edge).patch.data),Array.from(patch.data));
 // taps a few pixels off must not change the verdict
 assert.equal(repairByEdge(image,{p:[.533,.518],tip:[.534,.531],q:[.594,.539]}).ok,true);
});

test('on the demo photo, taps on a whole tooth change nothing',t=>{
 const image=demoMouth();
 if(!image)return t.skip('Python with Pillow (and WebP support) is not available');
 // The tooth next to it (tooth 21) is whole: its lower right corner is intact.
 const r=repairByEdge(image,{p:[.78,.52],tip:[.793,.535],q:[.80,.545]});
 assert.ok(r.ok===false||r.report.changedPx<150,'a whole corner is refused or hardly touched: '+(r.ok?r.report.changedPx:r.reason));
});
