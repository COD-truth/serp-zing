import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as THREE from '../dist/assets/three.module.js';
import {validateGeometryData,buildPlan,validatePlan,defaultTransform} from '../dist/assets/model.mjs';
import {geometryData,splitSample} from '../dist/assets/geometry.mjs';
import {prepareCaseTemplates,caseDefaults} from '../dist/assets/case.mjs';
import {buildProsthesis,planSpan,defaultProsthesisOptions} from '../dist/assets/prosthesis.mjs';
import {ridgeSurface} from '../dist/assets/bridge-ridge.mjs';
const data=JSON.parse(await readFile(new URL('../dist/assets/bridge-scan.json',import.meta.url),'utf8'));
test('new source is an independently licensed IOS with a real46 gap and author FDI masks',()=>{
  validateGeometryData(data);assert.equal(data.faceLabels.length,data.indices.length/3);assert.equal(data.indices.length/3,155904);assert.equal(data.positions.length/3,77954);assert.equal(data.metadata.license,'CC BY 4.0');assert.equal(data.metadata.sourceUrl,'https://zenodo.org/records/15608906');assert.equal(data.metadata.sourceSTLSha256,'f0e99e848355cea4829542dd067a06499a212ab186d34a78fe41b3678f0591d5');assert.ok(!data.faceLabels.includes(46));assert.ok(!data.faceLabels.includes(38));for(const fdi of [45,47,36])assert.ok(data.faceLabels.filter(f=>f===fdi).length>3000);assert.deepEqual(data.bridgeCase.targets,[46]);assert.deepEqual(data.bridgeCase.supports,[47,45]);assert.deepEqual(data.bridgeCase.templates[46].sourceTeeth,[36]);assert.ok(data.bridgeCase.gapWidthMm>5&&data.bridgeCase.gapWidthMm<14);
  const r=data.metadata.sourceToDisplayRotation,m=new THREE.Matrix3().set(...r.flat());assert.ok(Math.abs(m.determinant()-1)<1e-8,'Source scan must not be mirrored');
});
test('missing tooth reference is separate from the scan and has a complete basal surface',()=>{
  const raw=splitSample(data);assert.equal(raw.parts.has(46),false);const originals=new Map([...raw.parts].map(([f,g])=>[f,Array.from(g.attributes.position.array)]));const p=prepareCaseTemplates(data,raw);assert.ok(p.parts.has(46));for(const [f,positions]of originals)assert.deepEqual(Array.from(p.parts.get(f).attributes.position.array),positions);const template=p.parts.get(46),edges=new Map(),idx=template.index;for(let i=0;i<idx.count;i+=3)for(let j=0;j<3;j++){const a=idx.getX(i+j),b=idx.getX(i+(j+1)%3),key=a<b?a+','+b:b+','+a;edges.set(key,(edges.get(key)??0)+1);}assert.ok([...edges.values()].every(n=>n===2));assert.ok(template.attributes.normal.array.every(Number.isFinite));p.parts.forEach(g=>g.dispose());
});
test('new bridge follows scan support geometry and all components reopen on its own scan identity',()=>{
  const ctx={...prepareCaseTemplates(data,splitSample(data)),arch:'lower',landmarks:data.landmarks},b=buildProsthesis('bridge',[46],ctx),parts=b.parts.map(p=>({...p,geometry:geometryData(p.geometry,true)}));assert.deepEqual(b.sites,[47,46,45]);assert.equal(parts.length,5);for(const p of b.parts.filter(p=>p.role==='retainer'))assert.deepEqual(Array.from(p.geometry.attributes.position.array),Array.from(ctx.parts.get(p.fdi).attributes.position.array));
  const r={type:'bridge',fdi:46,arch:'lower',source:'sample',available:[...ctx.parts.keys()].filter(Boolean),targets:b.targets,supports:b.supports,sites:b.sites,parts,options:defaultProsthesisOptions(),alignment:new THREE.Matrix4().toArray(),geometry:parts[0].geometry,position:[0,0,0],cervix:0,crownDirection:1,transform:defaultTransform(),shade:'A1',material:'ceramic'},scan={key:'demo:bridge:'+data.metadata.sourceCommit,name:'Poseidon',kind:'sample',data},defaults=caseDefaults(data),plan=buildPlan(scan,[r],[0,0,0,1],'#c4847e',.35,defaults.conditions);assert.deepEqual(validatePlan(JSON.parse(JSON.stringify(plan)),scan),plan);assert.throws(()=>validatePlan(plan,{...scan,key:'demo:lower:typodont'}),/same scan/);const bad=structuredClone(plan);bad.demoConditions[46]='intact';assert.throws(()=>validatePlan(bad,scan),/missing teeth/);ctx.parts.forEach(g=>g.dispose());b.parts.forEach(p=>p.geometry.dispose());
});
test('bridge cannot skip an unavailable adjacent support in the tooth map',()=>{
  const available=[48,47,46,45,44,43,42,41,31,32,33,34,35,36,37];assert.throws(()=>planSpan('bridge',[45],available.filter(f=>f!==46),'lower'));assert.throws(()=>planSpan('bridge',[47],available.filter(f=>f!==48),'lower'));assert.deepEqual(planSpan('bridge',[46],available,'lower').supports,[47,45]);
});
test('hygienic option keeps a visible sanitary-pontic gap; tongue-side space and supports remain',()=>{
 const c=prepareCaseTemplates(data,splitSample(data)),gum=c.parts.get(0),reference=c.parts.get(46),before=geometryData(reference,true);
 const built=buildProsthesis('bridge',[46],{...c,arch:'lower',landmarks:data.landmarks,gum,ridgeTargets:[46]},{...defaultProsthesisOptions(),pontic:'hygienic'}),pontic=built.parts.find(p=>p.role==='tooth').geometry;
 const l=data.landmarks[46],center=new THREE.Vector3(...l.center).sub(c.center),front=new THREE.Vector3(...l.buccalDirection).setY(0).normalize(),side=new THREE.Vector3(-front.z,0,front.x);
 const tissue=ridgeSurface(gum,1),oldBase=ridgeSurface(reference,-1),newBase=ridgeSurface(pontic,-1);
 for(const [cheek,across]of [[1,0],[2,0],[2,1],[3,0],[3.5,0]]){
  const {x,z}=center.clone().addScaledVector(front,cheek).addScaledVector(side,across),old=oldBase(x,z)-tissue(x,z),gap=newBase(x,z)-tissue(x,z);
  assert.ok(old>1.6&&gap>=.6&&gap<1.1,`visible gap ${old.toFixed(2)} → ${gap.toFixed(2)}`);
 }
 const flank=center.clone().addScaledVector(front,2).addScaledVector(side,-1),flankGum=tissue(flank.x,flank.z);
 assert.ok(newBase(flank.x,flank.z)-flankGum<(oldBase(flank.x,flank.z)-flankGum)*.55);
 let measured=0,min=Infinity;
 for(let cheek=-4;cheek<5.5;cheek+=.2)for(let across=-4.3;across<4.4;across+=.2){
  const {x,z}=center.clone().addScaledVector(front,cheek).addScaledVector(side,across),gap=newBase(x,z)-tissue(x,z);
  if(Number.isFinite(gap)){measured++;min=Math.min(min,gap);}
 }
 assert.ok(measured>1500&&min>=.6,`smallest sampled clearance: ${min.toFixed(2)}`);
 const tongue=center.clone().addScaledVector(front,-2);
 assert.ok(Math.abs(newBase(tongue.x,tongue.z)-oldBase(tongue.x,tongue.z))<.001);
 for(let i=1;i<before.positions.length;i+=3)if(before.positions[i]>3.3)assert.equal(pontic.attributes.position.array[i],before.positions[i]);
 for(const part of built.parts.filter(p=>p.role==='retainer'))assert.deepEqual(geometryData(part.geometry),geometryData(c.parts.get(part.fdi)));
 assert.deepEqual(geometryData(reference,true),before);assert.equal(pontic.attributes.position.count,pontic.attributes.normal.count);
 validateGeometryData(geometryData(pontic,true));
 c.parts.forEach(g=>g.dispose());built.parts.forEach(p=>p.geometry.dispose());
});

