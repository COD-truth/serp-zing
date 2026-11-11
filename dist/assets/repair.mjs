import * as THREE from './three.module.js';
import {reshapeCrown,validateCrownDesign} from './crown.mjs';

export function defaultRepairDesign(){return {shape:'natural',fullness:0,length:0};}
export function demoFractureProfile(geometry,cervix,direction,zOffset=0){
  geometry.computeBoundingBox();const b=geometry.boundingBox,tip=direction===1?b.max.y:b.min.y;
  return {cervix,direction,height:Math.max(.1,direction*(tip-cervix)),centerX:(b.max.x+b.min.x)/2,width:Math.max(1,b.max.x-b.min.x),zOffset,blend:.65};
}
export function validateFractureProfile(profile){
  if(!profile||![1,-1].includes(profile.direction))throw new Error('Invalid fracture orientation.');
  for(const key of ['cervix','height','centerX','width','zOffset','blend'])if(!Number.isFinite(profile[key])||Math.abs(profile[key])>10000)throw new Error('Invalid fracture boundary.');
  if(profile.height<.1||profile.height>100||profile.width<.1||profile.width>100||profile.blend<.1||profile.blend>2)throw new Error('Invalid fracture dimensions.');
  return profile;
}
export function fractureDistance(x,y,z,profile){
  const cut=.46+.13*(x-profile.centerX)/profile.width+.025*Math.sin((z+profile.zOffset)*2.7);
  return profile.direction*(y-profile.cervix)-profile.height*cut;
}
export function repairWeights(reference,profile){
  validateFractureProfile(profile);const p=reference.attributes.position,weights=new Float32Array(p.count);
  for(let i=0;i<p.count;i++)weights[i]=THREE.MathUtils.smoothstep(fractureDistance(p.getX(i),p.getY(i),p.getZ(i),profile),0,profile.blend);
  return weights;
}
export function reconstructEdge(reference,profile,buccal,design=defaultRepairDesign()){
  validateCrownDesign(design);const weights=repairWeights(reference,profile),sculpted=reshapeCrown(reference,profile.cervix,profile.direction,buccal,design),result=reference.clone(),p=result.attributes.position,q=sculpted.attributes.position;
  for(let i=0;i<p.count;i++){
    const w=weights[i];if(w===0)continue;
    p.setXYZ(i,p.getX(i)+(q.getX(i)-p.getX(i))*w,p.getY(i)+(q.getY(i)-p.getY(i))*w,p.getZ(i)+(q.getZ(i)-p.getZ(i))*w);
  }
  sculpted.dispose();p.needsUpdate=true;result.setAttribute('repairWeight',new THREE.Float32BufferAttribute(weights,1));result.computeVertexNormals();const normals=result.attributes.normal,referenceNormals=reference.attributes.normal,n=new THREE.Vector3(),originalNormal=new THREE.Vector3();if(referenceNormals)for(let i=0;i<p.count;i++){if(weights[i]===0)normals.setXYZ(i,referenceNormals.getX(i),referenceNormals.getY(i),referenceNormals.getZ(i));else{n.fromBufferAttribute(normals,i);originalNormal.fromBufferAttribute(referenceNormals,i);n.lerp(originalNormal,1-weights[i]).normalize();normals.setXYZ(i,n.x,n.y,n.z);}}normals.needsUpdate=true;result.computeBoundingBox();return result;
}
export function attachRepairWeights(geometry,reference,profile){
  if(geometry.attributes.position.count!==reference.attributes.position.count)throw new Error('Repair topology does not match its reference.');
  geometry.setAttribute('repairWeight',new THREE.Float32BufferAttribute(repairWeights(reference,profile),1));return geometry;
}
export function colorRepairSurface(geometry,enamelColor,repairColor){
  const weights=geometry.attributes.repairWeight;if(!weights)throw new Error('Missing repair surface weights.');
  const colors=new Float32Array(weights.count*3),color=new THREE.Color();
  for(let i=0;i<weights.count;i++){color.copy(enamelColor).lerp(repairColor,weights.getX(i));colors[i*3]=color.r;colors[i*3+1]=color.g;colors[i*3+2]=color.b;}
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));return geometry;
}
export function blendRepairMaterial(material,finish={roughness:.3,clearcoat:.45,clearcoatRoughness:.23}){
  material.vertexColors=true;material.color.set(0xffffff);
  material.onBeforeCompile=shader=>{
    const healthyRoughness=material.roughnessMap?`float enamelRoughness = ${Number(finish.roughness).toFixed(3)};\n#ifdef USE_ROUGHNESSMAP\nenamelRoughness *= texture2D(roughnessMap, vRoughnessMapUv).g;\n#endif\nroughnessFactor = mix(enamelRoughness, roughnessFactor, vRepairWeight);`:`roughnessFactor = mix(${Number(finish.roughness).toFixed(3)}, roughnessFactor, vRepairWeight);`;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float repairWeight;\nvarying float vRepairWeight;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRepairWeight = repairWeight;');
    const transmission=THREE.ShaderChunk.transmission_fragment.replace('material.transmission = transmission;',`material.transmission = mix(${Number(finish.transmission??material.transmission).toFixed(3)}, transmission, vRepairWeight);`).replace('material.thickness = thickness;',`material.thickness = mix(${Number(finish.thickness??material.thickness).toFixed(3)}, thickness, vRepairWeight);`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vRepairWeight;').replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\n${healthyRoughness}`).replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat = mix(${Number(finish.clearcoat).toFixed(3)}, material.clearcoat, vRepairWeight);\nmaterial.clearcoatRoughness = mix(${Number(finish.clearcoatRoughness).toFixed(3)}, material.clearcoatRoughness, vRepairWeight);\n#endif`).replace('#include <transmission_fragment>',transmission);
  };
  material.customProgramCacheKey=()=> 'serp-zing-continuous-edge-repair-v4-'+JSON.stringify(finish);return material;
}
