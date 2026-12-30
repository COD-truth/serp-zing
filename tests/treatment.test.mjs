import test from 'node:test';
import assert from 'node:assert/strict';
import {photoColours,scaleTeeth,restoreTooth,restoreSpan,spanTeeth,SPAN_TEETH,fittedOutline,naturalRatio,UPPER_TEETH} from '../dist/assets/treatment.mjs';
import {validateCase,validatePlan,PLAN_TEETH,SPAN_ORDER,treatmentOptions} from '../dist/assets/photo-core.mjs';

const W=300,H=260,enamel=[226,210,184],gum=[196,112,112];
function scene(paint=()=>null){const data=new Uint8ClampedArray(W*H*4);for(let y=0;y<H;y++)for(let x=0;x<W;x++){let c=y<90?gum:[34,18,20];const u=Math.abs(x-150)/42,v=Math.abs(y-135)/62;if(u**3+v**3<=1)c=paint(x,y)??enamel;data.set([...c,255],(y*W+x)*4);}return {data,width:W,height:H};}
// stand-in for the fictional mouth photo: plain enamel everywhere with a soft vertical light
const library=(()=>{const data=new Uint8ClampedArray(768*1024*4);for(let y=0;y<1024;y++)for(let x=0;x<768;x++)data.set([215,196,165,255],(y*768+x)*4);return {data,width:768,height:1024};})();
const colours={enamel,gum},item={n:11,neck:[150/W,73/H],edge:[150/W,197/H],left:.34,right:.34,kind:'composite',tone:1};
const at=(im,x,y)=>[...im.data.slice((y*W+x)*4,(y*W+x)*4+3)],patchAt=(p,x,y)=>[...p.data.slice(((y-p.y)*p.width+x-p.x)*4,((y-p.y)*p.width+x-p.x)*4+3)],near=(a,b,t)=>a.every((v,i)=>Math.abs(v-b[i])<=t);

test('the enamel and gum colours are read from the photo',()=>{const c=photoColours(scene());assert.ok(c.found&&near(c.enamel,enamel,3)&&near(c.gum,gum,3));});
test('scaling turns yellow deposits into enamel and leaves gum, clean enamel and dark decay alone',()=>{
 const im=scene((x,y)=>y<95?[205,150,70]:Math.hypot(x-150,y-150)<9?[52,34,24]:null),before=im.data.slice(),{image}=scaleTeeth(im,colours,1);
 assert.deepEqual(im.data,before);const p=at(image,150,80);assert.ok(p[2]>at(im,150,80)[2]+40,'the deposit lost its yellow colour');
 for(const [x,y] of [[20,20],[150,125],[150,150],[20,220]])assert.deepEqual(at(image,x,y),at(im,x,y));
});
test('brown tissue touching a dark cavity is left by the scaling until the dentist taps it as tartar',()=>{
 const im=scene((x,y)=>Math.hypot(x-150,y-150)<12?[70,46,28]:Math.hypot(x-150,y-150)<20?[176,128,70]:null),auto=scaleTeeth(im,colours,1).image,tapped=scaleTeeth(im,colours,1,[[150/W,150/H]]).image;
 assert.ok(at(auto,150,150)[0]<90,'cavity still visible');assert.ok(at(tapped,150,150)[0]>150,'the tapped spot is cleaned');
 assert.deepEqual(validatePlan({scaling:.8,teeth:[],spots:[[.5,.5]]}).spots,[[.5,.5]]);assert.throws(()=>validatePlan({scaling:.8,teeth:[],spots:[[2,.5]]}));assert.throws(()=>validatePlan({scaling:.8,teeth:[],keeps:[[2,.5]]}));
});
test('dirt at the neck of a lower tooth goes without a tap, and comes back when the dentist says it is decay',()=>{
 const flip=scene((x,y)=>y<82?[150,96,44]:null),data=new Uint8ClampedArray(flip.data.length);for(let y=0;y<H;y++)data.set(flip.data.subarray((H-1-y)*W*4,(H-y)*W*4),y*W*4);
 const im={data,width:W,height:H},y=H-1-78,clean=scaleTeeth(im,colours,1),kept=scaleTeeth(im,colours,1,[],[[150/W,y/H]]);
 assert.ok(clean.mask[y*W+150]>150&&at(clean.image,150,y)[2]>110,'cleaned: '+at(clean.image,150,y));assert.ok(kept.mask[y*W+150]<30&&at(kept.image,150,y)[2]<70,'brought back');
});
test('a composite fills the decay with matching enamel and keeps the healthy part as photographed',()=>{
 const im=scene((x,y)=>Math.hypot(x-168,y-145)<13?[52,34,24]:null),r=restoreTooth(im,library,item,colours);assert.ok(r.ok);
 assert.ok(near(patchAt(r.patch,168,145),enamel,14),'decay is gone: '+patchAt(r.patch,168,145));assert.deepEqual(patchAt(r.patch,130,110),enamel);
});
test('a crown covers the whole tooth, follows the marks and the brightness, and stays inside its patch',()=>{
 const im=scene(()=>[90,60,40]),r=restoreTooth(im,library,{...item,kind:'crown'},colours),dark=restoreTooth(im,library,{...item,kind:'crown',tone:.8},colours);
 for(const [x,y] of [[150,85],[130,140],[170,180]])assert.ok(near(patchAt(r.patch,x,y),enamel,4));assert.ok(patchAt(dark.patch,150,140)[0]<190);
 const o=fittedOutline({...item,kind:'crown'},W,H).map(([x,y])=>[x*W,y*H]);assert.ok(Math.abs(Math.min(...o.map(p=>p[1]))-73)<1&&Math.abs(Math.max(...o.map(p=>p[1]))-197)<1);
 assert.equal(restoreTooth(im,library,{...item,edge:[150/W,80/H]},colours).ok,false,'marks too close');
 assert.deepEqual(UPPER_TEETH,PLAN_TEETH);for(const n of UPPER_TEETH)assert.ok(naturalRatio(n)>.4&&naturalRatio(n)<1);
});
test('a version 6 case keeps the treatment steps; bad plans are refused',()=>{
 const plan={scaling:.8,teeth:[item]},file=(p,version=6)=>({format:'serp-zing-photo-case',version,photos:{mouth:{image:'data:image/jpeg;base64,/9j/2Q==',edits:[],plan:p}},alias:'',notes:'',fee:null,demo:false,treatment:'crown'});
 assert.deepEqual(validateCase(file(plan)).photos.mouth.plan,validatePlan(plan));assert.equal(validateCase(file(plan,5)).photos.mouth.plan,undefined);
 for(const bad of [{scaling:2,teeth:[]},{scaling:0,teeth:[item,item]},{teeth:[{...item,n:36}]},{teeth:[{...item,kind:'x'}]},{teeth:[{...item,left:9}]},{teeth:[{...item,edge:item.neck}]}])assert.throws(()=>validateCase(file(bad)),/invalid/);
});

