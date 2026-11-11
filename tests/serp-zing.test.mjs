import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../dist/assets/three.module.js';
import {surfaceRelief,enamelOpticalUV,enamelOptics} from '../dist/assets/relief.mjs';
import {createOptics} from '../dist/assets/optics.mjs';
import {createStudioEnvironment} from '../dist/assets/studio-environment.mjs';
import {defaultConsultation,validateConsultation} from '../dist/assets/consultation.mjs?v=0.9';
import {applianceMaterial,tissueMaterial,tissueFinish,enamelMaterial,ENAMEL_FINISH} from '../dist/assets/appearance.mjs';
import {blendRepairMaterial} from '../dist/assets/repair.mjs';

test('surface relief distinguishes concavity from flat and convex anatomy without deforming it',()=>{
 const plane=new THREE.PlaneGeometry(8,8,5,5),sphere=new THREE.SphereGeometry(5,24,16),positions=sphere.attributes.position.array.slice();
 assert.ok(surfaceRelief(plane).every(n=>n===0));assert.ok(surfaceRelief(sphere).every(n=>n<.001));
 const inner=sphere.clone(),normal=inner.attributes.normal;for(let i=0;i<normal.count;i++)normal.setXYZ(i,-normal.getX(i),-normal.getY(i),-normal.getZ(i));normal.needsUpdate=true;
 assert.ok(surfaceRelief(inner).filter(n=>n>.8).length>normal.count*.8);assert.deepEqual(sphere.attributes.position.array,positions);
});
test('relief is stable under rigid placement and uniform scale, and its cache follows changed normals',()=>{
 const a=new THREE.SphereGeometry(5,16,12),n=a.attributes.normal;for(let i=0;i<n.count;i++)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));n.needsUpdate=true;
 const expected=surfaceRelief(a),b=a.clone();b.rotateY(.5);b.scale(2,2,2);b.translate(21,16,-9);const actual=surfaceRelief(b);for(let i=0;i<actual.length;i++)assert.ok(Math.abs(actual[i]-expected[i])<.0001);
 assert.equal(surfaceRelief(a),expected);for(let i=0;i<n.count;i++)n.setXYZ(i,-n.getX(i),-n.getY(i),-n.getZ(i));n.needsUpdate=true;assert.notEqual(surfaceRelief(a),expected);assert.ok(surfaceRelief(a).every(v=>v<.001));
});
test('incisal optics use a separate UV channel and keep original UVs and positions intact',()=>{
 for(const direction of [-1,1]){const g=new THREE.BoxGeometry(4,10,3),positions=g.attributes.position.array.slice(),original=g.attributes.uv.array.slice();enamelOpticalUV(g,-5*direction,direction);for(let i=0;i<g.attributes.position.count;i++)assert.equal(g.attributes.uv1.getY(i),g.attributes.position.getY(i)*direction>0?1:0);assert.deepEqual(g.attributes.uv.array,original);assert.deepEqual(g.attributes.position.array,positions);}
 const texture=enamelOptics(),data=texture.image.data,last=data.length-4;assert.equal(texture.channel,1);assert.ok(texture.userData.shared);assert.ok(data[last]>data[0]);assert.ok(data[last+1]<data[1]);assert.equal(texture,enamelOptics());
});
test('shadow camera fits translated scan bounds and quality respects device texture limits',()=>{
 const scene=new THREE.Scene(),renderer={shadowMap:{},capabilities:{maxTextureSize:2048},setPixelRatio(v){this.ratio=v;}},o=createOptics(scene,renderer),mesh=new THREE.Mesh(new THREE.BoxGeometry(75,30,60));mesh.position.set(200,50,-70);scene.add(mesh);o.fit(mesh);
 const camera=o.lights[0].shadow.camera,box=new THREE.Box3().setFromObject(mesh);camera.updateMatrixWorld();
 for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){const p=new THREE.Vector3(x,y,z).project(camera);assert.ok(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1);}
 assert.ok(camera.near>0&&camera.far>camera.near);o.apply('studio',1,'ultra');assert.equal(o.state.quality,'ultra');assert.equal(o.lights[0].shadow.mapSize.x,2048);assert.equal(renderer.shadowMap.enabled,true);o.apply('clinical',1,'balanced');assert.equal(renderer.shadowMap.enabled,false);o.apply('clinical',1,'fine');assert.equal(renderer.shadowMap.enabled,true);
});
test('original procedural environment has disposable softboxes and no external image dependency',()=>{
 const room=createStudioEnvironment(),panels=room.children.filter(o=>o.isMesh);assert.equal(panels.length,4);let disposed=0;for(const p of panels){p.geometry.addEventListener('dispose',()=>disposed++);p.material.addEventListener('dispose',()=>disposed++);assert.equal(p.material.map,null);assert.ok(p.material.color.r>0);}room.userData.dispose();assert.equal(disposed,8);
});
test('legacy consultation notes gain blank detailed fields rather than invented instructions',()=>{
 const old=defaultConsultation();for(const key of ['goals','uncertainties','rationale','steps'])delete old[key];const expanded=validateConsultation(old);for(const key of ['goals','uncertainties','rationale','steps'])assert.equal(expanded[key],'');assert.throws(()=>validateConsultation({...expanded,steps:'x'.repeat(4001)}));
});
test('resin bases have a smoother finish than tissue and sheen changes preserve their material role',()=>{
 const gum=tissueMaterial('#c4847e'),base=applianceMaterial('#c4847e'),flex=applianceMaterial('#c4847e',true);assert.ok(base.bumpScale<gum.bumpScale);assert.ok(flex.transmission>base.transmission);assert.ok(base.roughness<gum.roughness);const before=base.roughness;tissueFinish(base,1);assert.ok(base.roughness<before);assert.ok(base.userData.appliance);assert.equal(flex.userData.flexible,true);
});
test('repair shader blends intact optical properties before applying the shared incisal maps',()=>{
 const material=blendRepairMaterial(enamelMaterial({transmission:.025,thickness:.7}),ENAMEL_FINISH),shader={vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};material.onBeforeCompile(shader);assert.ok(shader.fragmentShader.includes('material.transmission = mix(0.065, transmission, vRepairWeight)'));assert.ok(shader.fragmentShader.includes('material.thickness = mix(0.800, thickness, vRepairWeight)'));assert.ok(shader.fragmentShader.includes('texture2D( thicknessMap, vThicknessMapUv ).g'));assert.ok(shader.fragmentShader.includes('texture2D( transmissionMap, vTransmissionMapUv ).r'));assert.equal(material.transmissionMap.channel,1);
});
