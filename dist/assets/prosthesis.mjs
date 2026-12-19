import {drapeBase} from './tissue-drape.mjs';
import {shapePonticRidge} from './bridge-ridge.mjs?v=0.19';
import * as THREE from './three.module.js';
export const GROUP_TYPES=['bridge','pap','valplast'];
export const ARCHES={upper:[18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28],lower:[48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38]};
export function isGroup(type){return GROUP_TYPES.includes(type);}
export function treatmentSites(r){return r.sites??[r.fdi];}
export function defaultProsthesisOptions(){return {style:'acrylic',thickness:1.6,flange:3.5};}
export function validateProsthesisOptions(options){if(!options||!['acrylic','metal'].includes(options.style)||!Number.isFinite(options.thickness)||options.thickness<.8||options.thickness>3||!Number.isFinite(options.flange)||options.flange<1||options.flange>6||(options.pontic!==undefined&&!['ridge','hygienic'].includes(options.pontic)))throw new Error('Invalid partial-denture appearance settings.');return options;}
export function planSpan(type,targets,available,arch){
  if(!isGroup(type)||!ARCHES[arch])throw new Error('Unknown prosthesis type or arch.');
  const order=ARCHES[arch].filter(f=>available.includes(f)),unique=[...new Set(targets)];if(!unique.length||unique.length!==targets.length||unique.length>12||unique.some(f=>!order.includes(f)))throw new Error('Mark one or more available teeth as missing in the same arch.');
  const sorted=unique.sort((a,b)=>order.indexOf(a)-order.indexOf(b)),first=order.indexOf(sorted[0]),last=order.indexOf(sorted.at(-1));
  if(type==='bridge'){
    const full=ARCHES[arch],start=full.indexOf(sorted[0]),end=full.indexOf(sorted.at(-1));
    if(sorted.length>4||end-start+1!==sorted.length||start===0||end===full.length-1||!available.includes(full[start-1])||!available.includes(full[end+1]))throw new Error('Bridge preview needs 1–4 consecutive missing teeth with a tooth on each side. Other gap patterns can be previewed with PAP.');
    return {targets:sorted,supports:[full[start-1],full[end+1]],sites:full.slice(start-1,end+2),order};
  }
  const remaining=order.filter(f=>!sorted.includes(f));if(remaining.length<2)throw new Error('This partial-denture preview needs at least two remaining teeth. Complete dentures are not implemented.');
  const supports=new Set();for(const fdi of sorted){const index=order.indexOf(fdi);for(const step of [-1,1]){for(let j=index+step;j>=0&&j<order.length;j+=step){if(!sorted.includes(order[j])){supports.add(order[j]);break;}}}}
  return {targets:sorted,supports:[...supports],sites:sorted,order};
}
function pipe(points,radius){const curve=new THREE.CatmullRomCurve3(points);return new THREE.TubeGeometry(curve,Math.max(20,points.length*14),radius,12,false);}
function ribbon(points,width,thickness){
  const curve=new THREE.CatmullRomCurve3(points),steps=Math.max(28,points.length*16),sections=12,positions=[],indices=[],p=new THREE.Vector3(),tangent=new THREE.Vector3(),side=new THREE.Vector3();
  for(let i=0;i<=steps;i++){const u=i/steps;p.copy(curve.getPoint(u));tangent.copy(curve.getTangent(u));side.set(-tangent.z,0,tangent.x).normalize();const taper=.35+.65*Math.pow(Math.sin(Math.PI*u),.3);for(let j=0;j<sections;j++){const angle=j/sections*Math.PI*2,l=Math.cos(angle),h=Math.sin(angle);positions.push(p.x+side.x*l*width/2*taper,p.y+h*thickness/2*taper,p.z+side.z*l*width/2*taper);}}
  for(let i=0;i<steps;i++)for(let j=0;j<sections;j++){const a=i*sections+j,b=i*sections+(j+1)%sections,c=(i+1)*sections+(j+1)%sections,d=(i+1)*sections+j;indices.push(a,d,b,b,d,c);}const end=steps*sections;for(let j=1;j<sections-1;j++)indices.push(0,j,j+1,end,end+j+1,end+j);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();return g;
}
export function buildProsthesis(type,targets,ctx,options=defaultProsthesisOptions()){
  validateProsthesisOptions(options);const span=planSpan(type,targets,[...ctx.parts.keys()].filter(f=>f!==0),ctx.arch),parts=[],vector=arr=>new THREE.Vector3(...arr),crownDir=ctx.arch==='upper'?-1:1;
  const landmark=fdi=>ctx.landmarks[fdi],point=fdi=>vector(landmark(fdi).center).sub(ctx.center),outward=fdi=>vector(landmark(fdi).buccalDirection).normalize(),neck=fdi=>{const p=point(fdi);p.y=landmark(fdi).cervixY-ctx.center.y;return p;};
  const add=(role,g,fdi)=>{g.computeBoundingBox();parts.push({role,geometry:g,...(fdi?{fdi}: {}),...(['tooth','retainer'].includes(role)?{cervix:landmark(fdi).cervixY-ctx.center.y}: {})});};
  for(const fdi of type==='bridge'?span.sites:span.targets)add(type==='bridge'&&!span.targets.includes(fdi)?'retainer':'tooth',ctx.parts.get(fdi).clone(),fdi);
  if(type==='bridge'){
    if(ctx.ridgeTargets?.length&&ctx.gum)for(const part of parts){if(part.role==='tooth'&&ctx.ridgeTargets.includes(part.fdi)){
      shapePonticRidge(part.geometry,ctx.gum,point(part.fdi),outward(part.fdi),part.cervix,crownDir,options.pontic==='hygienic'?'hygienic':'ridge');
      part.cervix=crownDir===1?part.geometry.boundingBox.min.y:part.geometry.boundingBox.max.y;
    }}
    for(let i=0;i<span.sites.length-1;i++){const a=point(span.sites[i]),b=point(span.sites[i+1]);a.addScaledVector(outward(span.sites[i]),-.3);b.addScaledVector(outward(span.sites[i+1]),-.3);add('connector',pipe([a,a.clone().lerp(b,.5),b],1.9));}
    return {...span,parts};
  }
  const flexible=type==='valplast',metal=!flexible&&options.style==='metal',baseRole=flexible?'flexible':'base';
  const basePoints=span.order.map(fdi=>neck(fdi).addScaledVector(outward(fdi),-3.8));
  // A visual lingual/palatal connector follows the measured arch; no tissue-fit calculation is performed.
  add(metal?'metal':baseRole,ribbon(basePoints,metal?(ctx.arch==='upper'?7:3.6):5.5,metal?.8:options.thickness));
  const groups=[];for(const fdi of span.targets){const last=groups.at(-1);if(last&&span.order.indexOf(fdi)===span.order.indexOf(last.at(-1))+1)last.push(fdi);else groups.push([fdi]);}
  for(const group of groups){
    const sequence=[];for(const fdi of group){const n=neck(fdi),t=outward(fdi);sequence.push(n.clone().addScaledVector(t,-.5));}
    if(sequence.length===1){const fdi=group[0],n=sequence[0],out=outward(fdi),tangent=new THREE.Vector3(out.z,0,-out.x);sequence.splice(0,1,n.clone().addScaledVector(tangent,-3.5),n.clone().addScaledVector(tangent,3.5));}else{const head=sequence[0].clone().addScaledVector(sequence[0].clone().sub(sequence[1]).normalize(),3.5),tail=sequence.at(-1).clone().addScaledVector(sequence.at(-1).clone().sub(sequence.at(-2)).normalize(),3.5);sequence.unshift(head);sequence.push(tail);}
    add(baseRole,ribbon(sequence,9,options.thickness));
    const buccal=sequence.map((_,i)=>outward(group.length===1?group[0]:group[Math.max(0,Math.min(group.length-1,i-1))]));
    const flange=sequence.map((p,i)=>p.clone().add(new THREE.Vector3(0,-crownDir*options.flange/2,0)).addScaledVector(buccal[i],3.7));add(baseRole,ribbon(flange,2.5,options.flange));
    if(metal){const rails=sequence.map(p=>p.clone().add(new THREE.Vector3(0,-crownDir*.35,0)));add('metal',pipe(rails,.45));for(const [i,p]of sequence.entries()){const cross=[p.clone().addScaledVector(buccal[i],-3),p.clone().addScaledVector(buccal[i],3)];add('metal',pipe(cross,.4));}}
  }
  for(const fdi of span.supports){
    const center=point(fdi),g=ctx.parts.get(fdi);g.computeBoundingBox();const size=g.boundingBox.getSize(new THREE.Vector3()),radiusX=size.x*.5+.3,radiusZ=size.z*.5+.3,pts=[];center.y=neck(fdi).y+crownDir*1.4;
    for(let i=0;i<=24;i++){const a=-Math.PI*.12+i/24*Math.PI*1.48;pts.push(new THREE.Vector3(center.x+Math.cos(a)*radiusX,center.y-crownDir*Math.sin(i/24*Math.PI)*.3,center.z+Math.sin(a)*radiusZ));}
    add(flexible?'flexible':'metal',pipe(pts,flexible?.75:.32),fdi);
    const lingual=neck(fdi).addScaledVector(outward(fdi),-4),claspStart=pts[0];add(flexible?'flexible':'metal',pipe([lingual,lingual.clone().lerp(claspStart,.5),claspStart],flexible?.7:.4));
    if(metal){const rest=new THREE.SphereGeometry(.8,16,8);const tip=point(fdi).addScaledVector(outward(fdi),-Math.min(size.x,size.z)*.25);tip.y=crownDir===1?g.boundingBox.max.y-.2:g.boundingBox.min.y+.2;rest.scale(1,.3,1);rest.translate(tip.x,tip.y,tip.z);add('metal',rest,fdi);add('metal',pipe([lingual,lingual.clone().lerp(tip,.55),tip],.3));}
  }
  drapeBase(parts,ctx.gum,crownDir);
  return {...span,parts};
}
