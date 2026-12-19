import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {fitPhoto,imagePoint,polygonArea,validMask,validateEdit,validateCase,validateRepair,tintPixels,SCAN_LIBRARY} from '../dist/assets/photo-core.mjs';
const mask=[[.32,.42],[.52,.42],[.53,.52],[.33,.51]];
const edit={mode:'shape',shade:'A2',amount:.8,source:[.5,.48],points:mask};
const example={format:'serp-zing-photo-case',version:1,photos:{face:{image:'data:image/jpeg;base64,/9j/2Q==',edits:[edit]},mouth:null},treatment:'composite',alias:'P-001',notes:'À vérifier au fauteuil.',fee:35000,demo:false};
test('photo coordinate conversion stays stable through enlargement, zoom, and panning',()=>{
 for(const [W,H,zoom,pan]of [[1024,540,1,[0,0]],[1400,900,3,[.6,-.7]],[360,640,2.5,[-1,1]]]){const r=fitPhoto(768,1024,W,H,zoom,pan),q=imagePoint(r.x+r.width*.42,r.y+r.height*.57,r);assert.ok(Math.abs(q[0]-.42)<1e-12);assert.ok(Math.abs(q[1]-.57)<1e-12);assert.ok(Math.abs(r.width/r.height-.75)<1e-12);}
});
test('hand traces reject repeated vertices, crossings, out-of-image or microscopic masks',()=>{
 assert.ok(validMask(mask));assert.ok(polygonArea(mask)>.01);
 for(const points of [[[.1,.1],[.8,.8],[.1,.7],[.8,.1]],[[.3,.4],[.3,.4],[.5,.4],[.5,.6]],[[0,0],[.001,0],[0,.001]],[[.2,.2],[1.1,.3],[.4,.6]],[[NaN,.1],[.3,.4],[.5,.6]]])assert.equal(validMask(points),false);
});
test('enamel shade adjustment preserves alpha, non-edited strength and brightness ordering',()=>{
 const initial=new Uint8ClampedArray([172,156,126,255,226,215,190,255,14,21,25,0]),zero=initial.slice(),bright=initial.slice(),dark=initial.slice();
 tintPixels(zero,'B1',0);assert.deepEqual(zero,initial);tintPixels(bright,'B1',.9);tintPixels(dark,'A3',.9);assert.ok(bright[0]>dark[0]);assert.ok(bright[4]>bright[0]);assert.equal(bright[3],255);assert.deepEqual(bright.slice(8),initial.slice(8));
});
test('local cases round-trip both view metadata and edits, and reject URLs or unsupported records',()=>{
 const result=validateCase(JSON.parse(JSON.stringify(example)));assert.deepEqual(result,example);result.photos.face.edits[0].points[0][0]=.7;assert.equal(example.photos.face.edits[0].points[0][0],.32);
 for(const data of [{...example,fee:-1},{...example,fee:2.5},{...example,version:99},{...example,treatment:'made-up'},{...example,notes:'x'.repeat(2001)},{...example,photos:{}},{...example,photos:{face:{image:'https://example.test/photo.jpg',edits:[]}}},{...example,photos:{face:{image:'data:image/svg+xml;base64,PHN2Zz4=',edits:[]}}}])assert.throws(()=>validateCase(data));
 assert.throws(()=>validateEdit({...edit,source:[-1,1]}));assert.throws(()=>validateEdit({...edit,shade:'__proto__'}));
});
test('gallery entries match the three original licensed mesh files and have real thumbnails',async()=>{
 assert.deepEqual(SCAN_LIBRARY.map(m=>m.id),['upper','lower','bridge']);for(const m of SCAN_LIBRARY){const mesh=JSON.parse(await readFile(new URL('../dist/assets/'+m.id+'-scan.json',import.meta.url)));assert.equal(mesh.indices.length/3,m.triangles);assert.equal(mesh.metadata.license,'CC BY 4.0');assert.equal(mesh.metadata.sourceUrl,m.source);assert.ok((await stat(new URL('../dist/assets/model-'+m.id+'.webp',import.meta.url))).size>5000);}
});

test('photo prosthesis pose uses the photo aspect ratio and rejects invalid placements',async()=>{
 const {validatePhotoAppliance,photoAppliancePose}=await import('../dist/assets/photo-prosthesis.mjs');
 const p={type:'bridge',arch:'lower',angle:'front',shade:'A2',a:[.2,.4],b:[.4,.5],scale:1,height:1,rotation:0,opacity:.96};
 const a=validatePhotoAppliance(p),pose=photoAppliancePose(a,1000,500);
 assert.ok(Math.abs(pose.x-300)<1e-7);assert.equal(pose.y,225);assert.ok(Math.abs(pose.width-Math.hypot(200,50))<1e-7);
 assert.throws(()=>validatePhotoAppliance({...p,a:p.b}),/invalid-photo-appliance/);
 assert.throws(()=>validatePhotoAppliance({...p,type:'__proto__'}),/invalid-photo-appliance/);
 assert.throws(()=>validatePhotoAppliance({...p,opacity:NaN}),/invalid-photo-appliance/);
 const file={format:'serp-zing-photo-case',version:3,photos:{mouth:{image:'data:image/jpeg;base64,/9j/2Q==',edits:[],prosthesis:a}},alias:'',notes:'',fee:null,demo:false,treatment:'bridge'};
 assert.deepEqual(validateCase(JSON.parse(JSON.stringify(file))).photos.mouth.prosthesis,a);
 assert.equal(validateCase({...file,version:2}).photos.mouth.prosthesis,undefined);
});


