import * as THREE from './three.module.js';
export const LIGHT_PRESETS={clinical:{key:2.3,fill:.64,rim:1.05,ambient:.35,exposure:.95},studio:{key:2.5,fill:.48,rim:1.35,ambient:.29,exposure:.92},detail:{key:2.7,fill:.86,rim:.7,ambient:.36,exposure:.99}};
export function createOptics(scene,renderer){
 const ambient=new THREE.HemisphereLight(0xf5f7ff,0x293a47,.45);scene.add(ambient);const lights=[];
 for(const [pos,color]of [[[45,65,90],0xffeee0],[[-70,10,65],0xd3e6fa],[[25,45,-70],0xf5fbff]]){const light=new THREE.DirectionalLight(color,1);light.position.set(...pos);scene.add(light);lights.push(light);}
 const key=lights[0];key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-85,right:85,top:85,bottom:-85,near:.5,far:300});key.shadow.camera.updateProjectionMatrix();key.shadow.bias=-.00015;key.shadow.normalBias=.035;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 const state={preset:'clinical',exposure:1,quality:'fine'},directions=lights.map(light=>light.position.clone().normalize());
 function apply(preset=state.preset,exposure=state.exposure,quality=state.quality){const p=LIGHT_PRESETS[preset]??LIGHT_PRESETS.clinical;Object.assign(state,{preset:LIGHT_PRESETS[preset]?preset:'clinical',exposure:THREE.MathUtils.clamp(Number(exposure)||1,.7,1.3),quality:['balanced','ultra'].includes(quality)?quality:'fine'});ambient.intensity=p.ambient;lights[0].intensity=p.key;lights[1].intensity=p.fill;lights[2].intensity=p.rim;renderer.toneMappingExposure=p.exposure*state.exposure;renderer.shadowMap.enabled=state.quality!=='balanced';renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio??1,state.quality==='ultra'?2.5:state.quality==='fine'?2:1.25));const size=Math.min(renderer.capabilities?.maxTextureSize??4096,state.quality==='ultra'?4096:2048);if(key.shadow.mapSize.x!==size){key.shadow.map?.dispose();key.shadow.map=null;key.shadow.mapSize.set(size,size);renderer.shadowMap.needsUpdate=true;}return state;}
 function fit(root){
  root.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(root);if(box.isEmpty())return;
  const sphere=box.getBoundingSphere(new THREE.Sphere()),distance=Math.max(90,sphere.radius*3);
  lights.forEach((light,i)=>{light.position.copy(sphere.center).addScaledVector(directions[i],distance);light.target.position.copy(sphere.center);light.updateMatrixWorld();light.target.updateMatrixWorld();});
  const camera=key.shadow.camera;camera.position.copy(key.position);camera.lookAt(key.target.position);camera.updateMatrixWorld();
  const bounds=box.clone().applyMatrix4(camera.matrixWorldInverse),pad=Math.max(2,sphere.radius*.08);
  Object.assign(camera,{left:bounds.min.x-pad,right:bounds.max.x+pad,bottom:bounds.min.y-pad,top:bounds.max.y+pad,near:Math.max(.1,-bounds.max.z-pad),far:Math.max(10,-bounds.min.z+pad)});camera.updateProjectionMatrix();
 }
 apply();return {apply,fit,state,lights,ambient};
}