const span={from:12,to:22,kind:'bridge',left:[.2,.36],right:[.8,.36],gum:[.5,.33],edge:[.5,.72],tone:1,flange:.2};
test('scaling refuses a view without gum, so a cavity seen from above is never erased',()=>{
 const im=scene((x,y)=>Math.hypot(x-150,y-135)<18?[190,120,50]:null),r=scaleTeeth(im,{enamel,gum:null,found:true},1);
 assert.equal(r.warning,'no-gum');assert.equal(r.changed,0);assert.deepEqual([...r.image.data],[...im.data]);
});
test('a bridge fills the whole span with teeth in order and leaves the rest of the photo alone',()=>{
 const f=spanTeeth(span,W,H);assert.deepEqual(f.teeth.map(t=>t.n),[12,11,21,22]);const x=f.teeth.map(t=>t.neck[0]);assert.ok(x.every((v,i)=>!i||v>x[i-1]));
 const wide=f.teeth.map(t=>(t.left+t.right)*Math.hypot((t.edge[0]-t.neck[0])*W,(t.edge[1]-t.neck[1])*H));assert.ok(wide[1]>wide[0]&&wide[2]>wide[3],'centrals are wider than laterals');
 const im=scene(),before=im.data.slice(),r=restoreSpan(im,library,span,colours);assert.ok(r.ok);assert.deepEqual(im.data,before);
 for(const t of f.teeth){const q=at(r.image,Math.round((t.neck[0]+t.edge[0])/2*W),Math.round((t.neck[1]+t.edge[1])/2*H));assert.ok(near(q,enamel,26),t.n+': '+q);}
 for(const [a,b] of [[5,5],[295,5],[5,255],[295,255],[150,250]])assert.deepEqual(at(r.image,a,b),at(im,a,b));
 assert.equal(restoreSpan(im,library,{...span,right:[.22,.36]},colours).ok,false,'too short');
});
test('a partial denture adds a pink base above the teeth, a bridge does not',()=>{
 const im=scene(),y=Math.round(.27*H),p=restoreSpan(im,library,{...span,kind:'partial',flange:.4},colours).image,b=restoreSpan(im,library,span,colours).image;
 const q=at(p,150,y);assert.notDeepEqual(q,at(im,150,y));assert.ok(q[0]>q[1]*1.3,'pink: '+q);assert.deepEqual(at(b,150,30),at(im,150,30));
});
test('a version 7 case keeps bridges and dentures; bad ones are refused',()=>{
 assert.deepEqual(SPAN_TEETH,SPAN_ORDER);const plan={scaling:.5,teeth:[],spans:[span]};assert.deepEqual(validatePlan(plan).spans,[span]);assert.equal(validatePlan({scaling:0,teeth:[]}).spans,undefined);
 for(const bad of [{...span,from:22,to:12},{...span,to:36},{...span,kind:'implant'},{...span,left:[2,0]},{...span,edge:span.gum},{...span,flange:3}])assert.throws(()=>validatePlan({scaling:0,teeth:[],spans:[bad]}),/invalid/);
 assert.throws(()=>validatePlan({scaling:0,teeth:[],spans:Array(7).fill(span)}),/invalid/);
});

