import {validateConsultation} from './consultation.mjs?v=0.9';
import {validatePlanning} from './planning.mjs?v=0.8';
import {validateCrownDesign,DEMO_CONDITIONS} from './crown.mjs';
import {validateFractureProfile} from './repair.mjs?v=0.8';
import {GROUP_TYPES,isGroup,planSpan,treatmentSites,validateProsthesisOptions} from './prosthesis.mjs?v=0.8';
export const SHADES = [
  {id:'A1',color:'#eee3cc'}, {id:'A2',color:'#e2d3b5'},
  {id:'A3',color:'#d1bb97'}, {id:'B1',color:'#f1ecdc'}, {id:'BL',color:'#f7f4e9'}
];
export const TYPES = ['repair','crown','veneer','implant',...GROUP_TYPES];
export const MATERIALS = {
  ceramic:{roughness:.22,clearcoat:.65,transmission:.055},
  zirconia:{roughness:.28,clearcoat:.4,transmission:0},
  composite:{roughness:.35,clearcoat:.3,transmission:.018}
};
export const UPPER = [18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28];
export const LOWER = [48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38];
export const ALL_TEETH = [...UPPER,...LOWER];
export function isUpper(fdi){return fdi<30;}
export function toothKind(fdi){const n=fdi%10;return n<=2?'incisor':n===3?'canine':n<=5?'premolar':'molar';}
export function defaultTransform(){return {width:1,height:1,depth:1,offsetX:0,offsetY:0,offsetZ:0,rotation:0};}
export function validateTransform(t){
  if(!t || typeof t!=='object') throw new Error('Missing placement settings.');
  const limits={width:[.7,1.35],height:[.7,1.35],depth:[.65,1.4],offsetX:[-5,5],offsetY:[-5,5],offsetZ:[-5,5],rotation:[-45,45]};
  for(const [key,[min,max]] of Object.entries(limits)) if(!Number.isFinite(t[key])||t[key]<min||t[key]>max) throw new Error('Invalid placement setting: '+key);
  return {...t};
}
export function validateGeometryData(data,maxVertices=1800000){
  const p=data?.positions,idx=data?.indices;
  if(!Array.isArray(p)||p.length<9||p.length%3||p.length/3>maxVertices) throw new Error('Invalid or oversized surface geometry.');
  if(!p.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000)) throw new Error('The scan contains invalid coordinates.');
  if(!Array.isArray(idx)||idx.length<3||idx.length%3||idx.length>6000000||!idx.every(n=>Number.isInteger(n)&&n>=0&&n<p.length/3)) throw new Error('Invalid surface indices.');
  if(data.normals!==undefined&&(!Array.isArray(data.normals)||data.normals.length!==p.length||!data.normals.every(n=>Number.isFinite(n)&&Math.abs(n)<=1.01)))throw new Error('Invalid surface normals.');
  return data;
}
export function validatePlan(plan,scan){
  if(plan?.format!=='prosthosmile-plan'||plan.version!==1) throw new Error('This is not a supported SERP-ZING plan.');
  if(!plan.scan || !scan || plan.scan.key!==scan.key) throw new Error('Load the same scan with the same import units before opening this plan.');
  if(!Array.isArray(plan.restorations)||plan.restorations.length>32) throw new Error('Invalid restoration list.');
  if(!Array.isArray(plan.orientation)||plan.orientation.length!==4||!plan.orientation.every(Number.isFinite)||Math.abs(Math.hypot(...plan.orientation)-1)>.01) throw new Error('Invalid scan orientation.');
  if(!/^#[0-9a-f]{6}$/i.test(plan.gumColor)||!Number.isFinite(plan.gumGloss)||plan.gumGloss<0||plan.gumGloss>1) throw new Error('Invalid gingival material.');
  if(plan.demoConditions!==undefined){if(!plan.demoConditions||typeof plan.demoConditions!=='object'||Array.isArray(plan.demoConditions))throw new Error('Invalid demo condition settings.');for(const [fdi,condition]of Object.entries(plan.demoConditions)){if(!ALL_TEETH.includes(Number(fdi))||!DEMO_CONDITIONS.includes(condition)||scan.kind==='local')throw new Error('Invalid demo tooth condition.');}}
  if(scan.data?.bridgeCase?.sourceMissing.some(f=>plan.demoConditions?.[f]!=='missing'))throw new Error('The source scan has missing teeth; a plan cannot invent their original surfaces.');
  if(plan.planning!==undefined)validatePlanning(plan.planning);if(plan.consultation!==undefined)validateConsultation(plan.consultation);
  const teeth=new Set();
  for(const r of plan.restorations){
    if(!TYPES.includes(r.type)||!ALL_TEETH.includes(r.fdi)||!SHADES.some(s=>s.id===r.shade)||!MATERIALS[r.material]) throw new Error('Invalid restoration.');
    if(isGroup(r.type)){
      if(!['upper','lower'].includes(r.arch)||!['sample','template'].includes(r.source)||r.source!==(scan.kind==='sample'?'sample':'template'))throw new Error('Invalid prosthesis source.');
      if(!Array.isArray(r.available)||!Array.isArray(r.targets)||!Array.isArray(r.supports)||!Array.isArray(r.sites)||new Set(r.available).size!==r.available.length||r.available.some(f=>!(r.arch==='upper'?UPPER:LOWER).includes(f)))throw new Error('Invalid prosthesis sites.');
      const span=planSpan(r.type,r.targets,r.available,r.arch);for(const key of ['targets','supports','sites'])if(JSON.stringify(r[key])!==JSON.stringify(span[key]))throw new Error('Invalid prosthesis span.');
      if(r.fdi!==r.targets[0])throw new Error('Invalid primary prosthesis site.');validateProsthesisOptions(r.options);
      if(!Array.isArray(r.alignment)||r.alignment.length!==16||!r.alignment.every(n=>Number.isFinite(n)&&Math.abs(n)<10000))throw new Error('Invalid template alignment.');
      const a=r.alignment;if([1,3,4,6,7,9,11].some(i=>Math.abs(a[i])>.001)||Math.abs(a[5]-1)>.001||Math.abs(a[15]-1)>.001||Math.abs(Math.hypot(a[0],a[2])-1)>.001||Math.abs(a[8]+a[2])>.001||Math.abs(a[10]-a[0])>.001)throw new Error('Invalid template rotation.');
      if(!Array.isArray(r.parts)||r.parts.length<3||r.parts.length>100)throw new Error('Invalid prosthesis components.');
      let count=0;for(const part of r.parts){if(!['tooth','retainer','connector','base','flexible','metal'].includes(part.role))throw new Error('Invalid prosthesis material role.');validateGeometryData(part.geometry,150000);count+=part.geometry.positions.length/3;if(part.fdi!==undefined&&!r.available.includes(part.fdi))throw new Error('Invalid prosthesis component tooth.');if(['tooth','retainer'].includes(part.role)&&(!Number.isFinite(part.cervix)||Math.abs(part.cervix)>5000))throw new Error('Invalid prosthesis enamel orientation.');}
      if(count>600000)throw new Error('Oversized prosthesis.');
      const anatomy=r.parts.filter(p=>['tooth','retainer'].includes(p.role));if(JSON.stringify(anatomy.map(p=>p.fdi))!==JSON.stringify(r.type==='bridge'?span.sites:span.targets))throw new Error('Incomplete replacement tooth anatomy.');
      if(r.type==='bridge'&&(r.parts.filter(p=>p.role==='connector').length!==r.sites.length-1||r.parts.some(p=>!['tooth','retainer','connector'].includes(p.role))||anatomy.some(p=>p.role!==(r.targets.includes(p.fdi)?'tooth':'retainer'))))throw new Error('Incomplete bridge.');
      if(r.type!=='bridge'){
        const roles=r.type==='valplast'?['tooth','flexible']:['tooth','base','metal'];if(r.parts.some(p=>!roles.includes(p.role))||!r.parts.some(p=>p.role===(r.type==='valplast'?'flexible':'base')))throw new Error('Missing denture base.');
        if(r.supports.some(f=>!r.parts.some(p=>p.fdi===f&&p.role===(r.type==='valplast'?'flexible':'metal'))))throw new Error('Missing clasp components.');
      }
      if(scan.kind==='sample'&&r.supports.some(f=>plan.demoConditions?.[f]==='missing'))throw new Error('The supporting teeth are missing.');
      if(scan.kind==='sample'&&r.targets.some(f=>plan.demoConditions?.[f]!=='missing'))throw new Error('Partial prostheses require missing demo teeth.');
    }else if(r.sites!==undefined||r.parts!==undefined)throw new Error('Unexpected prosthesis components.');
    for(const site of treatmentSites(r)){if(!ALL_TEETH.includes(site)||teeth.has(site))throw new Error('Duplicate restoration site.');teeth.add(site);}
    validateTransform(r.transform);validateGeometryData(r.geometry,150000);
    if(!Array.isArray(r.position)||r.position.length!==3||!r.position.every(n=>Number.isFinite(n)&&Math.abs(n)<=5000)) throw new Error('Invalid restoration position.');
    if(!Number.isFinite(r.cervix)||Math.abs(r.cervix)>500||!Number.isFinite(r.crownDirection)||Math.abs(r.crownDirection)!==1) throw new Error('Invalid restoration orientation.');
    if(r.design!==undefined){validateCrownDesign(r.design);validateGeometryData(r.referenceGeometry,150000);if(!Array.isArray(r.buccal)||r.buccal.length!==3||!r.buccal.every(Number.isFinite)||Math.abs(Math.hypot(...r.buccal)-1)>.01)throw new Error('Invalid crown anatomy orientation.');}
    if(r.type==='repair'){if(scan.kind!=='sample'||scan.data?.bridgeCase||plan.demoConditions?.[r.fdi]!=='broken'||!r.referenceGeometry||!r.design||typeof r.matchShade!=='boolean')throw new Error('Edge repair requires a known demo fracture boundary.');validateFractureProfile(r.fracture);if(r.geometry.positions.length!==r.referenceGeometry.positions.length||r.geometry.indices.length!==r.referenceGeometry.indices.length||!r.geometry.indices.every((n,i)=>n===r.referenceGeometry.indices[i]))throw new Error('Invalid repair topology.');const t=r.transform;if(t.width!==1||t.height!==1||t.depth!==1||t.offsetX!==0||t.offsetY!==0||t.offsetZ!==0||t.rotation!==0)throw new Error('Edge repair cannot displace the remaining tooth.');}
  }
  return plan;
}
export function buildPlan(scan,restorations,orientation,gumColor,gumGloss,demoConditions={},planning,consultation){
  return {format:'prosthosmile-plan',version:1,createdAt:new Date().toISOString(),scan:{key:scan.key,name:scan.name,kind:scan.kind,units:scan.units??'mm'},orientation,gumColor,gumGloss,demoConditions,restorations,...(planning===undefined?{}:{planning:validatePlanning(planning)}),...(consultation===undefined?{}:{consultation:validateConsultation(consultation)}),notice:'Visual preview only. Full scan omitted. Restoration surfaces may contain patient-derived geometry; keep this file secure.'};
}
export function unitFactor(unit,maxDimension){
  if(unit==='visual')return 70/maxDimension;
  return {mm:1,cm:10,m:1000}[unit]??1;
}
