import * as THREE from './three.module.js';
export const CROWN_SHAPES=['natural','slim','full'];
export const DEMO_CONDITIONS=['intact','broken','missing'];
export function defaultCrownDesign(){return {shape:'natural',fullness:.25,length:.35};}
export function validateCrownDesign(design){
  if(!design||!CROWN_SHAPES.includes(design.shape)||!Number.isFinite(design.fullness)||design.fullness<0||design.fullness>1||!Number.isFinite(design.length)||design.length<-1||design.length>2)throw new Error('Invalid crown contour settings.');
  return design;
}
export function oppositeTooth(fdi){const quadrant=Math.floor(fdi/10);return ({1:2,2:1,3:4,4:3}[quadrant])*10+fdi%10;}
function yaw(direction){return Math.atan2(direction.x,direction.z);}
export function fitReferenceCrown(reference,target,sourceBuccal,targetBuccal,mirror=true){
  reference.computeBoundingBox();target.computeBoundingBox();const sourceCenter=reference.boundingBox.getCenter(new THREE.Vector3()),targetCenter=target.boundingBox.getCenter(new THREE.Vector3());
  const crown=reference.clone();crown.translate(-sourceCenter.x,-sourceCenter.y,-sourceCenter.z);crown.rotateY(-yaw(sourceBuccal));
  const region=target.clone();region.translate(-targetCenter.x,-targetCenter.y,-targetCenter.z);region.rotateY(-yaw(targetBuccal));region.computeBoundingBox();const wanted=region.boundingBox.getSize(new THREE.Vector3());region.dispose();
  if(mirror){crown.scale(-1,1,1);if(crown.index){const idx=crown.index;for(let i=0;i<idx.count;i+=3){const b=idx.getX(i+1);idx.setX(i+1,idx.getX(i+2));idx.setX(i+2,b);}idx.needsUpdate=true;}}
  crown.computeBoundingBox();const current=crown.boundingBox.getSize(new THREE.Vector3());crown.scale(wanted.x/current.x,wanted.y/current.y,wanted.z/current.z);crown.rotateY(yaw(targetBuccal));crown.translate(targetCenter.x,targetCenter.y,targetCenter.z);crown.computeVertexNormals();crown.computeBoundingBox();return crown;
}
export function reshapeCrown(reference,cervix,direction,buccal,design=defaultCrownDesign()){
  validateCrownDesign(design);if(direction!==1&&direction!==-1)throw new Error('Invalid crown direction.');
  const crown=reference.clone(),angle=yaw(buccal);crown.rotateY(-angle);crown.computeBoundingBox();const box=crown.boundingBox,center=box.getCenter(new THREE.Vector3()),tip=direction===1?box.max.y:box.min.y,height=Math.max(.1,direction*(tip-cervix)),p=crown.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),t=THREE.MathUtils.clamp(direction*(y-cervix)/height,0,1),mid=Math.sin(Math.PI*t),shape=design.shape==='slim'?-.14:design.shape==='full'?.12:0;
    // The cervical edge remains anchored. These controls move vertices of the crown itself.
    const width=1+shape*t+design.fullness*.18*mid,depth=1+shape*.55*t+design.fullness*.28*mid;
    p.setXYZ(i,center.x+(x-center.x)*width,y+direction*design.length*t*t*t,center.z+(z-center.z)*depth);
  }
  p.needsUpdate=true;crown.rotateY(angle);crown.computeVertexNormals();crown.computeBoundingBox();return crown;
}
export function damageDemoTooth(original,cervix,direction,condition){
  if(!DEMO_CONDITIONS.includes(condition))throw new Error('Invalid demo tooth condition.');
  if(condition==='missing')return null;
  const damaged=original.clone();if(condition==='intact')return damaged;
  damaged.computeBoundingBox();const b=damaged.boundingBox,tip=direction===1?b.max.y:b.min.y,height=Math.max(.1,direction*(tip-cervix)),center=b.getCenter(new THREE.Vector3()),width=Math.max(1,b.max.x-b.min.x),p=damaged.attributes.position;
  for(let i=0;i<p.count;i++){
    const cut=.46+.13*(p.getX(i)-center.x)/width+.025*Math.sin(p.getZ(i)*2.7),distance=direction*(p.getY(i)-cervix);
    if(distance>height*cut)p.setY(i,cervix+direction*height*cut);
  }
  p.needsUpdate=true;damaged.computeVertexNormals();damaged.computeBoundingBox();return damaged;
}
export function crownPlacement(position,cervix,transform){
  return new THREE.Vector3(position[0]+transform.offsetX,position[1]+transform.offsetY+cervix*(1-transform.height),position[2]+transform.offsetZ);
}
