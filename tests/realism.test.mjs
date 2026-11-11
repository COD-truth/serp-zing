import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/assets/three.module.js';
import {surfaceMaps,enamelMaterial,tissueMaterial,metalMaterial,paintEnamel,paintTissue} from '../dist/assets/appearance.mjs';
import {createOptics,LIGHT_PRESETS} from '../dist/assets/optics.mjs';
import {drapeBase} from '../dist/assets/tissue-drape.mjs';
import {defaultConsultation,validateConsultation,consultationKey,reviewCurrent} from '../dist/assets/consultation.mjs?v=0.9';
import {defaultPlanning} from '../dist/assets/planning.mjs?v=0.8';
import {buildPlan,validatePlan} from '../dist/assets/model.mjs?v=0.8';
test('consultation starts with no invented clinical findings and rejects malformed or oversized notes',()=>{
 const c=defaultConsultation();assert.equal(c.stage,'discussion');for(const k of ['findings','assessment','care','followUp'])assert.equal(c[k],'');assert.equal(c.reviewed,false);assert.deepEqual(validateConsultation(c),c);
 for(const change of [{visitDate:'2026-02-30'},{visitDate:'bad'},{stage:'diagnosed'},{findings:25},{findings:'x'.repeat(4001)},{clinician:'x'.repeat(121)},{reviewed:'yes'},{reviewKey:'x'.repeat(65)}])assert.throws(()=>validateConsultation({...c,...change}));
});
test('notes roundtrip in optional version-1 plans while old plans still open and invalid notes block import',()=>{
 const scan={key:'test',kind:'local',name:'test'},c={...defaultConsultation(),patientAlias:'DEMO',findings:'Entered by clinician.'},p=buildPlan(scan,[],[0,0,0,1],'#c4847e',.35,{},defaultPlanning(),c);
 assert.deepEqual(validatePlan(JSON.parse(JSON.stringify(p)),scan).consultation,c);const old={...p};delete old.consultation;assert.equal(validatePlan(old,scan),old);assert.throws(()=>validatePlan({...p,consultation:{...c,visitDate:'2026-02-30'}},scan));
});
test('review becomes stale after notes, fees, shade or geometry change and ignores local record IDs',()=>{
 const S={consultation:defaultConsultation(),planning:defaultPlanning(),scan:{key:'test'},conditions:{},restorations:[{id:'1',type:'crown',shade:'A1',geometry:{positions:[1,2,3]}}],gumColor:'#c4847e',gumGloss:.35};
 S.consultation.reviewed=true;S.consultation.reviewKey=consultationKey(S);assert.equal(reviewCurrent(S),true);S.restorations[0].id='2';assert.equal(reviewCurrent(S),true);
 for(const fn of [()=>S.consultation.findings='Changed',()=>S.planning.fees.repair++,()=>S.restorations[0].shade='A2',()=>S.restorations[0].geometry.positions[0]++]){S.consultation.reviewKey=consultationKey(S);fn();assert.equal(reviewCurrent(S),false);}
});
test('natural materials have distinct shared bump and roughness maps without moving the source anatomy',()=>{
 const g=new THREE.SphereGeometry(5,16,12),positions=Array.from(g.attributes.position.array);paintEnamel(g,new THREE.Color('#e4d7bd'),-5,1);assert.deepEqual(Array.from(g.attributes.position.array),positions);paintTissue(g);assert.deepEqual(Array.from(g.attributes.position.array),positions);assert.ok(g.attributes.color.array.every(Number.isFinite));
 const a=enamelMaterial(),b=enamelMaterial(),gum=tissueMaterial('#c4847e'),flex=tissueMaterial('#c4847e',true),metal=metalMaterial();assert.equal(a.bumpMap,b.bumpMap);assert.notEqual(a.bumpMap,a.roughnessMap);assert.notEqual(a.bumpMap,gum.bumpMap);assert.ok(flex.transmission>gum.transmission);assert.equal(metal.metalness,.88);assert.ok(metal.roughnessMap);assert.equal(surfaceMaps().bump.image.width,256);
});
test('enamel variation is stable under translation into restoration-local coordinates',()=>{
 const a=new THREE.SphereGeometry(5,16,12),b=a.clone();b.translate(20,15,-18);paintEnamel(a,new THREE.Color('#e4d7bd'),-5,1);paintEnamel(b,new THREE.Color('#e4d7bd'),10,1);for(let i=0;i<a.attributes.color.count*3;i++)assert.ok(Math.abs(a.attributes.color.array[i]-b.attributes.color.array[i])<1e-6);
});
test('clinical, studio and detail lighting apply bounded exposure and a performance preset',()=>{
 const scene=new THREE.Scene(),renderer={shadowMap:{},setPixelRatio(v){this.ratio=v;}},o=createOptics(scene,renderer);assert.equal(o.lights.length,3);assert.ok(o.lights[0].castShadow);assert.equal(o.lights[0].shadow.mapSize.x,2048);
 for(const key of Object.keys(LIGHT_PRESETS)){o.apply(key,1,'fine');assert.equal(renderer.shadowMap.enabled,true);assert.equal(o.lights[0].intensity,LIGHT_PRESETS[key].key);}o.apply('bad',50,'balanced');assert.equal(o.state.preset,'clinical');assert.equal(o.state.exposure,1.3);assert.equal(renderer.shadowMap.enabled,false);
});
test('sample tissue refinement is bounded and never changes replacement teeth or clasp geometry',()=>{
 const gum=new THREE.PlaneGeometry(10,10,10,10);gum.rotateX(-Math.PI/2);const base=new THREE.PlaneGeometry(4,4,4,4);base.rotateX(-Math.PI/2);base.translate(0,1.3,0);
 const tooth=base.clone(),clasp=base.clone(),before=Array.from(base.attributes.position.array),fixed=Array.from(tooth.attributes.position.array);drapeBase([{role:'base',geometry:base},{role:'tooth',geometry:tooth},{role:'flexible',fdi:11,geometry:clasp}],gum,1);
 assert.deepEqual(Array.from(tooth.attributes.position.array),fixed);assert.deepEqual(Array.from(clasp.attributes.position.array),fixed);assert.notDeepEqual(Array.from(base.attributes.position.array),before);for(let i=0;i<before.length;i++)assert.ok(Math.abs(base.attributes.position.array[i]-before[i])<.771);assert.ok(base.attributes.normal.array.every(Number.isFinite));
});
