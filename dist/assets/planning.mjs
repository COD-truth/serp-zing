// Communication and fee arithmetic only; never establishes clinical eligibility.
export const ARCHES={upper:[18,17,16,15,14,13,12,11,21,22,23,24,25,26,27,28],lower:[48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38]};
export const FEES=[
 ['repair', 'Composite edge repair','Réparation composite',30000,'tooth'],
 ['crown_composite','Composite crown / bridge unit','Couronne composite / élément de bridge',60000,'unit'],
 ['crown_ceramic','Ceramic crown / bridge unit','Couronne céramique / élément de bridge',120000,'unit'],
 ['crown_zirconia','Zirconia crown / bridge unit','Couronne zircone / élément de bridge',180000,'unit'],
 ['veneer_composite','Composite veneer','Facette composite',60000,'tooth'],
 ['veneer_ceramic','Ceramic veneer','Facette céramique',120000,'tooth'],
 ['veneer_zirconia','Zirconia veneer preview','Facette zircone (aperçu)',150000,'tooth'],
 ['implant','Implant + abutment, crown excluded','Implant + pilier, hors couronne',450000,'site'],
 ['pap_acrylic','Acrylic PAP base','Base de PAP résine',100000,'arch'],
 ['pap_metal','Metal PAP framework + base','Châssis métallique + base de PAP',200000,'arch'],
 ['valplast','Flexible partial base','Base de PAP flexible',180000,'arch'],
 ['denture_tooth','Denture tooth','Dent prothétique',10000,'tooth'],
 ['consultation','Consultation','Consultation',5000,'case'],
 ['imaging','Imaging allowance','Provision imagerie',10000,'case'],
 ['provisional','Provisional unit','Élément provisoire',15000,'unit']
];
export const defaultFees=()=>Object.fromEntries(FEES.map(([key,,,fee])=>[key,fee]));
export function defaultPlanning(){return {context:{issue:'auto',supports:'unknown',implant:'unknown',structure:'unknown',manualMissing:'',includeThird:false},fees:defaultFees(),clinic:'',confirmed:false,extras:{consultation:false,imaging:false,provisional:0},discount:0};}
export function validatePlanning(p){
 const fail=()=>{throw new Error('Invalid planning or fee settings.');};
 if(!p||typeof p!=='object'||!p.context||!p.fees||!p.extras)fail();
 const c=p.context;if(!['auto','replacement','fracture','esthetic'].includes(c.issue)||['supports','implant','structure'].some(k=>!['unknown','reviewed','unfavorable'].includes(c[k]))||typeof c.manualMissing!=='string'||c.manualMissing.length>100||typeof c.includeThird!=='boolean')fail();
 if(typeof p.clinic!=='string'||p.clinic.length>100||typeof p.confirmed!=='boolean'||typeof p.extras.consultation!=='boolean'||typeof p.extras.imaging!=='boolean'||!Number.isInteger(p.extras.provisional)||p.extras.provisional<0||p.extras.provisional>32||!Number.isFinite(p.discount)||p.discount<0||p.discount>100)fail();
 for(const [key]of FEES)if(!Number.isInteger(p.fees[key])||p.fees[key]<0||p.fees[key]>100000000)fail();
 return structuredClone(p);
}
export function parseMissing(text,arch){
 if(!text.trim())return [];const values=text.trim().split(/[\s,;]+/).map(Number);
 if(values.some(f=>!ARCHES[arch]?.includes(f))||new Set(values).size!==values.length)throw new Error('Enter unique FDI numbers from the current arch.');
 return ARCHES[arch].filter(f=>values.includes(f));
}
export function missingForState(S,context){
 const source=S.scan?.kind==='local'?parseMissing(context.manualMissing,S.arch):Object.entries(S.conditions).filter(([,v])=>v==='missing').map(([k])=>Number(k));
 return ARCHES[S.arch].filter(f=>source.includes(f)&&(context.includeThird||f%10!==8));
}
export function classifyMissing(missing,arch,includeThird=false){
 const teeth=ARCHES[arch].filter(f=>includeThird||f%10!==8),absent=teeth.filter(f=>missing.includes(f));
 if(!absent.length)return {class:null,modifications:0,groups:[]};
 if(absent.length===teeth.length)return {class:'edentulous',modifications:0,groups:[absent]};
 const groups=[];for(const f of teeth){if(!absent.includes(f))continue;const i=teeth.indexOf(f),last=groups.at(-1);if(last&&teeth.indexOf(last.at(-1))===i-1)last.push(f);else groups.push([f]);}
 const left=groups.find(g=>g[0]===teeth[0]),right=groups.find(g=>g.at(-1)===teeth.at(-1));
 if(left&&right)return {class:'I',modifications:groups.length-2,groups};
 if(left||right)return {class:'II',modifications:groups.length-1,groups};
 const central=arch==='upper'?[11,21]:[41,31];
 const crossing=groups.length===1&&central.every(f=>groups[0].includes(f));
 return {class:crossing?'IV':'III',modifications:crossing?0:groups.length-1,groups};
}
export function boundedSupports(missing,arch,includeThird=false){
 const teeth=ARCHES[arch].filter(f=>includeThird||f%10!==8),idx=missing.map(f=>teeth.indexOf(f)).sort((a,b)=>a-b);
 if(!idx.length||idx.length>4||idx.some((n,i)=>n<0||(i&&n!==idx[i-1]+1))||idx[0]===0||idx.at(-1)===teeth.length-1)return null;
 return [teeth[idx[0]-1],teeth[idx.at(-1)+1]];
}
export function treatmentOptions(S,p){
 const missing=missingForState(S,p.context),c=p.context;
 const presentTemplates=S.scan?.kind==='sample'&&S.scan.originals?new Set(S.scan.originals.keys()):null;
 const missingTemplate=presentTemplates&&missing.some(f=>!presentTemplates.has(f));
 const issue=c.issue==='auto'?(missing.length?'replacement':S.conditions[S.selected]==='broken'?'fracture':'esthetic'):c.issue;
 const options=[],add=(id,type,material,label,fr,reason,reasonFr,disabled=false,other={})=>options.push({id,type,material,label,fr,reason,reasonFr,disabled:!!disabled,targets:missing,...other});
 if(issue==='replacement'){
  const supports=boundedSupports(missing,S.arch,c.includeThird),enough=ARCHES[S.arch].filter(f=>c.includeThird||f%10!==8).length-missing.length>=2;
  const bridgeReason=!supports?'A bridge preview needs 1–4 consecutive missing sites bounded by two teeth.':c.supports==='unfavorable'?'Supporting teeth entered as unfavorable. Reassess before considering a bridge.':'Supporting teeth, periodontal condition and occlusion require clinical assessment.';
  const bridgeFr=!supports?'L’aperçu de bridge exige 1 à 4 dents absentes consécutives entre deux dents.':c.supports==='unfavorable'?'Piliers renseignés comme défavorables. Réévaluer avant d’envisager un bridge.':'Piliers, parodonte et occlusion à évaluer cliniquement.';
  for(const material of ['ceramic','zirconia'])add('bridge_'+material,'bridge',material,material==='ceramic'?'Ceramic bridge':'Zirconia bridge',material==='ceramic'?'Bridge céramique':'Bridge zircone',bridgeReason,bridgeFr,!supports||c.supports==='unfavorable'||!!missingTemplate||(presentTemplates&&supports?.some(f=>!presentTemplates.has(f))),{supports});
  add('implant','implant','ceramic','Implant + ceramic crown','Implant + couronne céramique','Bone, oral health and medical assessment required. Preview covers the first site only.','Bilan osseux, buccal et médical requis. Aperçu du premier site uniquement.',!missing.length||c.implant==='unfavorable'||(presentTemplates&&!presentTemplates.has(missing[0])),{targets:missing.slice(0,1),multi:missing.length>1});
  const partialReason='Removable option to discuss after examination, support and tissue assessment.',partialFr='Option amovible à discuter après examen des appuis et des tissus.';
  add('pap_acrylic','pap','composite','Acrylic partial denture','PAP résine',partialReason,partialFr,!missing.length||!enough||missing.length>12||!!missingTemplate,{style:'acrylic'});
  add('pap_metal','pap','composite','Metal framework partial','PAP à châssis métallique',partialReason,partialFr,!missing.length||!enough||missing.length>12||!!missingTemplate,{style:'metal'});
  add('valplast','valplast','composite','Flexible partial · Valplast-style','PAP flexible · style Valplast','Nylon-style visual model. Material choice and design need assessment; no brand certification.','Modèle visuel de type nylon. Matériau et conception à évaluer ; sans certification de marque.',!missing.length||!enough||missing.length>12||!!missingTemplate);
 }else if(issue==='fracture'){
  const reason='Remaining tooth structure and restorability require clinical assessment.',fr='Structure dentaire résiduelle et restaurabilité à évaluer cliniquement.';
  add('repair','repair','composite','Composite edge repair','Reconstitution composite',reason,fr,c.structure==='unfavorable'||S.scan?.kind!=='sample'||!!S.scan?.data?.bridgeCase||S.conditions[S.selected]!=='broken',{targets:[S.selected]});
  for(const material of ['ceramic','zirconia'])add('crown_'+material,'crown',material,material==='ceramic'?'Ceramic crown':'Zirconia crown',material==='ceramic'?'Couronne céramique':'Couronne zircone',reason,fr,c.structure==='unfavorable'||missing.includes(S.selected),{targets:[S.selected]});
 }else for(const material of ['composite','ceramic'])add('veneer_'+material,'veneer',material,material==='ceramic'?'Ceramic veneer':'Composite veneer',material==='ceramic'?'Facette céramique':'Facette composite','Enamel, indication, preparation and occlusion need assessment.','Émail, indication, préparation et occlusion à évaluer.',missing.includes(S.selected),{targets:[S.selected]});
 return {issue,missing,classification:classifyMissing(missing,S.arch,c.includeThird),options};
}
export function quote(restorations,p){
 validatePlanning(p);const lines=[],add=(key,qty,sites=[])=>{if(qty)lines.push({key,qty,unit:p.fees[key],amount:p.fees[key]*qty,sites});};
 for(const r of restorations){const targets=r.targets??[r.fdi],sites=r.sites??[r.fdi];
  if(r.type==='bridge')add('crown_'+r.material,sites.length,sites);
  else if(r.type==='implant'){add('implant',1,[r.fdi]);add('crown_'+r.material,1,[r.fdi]);}
  else if(r.type==='pap'||r.type==='valplast'){add(r.type==='pap'?'pap_'+(r.options?.style??'acrylic'):'valplast',1,targets);add('denture_tooth',targets.length,targets);}
  else add(r.type==='repair'?'repair':r.type+'_'+r.material,1,[r.fdi]);
 }
 if(p.extras.consultation)add('consultation',1);if(p.extras.imaging)add('imaging',1);add('provisional',p.extras.provisional);
 if(lines.some(l=>!Number.isFinite(l.amount)))throw new Error('Unsupported fee item.');
 const subtotal=lines.reduce((sum,l)=>sum+l.amount,0),discount=Math.round(subtotal*p.discount/100);return {lines,subtotal,discount,total:subtotal-discount};
}
export function prospective(option,p){return quote([{type:option.type,material:option.material,fdi:option.targets[0],targets:option.targets,sites:option.type==='bridge'?[...(option.supports??[]),...option.targets]:option.targets,options:{style:option.style??'acrylic'}}],{...p,extras:{consultation:false,imaging:false,provisional:0},discount:0});}
