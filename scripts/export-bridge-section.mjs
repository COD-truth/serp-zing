// Cross-section intersects the same meshes displayed in the bridge demo.
import {readFileSync,writeFileSync} from 'node:fs';
import * as THREE from '../dist/assets/three.module.js';
import {splitSample} from '../dist/assets/geometry.mjs';
import {prepareCaseTemplates} from '../dist/assets/case.mjs';
import {buildProsthesis} from '../dist/assets/prosthesis.mjs';
import {ridgeSurface} from '../dist/assets/bridge-ridge.mjs';

const data=JSON.parse(readFileSync(new URL('../dist/assets/bridge-scan.json',import.meta.url)));
const ctx=prepareCaseTemplates(data,splitSample(data)),fd=46,l=data.landmarks[fd];
const center=new THREE.Vector3(...l.center).sub(ctx.center),out=new THREE.Vector3(...l.buccalDirection).setY(0).normalize();
const gum=ctx.parts.get(0),built=buildProsthesis('bridge',[fd],{...ctx,arch:'lower',landmarks:data.landmarks,gum,ridgeTargets:[fd]});
const ceramic=built.parts.find(p=>p.fdi===fd).geometry;
const px=(x)=>384+51*x,py=(y)=>239-32*y,fmt=v=>v.toFixed(2);
function section(g){
 const p=g.attributes.position,idx=g.index,edges=[];
 const point=i=>{const x=p.getX(i)-center.x,z=p.getZ(i)-center.z;return [x*out.x+z*out.z,p.getY(i),z*out.x-x*out.z];};
 for(let i=0;i<idx.count;i+=3){
  const tri=[0,1,2].map(k=>point(idx.getX(i+k))),hits=[];
  for(let j=0;j<3;j++){
   const a=tri[j],b=tri[(j+1)%3];if((a[2]>0)===(b[2]>0))continue;
   const k=a[2]/(a[2]-b[2]);hits.push([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]);
  }
  if(hits.length===2)edges.push('M'+fmt(px(hits[0][0]))+' '+fmt(py(hits[0][1]))+'L'+fmt(px(hits[1][0]))+' '+fmt(py(hits[1][1])));
 }
 return edges.join('');
}
const ridge=ridgeSurface(gum,1),base=ridgeSurface(ceramic,-1);
const d=2.3,q=center.clone().addScaledVector(out,d),lo=py(ridge(q.x,q.z)),hi=py(base(q.x,q.z)),x=px(d);
const drawing=`<svg xmlns="http://www.w3.org/2000/svg" width="768" height="390" viewBox="0 0 768 390">
<rect width="768" height="390" fill="#102735"/>
<defs><clipPath id="section"><rect x="34" y="20" width="700" height="342" rx="12"/></clipPath><pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M0 34V0H34" fill="none" stroke="#294653" stroke-width="1"/></pattern></defs>
<rect x="34" y="20" width="700" height="342" rx="12" fill="url(#grid)"/>
<g clip-path="url(#section)" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="${section(gum)}" stroke="#ef9fa2" stroke-width="4"/>
<path d="${section(ceramic)}" stroke="#fff3d4" stroke-width="4"/>
<path d="M${fmt(x-11)} ${fmt(hi)}h22 M${fmt(x-11)} ${fmt(lo)}h22 M${fmt(x)} ${fmt(hi+2)}V${fmt(lo-2)}" stroke="#71e2d7" stroke-width="3"/>
<circle cx="${fmt(x)}" cy="${fmt((lo+hi)/2)}" r="24" stroke="#71e2d7" stroke-width="1.7" opacity=".75"/>
</g>
</svg>`;
writeFileSync(process.argv[2],drawing);