test('the finder lists possible treatments from the marked teeth and never picks one',()=>{
 assert.deepEqual(treatmentOptions({}),[]);
 const o=treatmentOptions({12:'weak',11:'missing',21:'missing',23:'missing'}),by=Object.fromEntries(o.map(x=>[x.id,x]));assert.deepEqual(o.map(x=>x.id),['implant','small','bridge','long','partial','total']);
 assert.deepEqual(by.bridge.pillars,[13,22,24]);assert.deepEqual(by.bridge.replaced,[12,11,21,23]);assert.deepEqual([by.long.from,by.long.to],[15,25]);assert.deepEqual([by.small.from,by.small.to],[22,24]);assert.ok(by.small.notes.includes('part'));
 // implants and a partial denture leave the standing 22 alone
 assert.deepEqual(by.implant.teeth,[12,11,21,23]);assert.deepEqual(by.partial.teeth,[12,11,21,23]);assert.ok(by.total.notes.includes('extract'));
 const free=treatmentOptions({24:'missing',25:'missing',26:'missing'});assert.deepEqual(free.map(x=>x.id),['implant','partial','total']);assert.ok(free[1].notes.includes('freeend'));
 const none=treatmentOptions(Object.fromEntries(SPAN_ORDER.map(n=>[n,'missing'])));assert.deepEqual(none.map(x=>x.id),['implant','total']);assert.ok(!none.at(-1).notes.includes('extract'));
 assert.ok(treatmentOptions({13:'missing',12:'missing',11:'missing',21:'missing'}).find(x=>x.id==='bridge').notes.includes('long'));
 // nothing is planned on teeth that the photo does not show
 const part=treatmentOptions({11:'missing'},[14,13,12,21,22]);assert.deepEqual(part.find(x=>x.id==='total').teeth,[14,13,12,11,21,22]);
 for(const x of o)if(x.kind!=='implant')assert.doesNotThrow(()=>validatePlan({scaling:0,teeth:[],spans:[{...span,from:x.from,to:x.to,kind:x.kind,option:x.id}]}));
});
test('tooth marks and the shown option are kept in the case, bad ones refused',()=>{
 const spans=[{...span,option:'bridge'},{...span,kind:'total',option:'total'}],p=validatePlan({scaling:0,teeth:[],spans,shown:0,status:{12:'weak'}});assert.equal(p.shown,0);assert.deepEqual(p.status,{12:'weak'});
 assert.throws(()=>validatePlan({scaling:0,teeth:[],spans,shown:5}),/invalid/);assert.throws(()=>validatePlan({scaling:0,teeth:[],status:{12:'gold'}}),/invalid/);assert.throws(()=>validatePlan({scaling:0,teeth:[],status:{99:'weak'}}),/invalid/);
});
test('the denture base takes its colour from the gum beside it',()=>{
 const mauve=[190,130,150],im=scene();for(let i=0;i<im.data.length;i+=4)if(im.data[i]===gum[0]&&im.data[i+1]===gum[1]&&im.data[i+2]===gum[2])im.data.set(mauve,i);
 const r=restoreSpan(im,library,{...span,kind:'partial',flange:.3},colours).image,q=at(r,60,Math.round(.31*H));assert.ok(near(q,mauve,22),'base '+q);
});

test('new teeth take the brightness and shade of the patient, and neighbours are not copies',()=>{
 const lum=p=>.299*p[0]+.587*p[1]+.114*p[2],mean=(im,t)=>{let s=0,k=0,b=0;for(let v=.35;v<.75;v+=.05)for(let u=-.2;u<=.2;u+=.05){const x=(t.neck[0]+(t.edge[0]-t.neck[0])*v)*W+u*50,y=(t.neck[1]+(t.edge[1]-t.neck[1])*v)*H,q=at(im,Math.round(x),Math.round(y));s+=lum(q);b+=q[0]-q[2];k++;}return [s/k,b/k];};
 for(const shade of [[240,230,216],[206,186,150]]){const im=scene();for(let i=0;i<im.data.length;i+=4)if(im.data[i]===enamel[0]&&im.data[i+1]===enamel[1])im.data.set(shade,i);
  const c={enamel:shade,gum},r=restoreSpan(im,library,span,c).image,f=spanTeeth(span,W,H);for(const t of f.teeth){const [l,b]=mean(r,t);assert.ok(Math.abs(l-lum(shade))<20,t.n+' brightness '+l+' / '+lum(shade));assert.ok(Math.abs(b-(shade[0]-shade[2]))<22,t.n+' shade '+b);}}
 const f=spanTeeth(span,W,H),[a,b]=[f.teeth[1],f.teeth[2]];assert.notEqual(Math.round(1e5*(a.edge[1]-a.neck[1])),Math.round(1e5*(b.edge[1]-b.neck[1])));
});
