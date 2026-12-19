// Exports representative visual meshes from the already-attributed scans for the offline Blender renderer.
import {readFileSync,writeFileSync} from 'node:fs';
import * as THREE from '../dist/assets/three.module.js';
import {geometryData,splitSample,veneerFromTooth} from '../dist/assets/geometry.mjs';
import {prepareCaseTemplates} from '../dist/assets/case.mjs';
import {buildProsthesis,defaultProsthesisOptions} from '../dist/assets/prosthesis.mjs';
const load=id=>{const d=JSON.parse(readFileSync(new URL(`../dist/assets/${id}-scan.json`,import.meta.url)));const s=prepareCaseTemplates(d,splitSample(d));return {...s,landmarks:d.landmarks,arch:id==='upper'?'upper':'lower',gum:s.parts.get(0),ridgeTargets:d.bridgeCase?.targets};};
const bridge=load('bridge'),lower=load('lower'),upper=load('upper'),o=defaultProsthesisOptions();
const xyz=(s,f)=>new THREE.Vector3(...s.landmarks[f].center).sub(s.center);
const outward=(s,fs)=>fs.reduce((n,f)=>n.add(new THREE.Vector3(...s.landmarks[f].buccalDirection)),new THREE.Vector3()).setY(0).normalize().toArray();
const cv=(s,f)=>s.landmarks[f].cervixY-s.center.y;
function trimCervical(g,y,dir){
 const src=geometryData(g),positions=[],indices=[],at=i=>new THREE.Vector3().fromArray(src.positions,i*3),d=p=>(p.y-y)*dir;
 for(let i=0;i<src.indices.length;i+=3){const t=src.indices.slice(i,i+3).map(at),clipped=[];
  for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3],da=d(a),db=d(b);if(da>=0)clipped.push(a);if((da<0&&db>0)||(da>0&&db<0))clipped.push(a.clone().lerp(b,da/(da-db)));}
  const base=positions.length/3;for(const v of clipped)positions.push(...v.toArray());for(let j=1;j+1<clipped.length;j++)indices.push(base,base+j,base+j+1);
 }
 const verts=[],map=new Map(),welded=indices.map(i=>{const v=positions.slice(i*3,i*3+3),k=v.map(x=>Math.round(x*1e5)).join(',');if(!map.has(k)){map.set(k,verts.length/3);verts.push(...v);}return map.get(k);});
 return capOpenLoops(verts,welded);
}
// Close every open boundary loop (the flat cervical cut and small scan holes) with a fan to the loop centre, so the underside is solid, not a hollow shell.
function capOpenLoops(verts,indices){
 const directed=new Map(),count=new Map(),key=(a,b)=>a<b?a+'_'+b:b+'_'+a;
 for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){const a=indices[i+j],b=indices[i+(j+1)%3];count.set(key(a,b),(count.get(key(a,b))||0)+1);directed.set(a+'_'+b,[a,b]);}
 const next=new Map();for(const [k,[a,b]] of directed)if(count.get(key(a,b))===1){if(!next.has(a))next.set(a,[]);next.get(a).push(b);}
 const used=new Set(),out=[...indices],pts=[...verts];
 for(const start of [...next.keys()]){
  if(used.has(start))continue;const loop=[start];used.add(start);let cur=start;
  for(let n=0;n<5000;n++){const nx=(next.get(cur)||[]).find(v=>v===start||!used.has(v));if(nx===undefined||nx===start)break;loop.push(nx);used.add(nx);cur=nx;}
  if(loop.length<3||loop.length>2500)continue;
  const c=[0,0,0];for(const v of loop)for(let k=0;k<3;k++)c[k]+=pts[v*3+k]/loop.length;
  const ci=pts.length/3;pts.push(...c);
  for(let i=0;i<loop.length;i++)out.push(loop[(i+1)%loop.length],loop[i],ci);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));g.setIndex(out);return g;
}
const mesh=(role,g)=>({role,...geometryData(g)});
const group=(s,focus,built)=>({front:outward(s,focus),arch:s.arch,marks:focus.map(f=>{const p=xyz(s,f);return {center:p.toArray(),neck:p.clone().setY(cv(s,f)).toArray()};}),parts:built.parts.map(x=>mesh(x.role,x.fdi&&['retainer','tooth'].includes(x.role)?trimCervical(x.geometry,x.cervix??cv(s,x.fdi),s.arch==='upper'?-1:1):x.geometry))});
const single=(s,f,role='tooth',g=s.parts.get(f))=>group(s,[f],{parts:[{role,geometry:g,fdi:f}]});
// Closable incisor used in photos only. An original template avoids display
// artifacts caused by small holes in the source segmentation boundary.
function anteriorCrown(){
 const profile=[[0,.05,.15],[.35,1.71,1.19],[.9,2.78,1.79],[1.75,3.19,2.07],[3.2,3.43,2.16],[5.25,3.59,2.06],[7.25,3.68,1.72],[8.6,3.66,1.35],[9.25,3.48,.94],[9.69,2.93,.54],[9.87,1.94,.28],[9.94,.04,.04]];
 const positions=[],indices=[],segments=96,steps=24;
 for(let v=0;v<=(profile.length-1)*steps;v++){
  const i=Math.min(profile.length-2,Math.floor(v/steps)),u=v/steps-i;
  const [y,xr,zr]=profile[i].map((a,k)=>{const l=profile[Math.max(0,i-1)][k],b=profile[i+1][k],r=profile[Math.min(profile.length-1,i+2)][k];return (2*a+(-l+b)*u+(2*l-5*a+4*b-r)*u*u+(-l+3*a-3*b+r)*u*u*u)/2;});
  const rx=Math.max(.02,xr),rz=Math.max(.02,zr),t=y/9.94;
  for(let j=0;j<segments;j++){const a=2*Math.PI*j/segments,c=Math.cos(a),s=Math.sin(a),lobe=Math.max(0,s)**2*(.11*Math.cos(c*Math.PI*3.2+.28)+.06*Math.sin(c*8))*Math.sin(t*Math.PI);
   positions.push(rx*c+.14*t,y+(t>.8?.11*Math.sin(c*2.2)*((t-.8)/.2):0),Math.sign(s)*Math.abs(s)**.83*rz+lobe-.31*t);
   if(v){const p=(v-1)*segments+j,q=(v-1)*segments+(j+1)%segments;indices.push(p,p+segments,q,q,p+segments,q+segments);}
  }
 }
 const end=positions.length/3-segments;for(let j=1;j<segments-1;j++)indices.push(0,j,j+1,end,end+j+1,end+j);
 return {front:[0,0,1],arch:'lower',marks:[{center:[0,4.8,0],neck:[0,.1,0]}],parts:[{role:'tooth',positions,indices}]};
}
function attachDemoClasp(ctx,parts,fdi){
 const g=ctx.parts.get(fdi);g.computeBoundingBox();const bounds=g.boundingBox.getSize(new THREE.Vector3()),n=xyz(ctx,fdi);n.y=cv(ctx,fdi);
 const buccal=new THREE.Vector3(...ctx.landmarks[fdi].buccalDirection).setY(0).normalize(),axis=new THREE.Vector3(-buccal.z,0,buccal.x),neck=n.clone().addScaledVector(buccal,-3.8),rx=Math.min(5,bounds.x*.52+.4),rz=Math.min(5,bounds.z*.52+.4);
 const pts=[];for(let i=0;i<=30;i++){const t=-Math.PI*.83+i/30*Math.PI*1.45;
  const p=n.clone().addScaledVector(axis,Math.sin(t)*rx).addScaledVector(buccal,Math.cos(t)*rz);p.y+=.75+Math.sin(i/30*Math.PI)*.57;pts.push(p);
 }
 const pipe=(points,r)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),42,r,12,false),link=neck.clone().lerp(pts[0],.55);
 const end=xyz(ctx,47).addScaledVector(new THREE.Vector3(...ctx.landmarks[47].buccalDirection).setY(0).normalize(),-3.8);end.y=cv(ctx,47);
 // Join the arm back to the main lingual bar and show an occlusal rest.
 const rest=xyz(ctx,fdi).addScaledVector(buccal,-1.5);rest.y=g.boundingBox.max.y-.4;
 const cap=new THREE.SphereGeometry(.72,24,12);cap.scale(1,.32,1);cap.translate(...rest.toArray());
 return [...parts,...[pipe(pts,.34),pipe([neck,link,pts[0]],.36),pipe([end,end.clone().lerp(neck,.5),neck],.54),pipe([neck,neck.clone().lerp(rest,.5),rest],.33),cap].map(geometry=>({role:'metal',geometry}))];
}
const pap=buildProsthesis('pap',[35,36],lower,{...o,style:'metal'}),flex=buildProsthesis('valplast',[35,36],lower,o);
const out={bridge:group(bridge,[45,46,47],buildProsthesis('bridge',[46],bridge,o)),partial:group(lower,[35,36],{parts:attachDemoClasp(lower,pap.parts,46)}),flexible:group(lower,[35,36],flex),'partial-mount':group(lower,[35,36],{parts:pap.parts.filter((_,i)=>i!==2)}),'flexible-mount':group(lower,[35,36],{parts:flex.parts.filter((_,i)=>i!==2)}),crown:single(lower,36),'crown-upper':single(upper,26),'crown-anterior':anteriorCrown(),veneer:single(upper,11,'tooth',veneerFromTooth(upper.parts.get(11),new THREE.Vector3(...upper.landmarks[11].buccalDirection)))};
writeFileSync(process.argv[2],JSON.stringify(out));