test('mesh projection anchors a bridge through the two cervical support points',async()=>{
 const {bridgeGuidePositions,meshProjection}=await import('../dist/assets/photo-mesh-sprites.mjs');
 const {PHOTO_MESH_META}=await import('../dist/assets/photo-models/meta.mjs');
 for(const key of ['crown-upper-front','crown-front','veneer-front']){
  const m=PHOTO_MESH_META[key],p=meshProjection(m,key.startsWith('veneer')?'veneer':'crown','front');
  assert.ok(p.y>=m.h*.7&&p.y<m.h,`${key} has an anchor on the visible crown`);
 }
 const meta=PHOTO_MESH_META['bridge-front'],p=meshProjection(meta,'bridge','front');
 assert.equal(meta.marks.length,3);
 const [a,,b]=meta.marks.map(x=>x.neck);
 assert.ok(Math.abs(p.x-(a[0]+b[0])/2)<1e-7);assert.ok(Math.abs(p.y-(a[1]+b[1])/2)<1e-7);
 assert.ok(Math.abs(p.span-Math.hypot(b[0]-a[0],b[1]-a[1]))<1e-7);
 assert.ok(p.span>0&&p.span<meta.w);assert.notEqual(meshProjection(meta,'bridge','front','center').y,p.y);
 const {photoAppliancePose,validatePhotoAppliance}=await import('../dist/assets/photo-prosthesis.mjs');
 const current={type:'bridge',arch:'upper',shade:'A2',angle:'front',a:[.3,.4],b:[.7,.4],scale:1,height:1,rotation:0,opacity:.96,anchor:'gum',offset:6};
 assert.deepEqual(validatePhotoAppliance(current),current);
 assert.throws(()=>validatePhotoAppliance({...current,offset:40}),/invalid-photo-appliance/);
 for(const arch of ['upper','lower']){
  const model={...current,arch,a:[.2,.31],b:[.6,.44],offset:0,height:1.3},pose=photoAppliancePose(model,1000,600);
  const anchors=bridgeGuidePositions(model,pose);
  for(const [i,xy] of [[0,model.a],[2,model.b]])assert.ok(Math.hypot(anchors[i][0]-1000*xy[0],anchors[i][1]-600*xy[1])<1e-7);
 }
});

test('a version 4 case keeps the two repair marks, and rejects marks that cannot be a tooth',()=>{
 const photo=repair=>({image:'data:image/jpeg;base64,/9j/2Q==',edits:[],repair});
 const file=repair=>({format:'serp-zing-photo-case',version:4,photos:{mouth:photo(repair)},alias:'',notes:'',fee:null,demo:false,treatment:'composite'});
 const marks={a:[.528,.388],b:[.665,.388]};
 assert.deepEqual(validateCase(file(marks)).photos.mouth.repair,marks);
 assert.equal(validateCase(file(null)).photos.mouth.repair,undefined);
 assert.equal(validateCase({...file(marks),version:3}).photos.mouth.repair,undefined,'older files never carry a repair');
 for(const bad of [{a:[.5,.5],b:[.5,.5]},{a:[.5,.5],b:[.505,.5]},{a:[1.2,.5],b:[.6,.5]},{a:[.5,.5]},{a:'x',b:[.6,.5]},{a:[NaN,.5],b:[.6,.5]}])assert.throws(()=>validateCase(file(bad)),/invalid/);
 assert.throws(()=>validateRepair(null));
 const copy=validateRepair(marks);copy.a[0]=0;assert.equal(marks.a[0],.528,'the validated marks are a copy');
});

test('a version 4 case keeps the three taps of a by-hand repair, and rejects taps that cannot outline a corner',()=>{
 const photo=repair=>({image:'data:image/jpeg;base64,/9j/2Q==',edits:[],repair});
 const file=repair=>({format:'serp-zing-photo-case',version:4,photos:{mouth:photo(repair)},alias:'',notes:'',fee:null,demo:false,treatment:'composite'});
 const taps={edge:{p:[.531,.52],tip:[.5617,.5322],q:[.596,.537]}};
 assert.deepEqual(validateCase(file(taps)).photos.mouth.repair,taps);
 assert.deepEqual(validateRepair(taps),taps);
 for(const bad of [{edge:{p:[.5,.5],tip:[.51,.52],q:[.5,.5]}},{edge:{p:[.5,.5],tip:[.51,.52],q:[.502,.5]}},{edge:{p:[1.2,.5],tip:[.5,.52],q:[.6,.5]}},{edge:{p:[.5,.5],q:[.6,.5]}},{edge:{p:[.5,.5],tip:'x',q:[.6,.5]}},{edge:null}])assert.throws(()=>validateCase(file(bad)),/invalid/);
 const copy=validateRepair(taps);copy.edge.p[0]=0;assert.equal(taps.edge.p[0],.531,'the validated taps are a copy');
});
