import test from 'node:test';
import assert from 'node:assert/strict';
import {repairBrokenTooth,REPAIR_REASONS} from '../dist/assets/edge-repair.mjs';
import {scene,apply,isTooth,distanceTo} from './edge-repair-scene.mjs';

for(const side of [1,-1]){
 test(`rebuilds a chipped incisal corner on the ${side>0?'right':'left'} and nothing else`,()=>{
  const s=scene({chip:{side,radius:.45}}),r=repairBrokenTooth(s.image,s.marks);
  assert.equal(r.ok,true,r.reason);
  const fixed=apply(s.image,r.patch),W=s.W,H=s.H;
  // inside the missing corner the picture is tooth again (not the dark mouth)
  let missing=0,repainted=0,spill=0;
  const near=distanceTo(s.removed,W,H,6);
  for(let i=0;i<W*H;i++){
   if(s.removed[i]){missing++;if(isTooth(fixed,i))repainted++;}
   else if(near[i]<=6&&!s.tooth[i]&&isTooth(fixed,i)&&!isTooth(s.image.data,i))spill++;
  }
  assert.ok(repainted/missing>.88,`only ${(100*repainted/missing).toFixed(0)}% of the missing corner was rebuilt`);
  assert.ok(spill<.08*missing,`the new edge spills ${spill} px outside the real tooth outline`);
  // every pixel that moved is next to the chip
  const moved=[];for(let i=0;i<W*H;i++)if(fixed[i*4]!==s.image.data[i*4]||fixed[i*4+1]!==s.image.data[i*4+1]||fixed[i*4+2]!==s.image.data[i*4+2])moved.push(i);
  assert.ok(moved.length>0);
  const reach=distanceTo(s.removed,W,H,24);
  assert.equal(moved.filter(i=>reach[i]>16).length,0,'pixels changed far away from the broken corner');
  assert.ok(r.report.addedPct>3&&r.report.addedPct<25,`added share ${r.report.addedPct}`);
 });
}

test('works when the photo is turned a quarter turn',()=>{
 const s=scene({chip:{side:1,radius:.45},transpose:true}),r=repairBrokenTooth(s.image,s.marks);
 assert.equal(r.ok,true,r.reason);
 const fixed=apply(s.image,r.patch);let missing=0,repainted=0;
 for(let i=0;i<s.W*s.H;i++)if(s.removed[i]){missing++;if(isTooth(fixed,i))repainted++;}
 assert.ok(repainted/missing>.85,`rebuilt ${(100*repainted/missing).toFixed(0)}%`);
});

test('the two marks can be given in either order',()=>{
 const s=scene({chip:{side:1,radius:.45}}),one=repairBrokenTooth(s.image,s.marks),two=repairBrokenTooth(s.image,{a:s.marks.b,b:s.marks.a});
 assert.equal(one.ok,true);assert.equal(two.ok,true);
 assert.deepEqual(Array.from(one.patch.data),Array.from(two.patch.data));
});

test('gives the same pixels every time',()=>{
 const s=scene({chip:{side:-1,radius:.42}}),one=repairBrokenTooth(s.image,s.marks),two=repairBrokenTooth(s.image,s.marks);
 assert.deepEqual(Array.from(one.patch.data),Array.from(two.patch.data));
});

test('an intact tooth is left alone and the reason is "no-defect"',()=>{
 const s=scene(),r=repairBrokenTooth(s.image,s.marks);
 assert.equal(r.ok,false);assert.equal(r.reason,'no-defect');assert.equal(r.patch,undefined);
});

test('a tooth that is too small in the photo is refused',()=>{
 const s=scene({chip:{side:1,radius:.45}}),small={a:[.5-.05,.35],b:[.5+.05,.35]};
 const r=repairBrokenTooth(s.image,small);assert.equal(r.ok,false);assert.equal(r.reason,'tooth-too-small');
});

test('marks placed on bare gum do not produce a picture',()=>{
 const s=scene({chip:{side:1,radius:.45}}),r=repairBrokenTooth(s.image,{a:[.2,.08],b:[.4,.08]});
 assert.equal(r.ok,false);assert.ok(r.reason in REPAIR_REASONS,String(r.reason));
});

test('a chip that takes away most of the tooth is refused, not guessed',()=>{
 const s=scene({chip:{side:1,radius:1.15}}),r=repairBrokenTooth(s.image,s.marks);
 if(r.ok)assert.fail('a half-missing tooth must not be rebuilt automatically');
 assert.ok(r.reason in REPAIR_REASONS,String(r.reason));
});

test('every refusal reason has a French and an English sentence',()=>{
 for(const [reason,[fr,en]] of Object.entries(REPAIR_REASONS)){
  assert.ok(typeof fr==='string'&&fr.length>12,reason);assert.ok(typeof en==='string'&&en.length>12,reason);assert.notEqual(fr,en);
 }
});
