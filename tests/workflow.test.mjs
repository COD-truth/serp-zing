import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../dist/assets/three.module.js';
import {splitSample,offsetSurface,veneerFromTooth,veneerAtPoint,geometryFromData,geometryData,centeredGeometry,implantBody} from '../dist/assets/geometry.mjs';
import {UPPER,LOWER,MATERIALS,defaultTransform,buildPlan,validatePlan,validateGeometryData,unitFactor} from '../dist/assets/model.mjs';
import {parseLocalScan,validateFiles,scanKey,MAX_BYTES} from '../dist/assets/scan.mjs';
import {defaultCrownDesign,oppositeTooth,fitReferenceCrown,reshapeCrown,damageDemoTooth,crownPlacement} from '../dist/assets/crown.mjs';
import {defaultRepairDesign,demoFractureProfile,fractureDistance,reconstructEdge,repairWeights,colorRepairSurface,attachRepairWeights,blendRepairMaterial} from '../dist/assets/repair.mjs';
const load=async arch=>JSON.parse(await readFile(new URL('../dist/assets/'+arch+'-scan.json',import.meta.url),'utf8'));
const samples={upper:await load('upper'),lower:await load('lower')};
const fakeFile=(name,text)=>({name,size:Buffer.byteLength(text),text:async()=>text,arrayBuffer:async()=>new TextEncoder().encode(text).buffer});
const triangle='ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0 255 0 0\n5 0 0 0 255 0\n0 5 0 0 0 255\n3 0 1 2\n';
test('both samples contain valid measured mm geometry and nonempty tooth masks',()=>{
  for(const [arch,data]of Object.entries(samples)){validateGeometryData(data);assert.equal(data.metadata.units,'mm');assert.equal(data.metadata.license,'CC BY 4.0');assert.equal(data.faceLabels.length,data.indices.length/3);const {parts}=splitSample(data);assert.ok(parts.has(0));const expected=arch==='upper'?UPPER:LOWER.filter(f=>![38,48].includes(f));assert.equal(parts.size,expected.length+1);for(const fdi of expected){assert.ok(parts.has(fdi),'missing '+fdi);assert.ok(parts.get(fdi).index.count>1000);assert.ok(data.landmarks[fdi].faceCount>0);}parts.forEach(g=>g.dispose());}
});
test('crown/veneer reuse anatomical surfaces for every demo tooth',()=>{
  for(const data of Object.values(samples)){const {parts}=splitSample(data);for(const [fdi,g]of parts){if(!fdi)continue;const crown=offsetSurface(g,.05);assert.equal(crown.index.count,g.index.count);assert.ok(crown.attributes.position.array.every(Number.isFinite));const veneer=veneerFromTooth(g,new THREE.Vector3(...data.landmarks[fdi].buccalDirection));assert.ok(veneer.index.count>100);assert.ok(veneer.index.count<crown.index.count);const centered=centeredGeometry(crown);assert.ok(centered.geometry.boundingBox.getCenter(new THREE.Vector3()).length()<1e-5);assert.ok(Math.abs(data.landmarks[fdi].cervixY-data.landmarks[fdi].center[1])<15);crown.dispose();veneer.dispose();centered.geometry.dispose();}parts.forEach(g=>g.dispose());}
});
test('veneer around an imported surface point yields only a local shell',()=>{
  const {parts}=splitSample(samples.upper),g=parts.get(11);const p=g.attributes.position,n=g.attributes.normal;let best=0;for(let i=1;i<p.count;i++)if(p.getZ(i)>p.getZ(best))best=i;const patch=veneerAtPoint(g,new THREE.Vector3().fromBufferAttribute(p,best),new THREE.Vector3().fromBufferAttribute(n,best),4.5);assert.ok(patch.index.count>0&&patch.index.count<g.index.count);parts.forEach(g=>g.dispose());patch.dispose();
});
test('implant screw extends toward gingiva for upper and lower crowns',()=>{
  for(const direction of [-1,1]){const screw=implantBody(0,direction),box=new THREE.Box3().setFromObject(screw);assert.ok(box.getSize(new THREE.Vector3()).y>9);if(direction===-1)assert.ok(box.max.y>9);else assert.ok(box.min.y<-9);screw.traverse(o=>{if(o.geometry)assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));});}
});
test('STL, OBJ and colored PLY imports preserve triangulated geometry',async()=>{
  const stl='solid test\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 5 0 0\nvertex 0 5 0\nendloop\nendfacet\nendsolid test';
  for(const file of [fakeFile('scan.stl',stl),fakeFile('scan.obj','v 0 0 0\nv 5 0 0\nv 0 5 0\nf 1 2 3\n'),fakeFile('scan.ply',triangle)]){const result=await parseLocalScan([file]);assert.equal(result.faces,1);assert.equal(result.meshes.length,1);assert.ok(result.meshes[0].geometry.attributes.normal);assert.equal(result.hasColor,file.name.endsWith('.ply'));if(result.hasColor)assert.equal(result.meshes[0].material.color.getHex(),0xffffff,'captured color must not be multiplied by a grey tint');result.disposeUrls();}
});
test('binary GLB import produces an embedded mesh without network resources',async()=>{
  globalThis.ProgressEvent??=class{};
  const json={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1}]}],buffers:[{byteLength:44}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:6}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[5,5,0]},{bufferView:1,componentType:5123,count:3,type:'SCALAR'}]};
  const raw=new TextEncoder().encode(JSON.stringify(json)),padded=Math.ceil(raw.length/4)*4,total=12+8+padded+8+44,buf=new ArrayBuffer(total),view=new DataView(buf);view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,total,true);view.setUint32(12,padded,true);view.setUint32(16,0x4e4f534a,true);new Uint8Array(buf,20,padded).fill(32);new Uint8Array(buf,20,raw.length).set(raw);const offset=20+padded;view.setUint32(offset,44,true);view.setUint32(offset+4,0x004e4942,true);new Float32Array(buf,offset+8,9).set([0,0,0,5,0,0,0,5,0]);new Uint16Array(buf,offset+8+36,3).set([0,1,2]);
  const result=await parseLocalScan([{name:'scan.glb',size:total,arrayBuffer:async()=>buf}]);assert.equal(result.faces,1);assert.ok(result.meshes[0].geometry.attributes.normal);
});
test('unsupported, oversized, point cloud and invalid scans are rejected',async()=>{
  assert.throws(()=>validateFiles([]));assert.throws(()=>validateFiles([fakeFile('foo.png','x')]));assert.throws(()=>validateFiles([{name:'scan.stl',size:MAX_BYTES+1}]));assert.throws(()=>validateFiles([fakeFile('a.obj','a'),fakeFile('b.obj','b')]));
  await assert.rejects(parseLocalScan([fakeFile('empty.obj','# no scan')]));const points=triangle.replace('element face 1\nproperty list uchar int vertex_indices\n','').replace('3 0 1 2\n','');await assert.rejects(parseLocalScan([fakeFile('cloud.ply',points)]),/point cloud/);
  assert.throws(()=>validateGeometryData({positions:[0,0,0,1,0,0,NaN,1,0],indices:[0,1,2]}));assert.throws(()=>validateGeometryData({positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,99]}));
});
test('scan hashes include companion files and are insensitive to selection order',async()=>{
  const a=fakeFile('scan.obj','a'),b=fakeFile('texture.png','b');assert.equal(await scanKey([a,b]),await scanKey([b,a]));assert.notEqual(await scanKey([a,b]),await scanKey([a,fakeFile('texture.png','changed')]));
});
test('missing OBJ textures reject before any external resource can be requested',async()=>{
  const obj=fakeFile('scan.obj','mtllib scan.mtl\nv 0 0 0\nv 5 0 0\nv 0 5 0\nusemtl enamel\nf 1 2 3\n'),mtl=fakeFile('scan.mtl','newmtl enamel\nmap_Kd https://example.com/tooth.jpg\n');
  await assert.rejects(parseLocalScan([obj,mtl]),/Missing local texture tooth.jpg/);
});
test('plan roundtrip preserves geometry/transforms and rejects wrong scans or unsafe values',()=>{
  const scan={key:'demo:upper:v1',name:'demo',kind:'sample'},geometry={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2]},r={fdi:11,type:'crown',shade:'A1',material:'ceramic',position:[0,0,0],cervix:1,crownDirection:-1,geometry,transform:defaultTransform()};r.transform.width=1.1;
  const plan=buildPlan(scan,[r],[0,0,0,1],'#c4847e',.35),parsed=JSON.parse(JSON.stringify(plan));assert.deepEqual(validatePlan(parsed,scan).restorations[0],r);assert.throws(()=>validatePlan(parsed,{key:'other'}),/same scan/);
  for(const alter of [p=>p.restorations[0].transform.width=999,p=>p.restorations[0].geometry.indices=[0,1,99],p=>p.restorations.push({...r}),p=>p.orientation=[0,0,0,0],p=>p.restorations[0].type='unsafe']){const copy=structuredClone(plan);alter(copy);assert.throws(()=>validatePlan(copy,scan));}
});
test('geometry serialization and unit conversion preserve scale',()=>{const data={positions:[0,0,0,5,0,0,0,5,0],indices:[0,1,2]};assert.deepEqual(geometryData(geometryFromData(data)),data);assert.equal(unitFactor('mm',60),1);assert.equal(unitFactor('cm',6),10);assert.equal(unitFactor('m',.06),1000);assert.equal(unitFactor('visual',7),10);});
test('replacement crown restores missing height from independent reference anatomy for all demo sites',()=>{
  for(const sample of Object.values(samples)){const {parts,center}=splitSample(sample);for(const [fdi,original]of parts){if(!fdi)continue;const donorFDI=oppositeTooth(fdi),ref=parts.get(donorFDI),landmark=sample.landmarks[fdi],donor=sample.landmarks[donorFDI],direction=landmark.occlusalDirection[1],cervix=landmark.cervixY-center.y,buccal=new THREE.Vector3(...landmark.buccalDirection);
      const before=damageDemoTooth(original,cervix,direction,'broken'),fitted=fitReferenceCrown(ref,original,new THREE.Vector3(...donor.buccalDirection),buccal),after=reshapeCrown(fitted,cervix,direction,buccal);
      assert.ok(after.attributes.position.array.every(Number.isFinite));assert.ok(after.boundingBox.getSize(new THREE.Vector3()).y>before.boundingBox.getSize(new THREE.Vector3()).y*1.4,'reconstruction must regain anatomy '+fdi);
      assert.equal(after.attributes.position.count,ref.attributes.position.count,'reference mesh must drive the reconstruction');assert.ok(after.boundingBox.getCenter(new THREE.Vector3()).distanceTo(original.boundingBox.getCenter(new THREE.Vector3()))<1);
      before.dispose();fitted.dispose();after.dispose();}parts.forEach(g=>g.dispose());}
});
test('crown convexity, shape and edge controls move vertices independently of material',()=>{
  const {parts,center}=splitSample(samples.upper),original=parts.get(11),cervix=samples.upper.landmarks[11].cervixY-center.y,buccal=new THREE.Vector3(...samples.upper.landmarks[11].buccalDirection),base=reshapeCrown(original,cervix,-1,buccal,{shape:'natural',fullness:0,length:0}),full=reshapeCrown(original,cervix,-1,buccal,{shape:'full',fullness:1,length:1.5}),slim=reshapeCrown(original,cervix,-1,buccal,{shape:'slim',fullness:0,length:0});
  const size=g=>g.boundingBox.getSize(new THREE.Vector3());assert.ok(size(full).x>size(base).x*1.05);assert.ok(size(full).y>size(base).y+1);assert.ok(size(slim).x<size(base).x);assert.notDeepEqual(geometryData(full).positions,geometryData(base).positions);const basePositions=geometryData(base).positions;assert.ok(geometryData(original).positions.every((n,i)=>Math.abs(n-basePositions[i])<1e-5));
  parts.forEach(g=>g.dispose());base.dispose();full.dispose();slim.dispose();
});
test('demo damage is reversible and never modifies original scan geometry',()=>{
  const {parts,center}=splitSample(samples.lower),g=parts.get(31),original=geometryData(g),cervix=samples.lower.landmarks[31].cervixY-center.y,damaged=damageDemoTooth(g,cervix,1,'broken'),intact=damageDemoTooth(g,cervix,1,'intact');assert.deepEqual(geometryData(g),original);assert.notDeepEqual(geometryData(damaged).positions,original.positions);assert.deepEqual(geometryData(intact),original);assert.equal(damageDemoTooth(g,cervix,1,'missing'),null);parts.forEach(g=>g.dispose());damaged.dispose();intact.dispose();
});
test('height changes keep the cervical reference position anchored',()=>{
  for(const cervix of [-5,5]){const t=defaultTransform();t.height=1.3;const origin=[4,3,2],placement=crownPlacement(origin,cervix,t);assert.ok(Math.abs(placement.y+cervix*t.height-(origin[1]+cervix))<1e-8);}
});
test('new contour designs and damaged-tooth conditions survive plan export/reopen; legacy plans remain valid',()=>{
  const scan={key:'demo:upper:v1',kind:'sample',name:'demo'},g={positions:[0,0,0,1,0,0,0,1,0],indices:[0,1,2]},r={fdi:11,type:'crown',shade:'A1',material:'ceramic',position:[0,0,0],cervix:1,crownDirection:-1,geometry:g,referenceGeometry:g,design:defaultCrownDesign(),buccal:[0,0,1],transform:defaultTransform()};const plan=buildPlan(scan,[r],[0,0,0,1],'#c4847e',.35,{11:'broken'}),parsed=JSON.parse(JSON.stringify(plan));validatePlan(parsed,scan);assert.deepEqual(parsed.restorations[0].design,r.design);assert.equal(parsed.demoConditions[11],'broken');
  for(const alter of [p=>p.restorations[0].design.fullness=5,p=>p.restorations[0].referenceGeometry.indices=[0,1,99],p=>p.demoConditions[11]='unsupported']){const copy=structuredClone(plan);alter(copy);assert.throws(()=>validatePlan(copy,scan));}
  const legacy=structuredClone(plan);delete legacy.demoConditions;delete legacy.restorations[0].design;delete legacy.restorations[0].referenceGeometry;delete legacy.restorations[0].buccal;assert.equal(validatePlan(legacy,scan),legacy);
});
test('edge reconstruction completes the surface and preserves every healthy vertex across all demo teeth',()=>{
  for(const sample of Object.values(samples)){const {parts,center}=splitSample(sample);for(const [fdi,original]of parts){if(!fdi)continue;const landmark=sample.landmarks[fdi],direction=landmark.occlusalDirection[1],cervix=landmark.cervixY-center.y,profile=demoFractureProfile(original,cervix,direction),broken=damageDemoTooth(original,cervix,direction,'broken'),repaired=reconstructEdge(original,profile,new THREE.Vector3(...landmark.buccalDirection));const source=original.attributes.position,p=repaired.attributes.position,before=broken.attributes.position,weights=repaired.attributes.repairWeight;let healthy=0,added=0;
    assert.deepEqual(Array.from(repaired.index.array),Array.from(original.index.array),'no disconnected cap or new seam boundary');
    for(let i=0;i<p.count;i++){if(weights.getX(i)===0){healthy++;assert.equal(p.getX(i),source.getX(i));assert.equal(p.getY(i),source.getY(i));assert.equal(p.getZ(i),source.getZ(i));const a=repaired.attributes.normal,b=original.attributes.normal;assert.equal(a.getX(i),b.getX(i));assert.equal(a.getY(i),b.getY(i));assert.equal(a.getZ(i),b.getZ(i));}else if(Math.abs(p.getY(i)-before.getY(i))>.3)added++;}
    assert.ok(healthy>20&&added>20,'healthy body and completed edge required '+fdi);assert.ok(repaired.boundingBox.getSize(new THREE.Vector3()).y>broken.boundingBox.getSize(new THREE.Vector3()).y*1.4);assert.ok(p.array.every(Number.isFinite));broken.dispose();repaired.dispose();}parts.forEach(g=>g.dispose());}
});
test('edge sculpting changes only the missing region and keeps the fracture interface fixed',()=>{
  const {parts,center}=splitSample(samples.upper),g=parts.get(11),profile=demoFractureProfile(g,samples.upper.landmarks[11].cervixY-center.y,-1),changed=reconstructEdge(g,profile,new THREE.Vector3(...samples.upper.landmarks[11].buccalDirection),{shape:'full',fullness:1,length:1.5}),p=changed.attributes.position,source=g.attributes.position,weights=changed.attributes.repairWeight;let moved=0;
  for(let i=0;i<p.count;i++){const distance=Math.hypot(p.getX(i)-source.getX(i),p.getY(i)-source.getY(i),p.getZ(i)-source.getZ(i));if(weights.getX(i)===0)assert.equal(distance,0);if(distance>.2)moved++;}assert.ok(moved>100);parts.forEach(g=>g.dispose());changed.dispose();
});
test('fracture boundary remains identical after moving geometry into restoration-local coordinates',()=>{
  const {parts,center}=splitSample(samples.upper),g=parts.get(11),world=demoFractureProfile(g,samples.upper.landmarks[11].cervixY-center.y,-1),local=centeredGeometry(g),profile=demoFractureProfile(local.geometry,world.cervix-local.center.y,-1,local.center.z),a=g.attributes.position,b=local.geometry.attributes.position;
  for(let i=0;i<a.count;i++)assert.ok(Math.abs(fractureDistance(a.getX(i),a.getY(i),a.getZ(i),world)-fractureDistance(b.getX(i),b.getY(i),b.getZ(i),profile))<1e-4);parts.forEach(g=>g.dispose());local.geometry.dispose();
});
test('shade/finish blending never recolors healthy vertices or changes completed geometry',()=>{
  const {parts,center}=splitSample(samples.upper),g=parts.get(11),profile=demoFractureProfile(g,samples.upper.landmarks[11].cervixY-center.y,-1),repaired=reconstructEdge(g,profile,new THREE.Vector3(...samples.upper.landmarks[11].buccalDirection)),positions=Array.from(repaired.attributes.position.array),enamel=new THREE.Color(0xe4d7bd),white=new THREE.Color(0xf7f4e9);
  colorRepairSurface(repaired,enamel,enamel);const color=repaired.attributes.color;for(let i=0;i<color.count;i++)assert.ok(Math.abs(color.getX(i)-enamel.r)<1e-6&&Math.abs(color.getY(i)-enamel.g)<1e-6&&Math.abs(color.getZ(i)-enamel.b)<1e-6);
  colorRepairSurface(repaired,enamel,white);const w=repaired.attributes.repairWeight,c=repaired.attributes.color;let gradient=0,different=0;for(let i=0;i<w.count;i++){if(w.getX(i)===0)assert.ok(Math.abs(c.getX(i)-enamel.r)<1e-6);if(w.getX(i)>0&&w.getX(i)<1)gradient++;if(w.getX(i)>.9&&Math.abs(c.getX(i)-enamel.r)>.03)different++;}assert.ok(gradient>10&&different>100);assert.deepEqual(Array.from(repaired.attributes.position.array),positions);
  for(const settings of Object.values(MATERIALS)){const mat=blendRepairMaterial(new THREE.MeshPhysicalMaterial(settings)),shader={vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};mat.onBeforeCompile(shader);assert.ok(shader.vertexShader.includes('vRepairWeight = repairWeight;'));assert.ok(shader.fragmentShader.includes('roughnessFactor = mix(0.3'));assert.ok(shader.fragmentShader.includes('material.clearcoat = mix(0.45'));assert.equal(mat.vertexColors,true);mat.dispose();}
  parts.forEach(g=>g.dispose());repaired.dispose();
});
test('repair plans reopen with matching topology and reject patient mode, displaced teeth and missing fracture metadata',()=>{
  const {parts,center}=splitSample(samples.upper),source=centeredGeometry(parts.get(11)),cervix=samples.upper.landmarks[11].cervixY-center.y-source.center.y,fracture=demoFractureProfile(source.geometry,cervix,-1,source.center.z),r={fdi:11,type:'repair',shade:'A1',material:'composite',position:source.center.toArray(),cervix,crownDirection:-1,geometry:geometryData(source.geometry),referenceGeometry:geometryData(source.geometry),design:defaultRepairDesign(),buccal:[0,0,1],transform:defaultTransform(),fracture,matchShade:true},scan={key:'demo:upper:v1',kind:'sample',name:'demo'},plan=buildPlan(scan,[r],[0,0,0,1],'#c4847e',.35,{11:'broken'}),copy=JSON.parse(JSON.stringify(plan));validatePlan(copy,scan);const reopened=geometryFromData(copy.restorations[0].geometry);attachRepairWeights(reopened,source.geometry,copy.restorations[0].fracture);assert.deepEqual(Array.from(reopened.attributes.repairWeight.array),Array.from(repairWeights(source.geometry,fracture)));
  for(const alter of [p=>delete p.restorations[0].fracture,p=>p.restorations[0].transform.offsetY=1,p=>p.demoConditions[11]='missing',p=>p.restorations[0].geometry.indices[0]=999999,p=>p.restorations[0].fracture.height=-1]){const bad=structuredClone(plan);alter(bad);assert.throws(()=>validatePlan(bad,scan));}assert.throws(()=>validatePlan(copy,{...scan,kind:'local'}));parts.forEach(g=>g.dispose());source.geometry.dispose();reopened.dispose();
});
test('surface normals survive serialization and invalid normals are rejected',()=>{
  const {parts}=splitSample(samples.upper),source=parts.get(11),data=geometryData(source,true),reopened=geometryFromData(data);assert.deepEqual(Array.from(reopened.attributes.normal.array),Array.from(source.attributes.normal.array));const corrupted={...data,normals:[Infinity]};assert.throws(()=>geometryFromData(corrupted));source.dispose();reopened.dispose();
});
