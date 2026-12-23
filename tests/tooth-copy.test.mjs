import test from 'node:test';
import assert from 'node:assert/strict';
import {copyTooth,COPY_REASONS} from '../dist/assets/tooth-copy.mjs';
import {validateCase,validateCopy} from '../dist/assets/photo-core.mjs';

// A drawn mouth: gum above, dark mouth below, three teeth and a gap. The matching tooth has a blue dot on its left side.
const W=420,H=260,teeth=[[60,62],[130,62],[270,62]],half=33;
function scene(){
 const data=new Uint8ClampedArray(W*H*4);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  let c=y<112?[196,112,112]:[34,18,20];
  for(const [cx] of teeth){const u=Math.abs(x-cx)/half,v=Math.abs(y-125)/45;if(Math.pow(u,3)+Math.pow(v,3)<=1)c=[226-(y-80)*.2,212-(y-80)*.2,184-(y-80)*.2];}
  if(Math.hypot(x-115,y-130)<6)c=[190,196,214];
  data.set([...c,255],(y*W+x)*4);
 }
 return {data,width:W,height:H};
}
const marks={a:[167/W,95/H],b:[233/W,95/H],donor:[130/W,127/H]};
const at=(r,x,y)=>{const p=r.patch,i=((y-p.y)*p.width+x-p.x)*4;return [...p.data.slice(i,i+3)];};

test('the gap receives the matching tooth, mirrored, and the rest of the photo is untouched',()=>{
 const image=scene(),before=image.data.slice(),r=copyTooth(image,marks);
 assert.ok(r.ok,r.reason);assert.deepEqual(image.data,before,'the source photo is never changed');
 const middle=at(r,200,125);assert.ok(middle[0]>195&&middle[2]>150,'enamel in the middle of the gap');
 const right=at(r,215,130),left=at(r,185,130);assert.ok(right[2]>right[0]&&left[0]>left[2],'the blue dot moved from the left side to the right side');
 const p=r.patch,i=((130-p.y)*p.width)*4,s=(130*W+p.x)*4;assert.deepEqual([...p.data.slice(i,i+3)],[...image.data.slice(s,s+3)],'pixels at the patch border are as photographed');
 const same=copyTooth(image,marks,{mirror:false});assert.ok(at(same,185,130)[2]>at(same,185,130)[0],'without mirror the dot stays on the left');
});
test('order of the two gap marks does not matter, and width, position and brightness follow the controls',()=>{
 const image=scene(),r=copyTooth(image,marks),swap=copyTooth(image,{...marks,a:marks.b,b:marks.a});assert.deepEqual(swap.patch.data,r.patch.data);
 const size=q=>{const xs=q.shape.map(p=>p[0]*W),ys=q.shape.map(p=>p[1]*H);return {w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys),x:(Math.max(...xs)+Math.min(...xs))/2,y:(Math.max(...ys)+Math.min(...ys))/2};};
 const z=size(r);assert.ok(Math.abs(z.w-66)<2,'the copy is as wide as the gap');
 const n=size(copyTooth(image,marks,{width:.8,side:.1}));assert.ok(Math.abs(n.w-z.w*.8)<1&&Math.abs(n.x-z.x-6.6)<1);
 assert.ok(at(copyTooth(image,marks,{tone:.8}),200,125)[0]<at(r,200,125)[0]-25);
});
test('nothing is drawn when the third mark is not on a tooth or the gap marks make no sense',()=>{
 const image=scene();
 for(const donor of [[130/W,45/H],[130/W,220/H]])assert.equal(copyTooth(image,{...marks,donor}).ok,false);
 assert.equal(copyTooth(image,{...marks,b:[170/W,95/H]}).reason,'gap-invalid');
 assert.equal(copyTooth(image,{...marks,donor:[200/W,130/H]}).reason,'gap-invalid','the matching tooth cannot be inside the gap');
 for(const v of Object.values(COPY_REASONS))assert.ok(v[0]&&v[1]);
});
test('a version 5 case keeps the added teeth; older versions and bad values do not pass',()=>{
 const file=(copies,version=5)=>({format:'serp-zing-photo-case',version,photos:{mouth:{image:'data:image/jpeg;base64,/9j/2Q==',edits:[],copies}},alias:'',notes:'',fee:null,demo:false,treatment:'bridge'});
 const full=validateCopy(marks);assert.deepEqual(validateCase(file([marks])).photos.mouth.copies,[full]);
 assert.equal(validateCase(file([marks],4)).photos.mouth.copies,undefined);
 for(const bad of [{...marks,width:9},{...marks,mirror:'yes'},{...marks,donor:[2,.5]},{...marks,b:marks.a},{...marks,tone:NaN}])assert.throws(()=>validateCase(file([bad])),/invalid/);
 assert.throws(()=>validateCase(file(Array(9).fill(marks))),/invalid/);
});
