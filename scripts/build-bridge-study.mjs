// A deliberately labelled teaching model derived from the licensed 000099 scan.
// The source scan stays untouched. Cervical contours and gingiva below are
// illustrative reconstructions, not patient-specific fit or captured tissue.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import * as THREE from '../dist/assets/three.module.js';
import {splitSample,geometryData} from '../dist/assets/geometry.mjs';
import {prepareCaseTemplates} from '../dist/assets/case.mjs';
import {ridgeSurface,shapePonticRidge} from '../dist/assets/bridge-ridge.mjs';
const root=new URL('../',import.meta.url),data=JSON.parse(readFileSync(new URL('dist/assets/bridge-scan.json',root)));
const ctx=prepareCaseTemplates(data,splitSample(data)),N=96,R=32;
const v=a=>new THREE.Vector3(...a),center=f=>v(data.landmarks[f].center).sub(ctx.center);
const geometry=(positions,indices)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();return g;};
const neck=f=>data.landmarks[f].cervixY-ctx.center.y;
function crown(f){
 const source=ctx.parts.get(f),p=source.attributes.position,c=center(f),top=ridgeSurface(source,1),radii=new Float64Array(N),limit=neck(f)+1.9;
 for(let i=0;i<p.count;i++){
  if(p.getY(i)<limit)continue;
  const dx=p.getX(i)-c.x,dz=p.getZ(i)-c.z,a=(Math.atan2(dz,dx)+Math.PI*2)%(Math.PI*2),k=Math.round(a*N/(Math.PI*2))%N;
  radii[k]=Math.max(radii[k],Math.hypot(dx,dz));
 }
 for(let pass=0;pass<7;pass++){
  const old=radii.slice();for(let j=0;j<N;j++)radii[j]=(old[j]*2+old[(j+N-1)%N]+old[(j+1)%N])/4;
 }
 const nearest=(x,z)=>{let dist=Infinity,y=limit;for(let i=0;i<p.count;i++){const d=(p.getX(i)-x)**2+(p.getZ(i)-z)**2;if(d<dist){dist=d;y=p.getY(i);}}return y;};
 const height=(x,z)=>top(x,z)??nearest(x,z);
 const positions=[c.x,height(c.x,c.z),c.z],indices=[],rings=[];
 for(let k=1;k<=R;k++){
  const q=k/R,ring=[];for(let j=0;j<N;j++){
   const a=j/N*Math.PI*2,r=radii[j]*.97*q,x=c.x+Math.cos(a)*r,z=c.z+Math.sin(a)*r;
   ring.push(positions.length/3);positions.push(x,height(x,z),z);
  }rings.push(ring);
 }
 // Keep the scanned occlusal relief; regularize only the cervical skirt.
 const outer=rings.at(-1),outerY=outer.map(i=>positions[i*3+1]);
 for(let k=1;k<=10;k++){
  const t=k/10,ring=[];for(let j=0;j<N;j++){
   const a=j/N*Math.PI*2,r=radii[j]*.97*(1-.17*t+.025*Math.sin(t*Math.PI)),y=outerY[j]*(1-t)+(neck(f)+.48)*t;
   ring.push(positions.length/3);positions.push(c.x+Math.cos(a)*r,y,c.z+Math.sin(a)*r);
  }rings.push(ring);
 }
 for(let j=0;j<N;j++)indices.push(0,rings[0][(j+1)%N],rings[0][j]);
 for(let k=1;k<rings.length;k++)for(let j=0;j<N;j++){const a=rings[k-1][j],b=rings[k-1][(j+1)%N],c=rings[k][j],d=rings[k][(j+1)%N];indices.push(a,b,c,b,d,c);}
 const last=rings.at(-1),base=positions.length/3;positions.push(c.x,neck(f)+.48,c.z);for(let j=0;j<N;j++)indices.push(last[j],last[(j+1)%N],base);
 const g=geometry(positions,indices),neighbors=Array.from({length:positions.length/3},()=>new Set());
 for(let i=0;i<indices.length;i+=3){const [a,b,c]=indices.slice(i,i+3);neighbors[a].add(b).add(c);neighbors[b].add(a).add(c);neighbors[c].add(a).add(b);}
 const attr=g.attributes.position,initial=Float32Array.from(attr.array);
 for(let pass=0;pass<10;pass++){
  const current=Float32Array.from(attr.array),factor=pass%2?-.29:.28;
  for(let i=0;i<attr.count;i++){
   const weight=Math.max(0,Math.min(1,(neck(f)+3.8-initial[i*3+1])/2.6));
   if(!weight||i>=rings.at(-1)[0])continue;
   const avg=[0,0,0];for(const j of neighbors[i])for(let k=0;k<3;k++)avg[k]+=current[j*3+k]/neighbors[i].size;
   for(let k=0;k<3;k++)attr.array[i*3+k]=current[i*3+k]+(avg[k]-current[i*3+k])*factor*weight;
  }
 }g.computeVertexNormals();
 return {role:'tooth',fdi:f,cervix:neck(f),...geometryData(g,true)};
}
const guides=[44,45,46,47].map(f=>center(f)),first=guides[0].clone(),last=guides.at(-1).clone();
first.addScaledVector(guides[0].clone().sub(guides[1]).normalize(),6.5);last.addScaledVector(guides.at(-1).clone().sub(guides.at(-2)).normalize(),6.8);
const points=[first,...guides,last];points.forEach(p=>p.y=0);
const curve=new THREE.CatmullRomCurve3(points,false,'centripetal');
function tissue(){
 const positions=[],indices=[],U=180,V=64;
 for(let i=0;i<=U;i++){
  const s=i/U,c=curve.getPoint(s),t=curve.getTangent(s),n=new THREE.Vector3(-t.z,0,t.x).normalize();
  const taper=Math.pow(Math.sin(Math.PI*s),.14),radius=6.3*taper;
  // Rounded trim ends, a smooth crestal surface and subtle interproximal papillae.
  let papilla=0;for(const [a,b]of [[44,45],[45,46],[46,47]]){const mid=center(a).lerp(center(b),.5);papilla+=.8*Math.exp(-((c.x-mid.x)**2+(c.z-mid.z)**2)/2.4);}
  let baseline=0,total=0;for(const f of [44,45,46,47]){const p=center(f),w=Math.exp(-((p.x-c.x)**2+(p.z-c.z)**2)/22);baseline+=w*(neck(f)-.125);total+=w;}baseline/=Math.max(total,1e-10);
  for(let j=0;j<V;j++){
   const a=j/V*Math.PI*2,sn=Math.sin(a),cos=Math.cos(a),offset=radius*cos;
   const y=-2.55+baseline+(3.75*Math.sign(sn)*Math.pow(Math.abs(sn),.55)+papilla*Math.max(0,sn)**2)*taper;
   positions.push(c.x+n.x*offset,y,c.z+n.z*offset);
  }
 }
 for(let i=0;i<U;i++)for(let j=0;j<V;j++){const a=i*V+j,b=i*V+(j+1)%V,c=(i+1)*V+j,d=(i+1)*V+(j+1)%V;indices.push(a,c,b,b,c,d);}
 return {role:'tissue',...geometryData(geometry(positions,indices),true)};
}
const gum=tissue(),gumGeometry=geometry(gum.positions,gum.indices),gumTop=ridgeSurface(gumGeometry,1);
const teeth=[44,45,46,47].map(crown);
// Broad, rounded pontic underside follows this teaching ridge with a small
// visual separation. This value is not a clinical clearance prescription.
function refineBase(g){
 for(let pass=0;pass<3;pass++){
  const p=g.attributes.position,values=Array.from(p.array),triangles=[],edges=new Map();
  const half=(a,b)=>{
   if(Math.max(p.getY(a),p.getY(b))>2.25||Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b))<.55)return -1;
   const key=Math.min(a,b)+','+Math.max(a,b);if(edges.has(key))return edges.get(key);
   const index=values.length/3;edges.set(key,index);for(let k=0;k<3;k++)values.push((p.array[a*3+k]+p.array[b*3+k])/2);return index;
  };
  for(let i=0;i<g.index.count;i+=3){
   let a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2),ab=half(a,b),bc=half(b,c),ca=half(c,a);
   const n=(ab>=0)+(bc>=0)+(ca>=0),rotate=()=>{[a,b,c]=[b,c,a];[ab,bc,ca]=[bc,ca,ab];};
   if(n===0)triangles.push(a,b,c);
   else if(n===3)triangles.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);
   else if(n===1){while(ab<0)rotate();triangles.push(a,ab,c,ab,b,c);}
   else{while(ca>=0)rotate();triangles.push(ab,b,bc,a,ab,c,ab,bc,c);}
  }g=geometry(values,triangles);
 }return g;
}
const pontic=teeth.find(p=>p.fdi===46),pc=center(46),p=refineBase(geometry(pontic.positions,pontic.indices));let pos=p.attributes.position;
// measure the visible gap under the pontic before/after shaping (mm)
const gapStats=()=>{let sum=0,n=0,max=0;for(let i=0;i<pos.count;i++)if(pos.getY(i)<neck(46)+2.0){const y=gumTop(pos.getX(i),pos.getZ(i));if(y!==undefined){const d=pos.getY(i)-y;if(d<2.5){sum+=d;n++;max=Math.max(max,d);}}}return {mean:+(sum/n).toFixed(2),max:+max.toFixed(2),n};};
console.log('pontic gap before',JSON.stringify(gapStats()));
// same ridge-lap fit as the live studio: the pontic underside is pressed onto the teaching ridge
shapePonticRidge(p,gumGeometry,center(46),v(data.landmarks[46].buccalDirection).normalize(),neck(46),1,'ridge');
pos=p.attributes.position;
for(let pass=0;pass<2;pass++)for(let i=0;i<pos.count;i++){const y=gumTop(pos.getX(i),pos.getZ(i));if(y!==undefined&&pos.getY(i)<y+.12)pos.setY(i,y+.12);}
pos.needsUpdate=true;console.log('pontic gap after',JSON.stringify(gapStats()));
p.computeVertexNormals();Object.assign(pontic,geometryData(p,true));
const connectors=[];
for(const [a,b]of [[47,46],[46,45]]){
 const x=center(a),y=center(b);x.y=3.35;y.y=3.35;
 const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3([x,x.clone().lerp(y,.5),y]),30,.87,16,false);
 connectors.push({role:'connector',between:[a,b],...geometryData(g,true)});
}
function preparation(tooth,scale,height){
 const c=center(tooth.fdi),base=neck(tooth.fdi)+.48,positions=tooth.positions.map((n,i)=>i%3===0?c.x+(n-c.x)*scale:i%3===2?c.z+(n-c.z)*scale:base+(n-base)*height);
 return {role:'dentin',fdi:tooth.fdi,...geometryData(geometry(positions,tooth.indices),true)};
}
const retainers=[45,47].map(f=>{
 const outer=teeth.find(t=>t.fdi===f),inner=preparation(outer,.74,.66),count=outer.positions.length/3;
 // Both surfaces have a radial top, ten cervical rings and one basal fan.
 // Remove the basal fans, reverse the cavity, then join the two cervical rims.
 const faceCount=outer.indices.length-N*3,indices=outer.indices.slice(0,faceCount),start=count-1-N;
 for(let i=0;i<faceCount;i+=3)indices.push(inner.indices[i]+count,inner.indices[i+2]+count,inner.indices[i+1]+count);
 for(let j=0;j<N;j++){const a=start+j,b=start+(j+1)%N;indices.push(a,b,a+count,b,b+count,a+count);}
 const g=geometry([...outer.positions,...inner.positions],indices);
 return {role:'retainer',fdi:f,cervix:outer.cervix,...geometryData(g,true)};
});
const cores=[45,47].map(f=>preparation(teeth.find(t=>t.fdi===f),.70,.62));
const model={version:1,case:'bridge46',title:'Bridge 45–46–47',source:{url:data.metadata.sourceUrl,license:data.metadata.license,authors:data.metadata.authors,case:'000099',sourceCommit:data.metadata.sourceCommit},
 notice:'Teaching model derived from an uncolored research scan. Cervical contours and gingiva are reconstructed for visual communication, not measured patient tissue. No preparation, internal fit, contact or bite validation.',
 targets:[46],supports:[45,47],teeth,tissue:gum,connectors,retainers,cores,
 camera:{target:center(46).setY(1.7).toArray(),front:v(data.landmarks[46].buccalDirection).toArray(),width:34},
 landmarks:Object.fromEntries([44,45,46,47].map(f=>[f,center(f).setY(data.landmarks[f].bounds[1][1]-ctx.center.y+1.6).toArray()]))};
mkdirSync(new URL('dist/assets/bridge-study/',root),{recursive:true});
for(const part of [...model.teeth,model.tissue,...model.connectors,...model.retainers,...model.cores])for(const key of ['positions','normals'])if(part[key])part[key]=part[key].map(n=>Math.round(n*10000)/10000);
const file=new URL('dist/assets/bridge-study/model.json.gz',root);writeFileSync(file,gzipSync(JSON.stringify(model),{level:9}));console.log(file.pathname,model.teeth.length,'teeth',gum.positions.length/3,'tissue vertices');
