import {metalMaterial} from './appearance.mjs?v=0.8';
import {fractureDistance} from './repair.mjs?v=0.8';
import * as THREE from './three.module.js';
import {validateGeometryData} from './model.mjs?v=0.8';
export function geometryFromData(data){
  validateGeometryData(data);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));g.setIndex(data.indices);if(data.normals)g.setAttribute('normal',new THREE.Float32BufferAttribute(data.normals,3));else g.computeVertexNormals();g.computeBoundingBox();return g;
}
export function geometryData(g,includeNormals=false){
  const idx=g.index?Array.from(g.index.array):Array.from({length:g.attributes.position.count},(_,i)=>i);
  return {positions:Array.from(g.attributes.position.array),indices:idx,...(includeNormals&&g.attributes.normal?{normals:Array.from(g.attributes.normal.array)}:{})};
}
export function extractFaces(source,faceIndices){
  const positions=[],indices=[],map=new Map(),p=source.attributes.position,idx=source.index;
  const normal=source.attributes.normal,uv=source.attributes.uv;const normals=[],uvs=[];
  for(const face of faceIndices){for(let corner=0;corner<3;corner++){
    const vi=idx?idx.getX(face*3+corner):face*3+corner;
    if(!map.has(vi)){map.set(vi,positions.length/3);positions.push(p.getX(vi),p.getY(vi),p.getZ(vi));if(normal)normals.push(normal.getX(vi),normal.getY(vi),normal.getZ(vi));if(uv)uvs.push(uv.getX(vi),uv.getY(vi));}indices.push(map.get(vi));
  }}
  if(!indices.length)throw new Error('No surface found at this site. Try another point.');
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);if(normal)g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));else g.computeVertexNormals();if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.computeBoundingBox();return g;
}
export function splitSample(data){
  const base=geometryFromData(data),counts=new Map();
  if(data.faceLabels?.length!==data.indices.length/3)throw new Error('Demo labels do not match the mesh.');
  data.faceLabels.forEach((label,i)=>{if(!counts.has(label))counts.set(label,[]);counts.get(label).push(i);});
  const center=base.boundingBox.getCenter(new THREE.Vector3());
  const parts=new Map();
  for(const [label,faces] of counts){const g=extractFaces(base,faces);g.translate(-center.x,-center.y,-center.z);g.computeBoundingBox();parts.set(label,g);}
  base.dispose();return {parts,center};
}
export function offsetSurface(g,offset=.045){
  const out=g.clone(),p=out.attributes.position;if(!out.attributes.normal)out.computeVertexNormals();const n=out.attributes.normal;
  for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)+n.getX(i)*offset,p.getY(i)+n.getY(i)*offset,p.getZ(i)+n.getZ(i)*offset);
  p.needsUpdate=true;out.computeBoundingBox();return out;
}
export function veneerFromTooth(g,outward,wrap=null){
  const p=g.attributes.position,idx=g.index,a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),n=new THREE.Vector3(),faces=[];
  for(let f=0;f<(idx?idx.count:p.count)/3;f++){
    a.fromBufferAttribute(p,idx?idx.getX(f*3):f*3);b.fromBufferAttribute(p,idx?idx.getX(f*3+1):f*3+1);c.fromBufferAttribute(p,idx?idx.getX(f*3+2):f*3+2);
    n.crossVectors(b.clone().sub(a),c.clone().sub(a)).normalize();if(n.dot(outward)>.35||(wrap&&[a,b,c].some(p=>fractureDistance(p.x,p.y,p.z,wrap)>-.08)))faces.push(f);
  }
  return offsetSurface(extractFaces(g,faces),.08);
}
export function veneerAtPoint(g,point,normal,radius=4.5){
  const p=g.attributes.position,idx=g.index,faces=[],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),mid=new THREE.Vector3(),n=new THREE.Vector3();
  for(let f=0;f<(idx?idx.count:p.count)/3;f++){
    a.fromBufferAttribute(p,idx?idx.getX(f*3):f*3);b.fromBufferAttribute(p,idx?idx.getX(f*3+1):f*3+1);c.fromBufferAttribute(p,idx?idx.getX(f*3+2):f*3+2);mid.copy(a).add(b).add(c).multiplyScalar(1/3);
    n.crossVectors(b.clone().sub(a),c.clone().sub(a)).normalize();if(mid.distanceTo(point)<radius&&Math.abs(n.dot(normal))>.35)faces.push(f);
  }
  return offsetSurface(extractFaces(g,faces),.08);
}
export function centeredGeometry(g){
  g.computeBoundingBox();const center=g.boundingBox.getCenter(new THREE.Vector3());const out=g.clone();out.translate(-center.x,-center.y,-center.z);out.computeBoundingBox();return {geometry:out,center};
}
export function implantBody(cervix,crownDirection){
  const group=new THREE.Group(),mat=metalMaterial(true);
  const core=new THREE.Mesh(new THREE.CylinderGeometry(1.38,.95,9,32),mat);core.position.y=cervix-crownDirection*5.2;group.add(core);
  const points=[];for(let i=0;i<=480;i++){const t=i/480,angle=t*Math.PI*2*8,r=1.43-.15*t;points.push(new THREE.Vector3(Math.cos(angle)*r,cervix-crownDirection*(.8+t*8.4),Math.sin(angle)*r));}
  group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),480,.15,5,false),mat));
  const abutment=new THREE.Mesh(new THREE.CylinderGeometry(1.6,1.3,2,32),mat);abutment.position.y=cervix-crownDirection*.5;group.add(abutment);return group;
}