test('default pontic is a modified ridge-lap: it sits on the cheek-side tissue and never penetrates it',()=>{
 const c=prepareCaseTemplates(data,splitSample(data)),gum=c.parts.get(0);
 const built=buildProsthesis('bridge',[46],{...c,arch:'lower',landmarks:data.landmarks,gum,ridgeTargets:[46]}),pontic=built.parts.find(p=>p.role==='tooth').geometry;
 const l=data.landmarks[46],center=new THREE.Vector3(...l.center).sub(c.center),front=new THREE.Vector3(...l.buccalDirection).setY(0).normalize();
 const tissue=ridgeSurface(gum,1),newBase=ridgeSurface(pontic,-1);let n=0,worst=0,low=Infinity;
 for(let cheek=1;cheek<=4;cheek+=.5){const {x,z}=center.clone().addScaledVector(front,cheek),gap=newBase(x,z)-tissue(x,z);if(Number.isFinite(gap)){n++;worst=Math.max(worst,gap);low=Math.min(low,gap);}}
 assert.ok(n>=5,'enough contact samples');assert.ok(worst<.45,'cheek-side underside seated, worst gap '+worst.toFixed(2));assert.ok(low>=-.01,'no penetration, lowest '+low.toFixed(3));
 assert.throws(()=>buildProsthesis('bridge',[46],{...c,arch:'lower',landmarks:data.landmarks,gum,ridgeTargets:[46]},{...defaultProsthesisOptions(),pontic:'floating'}));
});
