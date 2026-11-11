import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultPlanning,validatePlanning,parseMissing,classifyMissing,boundedSupports,treatmentOptions,quote,prospective} from '../dist/assets/planning.mjs?v=0.8';
import {buildPlan,validatePlan} from '../dist/assets/model.mjs';
import {catalog,setLanguage,translateText} from '../dist/assets/i18n.mjs?v=0.9';
const S={scan:{kind:'sample'},arch:'lower',selected:46,conditions:{46:'missing',38:'missing'}};
test('charted spaces distinguish bounded, unilateral/bilateral distal and midline cases; third molars excluded',()=>{
 assert.equal(classifyMissing([46,38],'lower').class,'III');assert.deepEqual(boundedSupports([46],'lower'),[47,45]);
 assert.equal(classifyMissing([47,46],'lower').class,'II');assert.equal(classifyMissing([47,37],'lower').class,'I');
 assert.equal(classifyMissing([11,21],'upper').class,'IV');assert.equal(classifyMissing([11,21,16],'upper').class,'III');assert.equal(classifyMissing([11,21,16],'upper').modifications,1);
 assert.equal(classifyMissing([17,16,26],'upper').modifications,1);assert.equal(classifyMissing([18],'upper').class,null);
 assert.equal(classifyMissing([17,16,15,14,13,12,11,21,22,23,24,25,26,27],'upper').class,'edentulous');
 assert.equal(boundedSupports([47,46],'lower'),null);assert.equal(boundedSupports([46,44],'lower'),null);
});
test('options use entered findings and decline unsuitable preview patterns without declaring suitability',()=>{
 const p=defaultPlanning();let o=treatmentOptions(S,p);assert.deepEqual(o.missing,[46]);assert.equal(o.classification.class,'III');assert.equal(o.options.find(o=>o.id==='bridge_ceramic').disabled,false);
 p.context.supports='unfavorable';assert.equal(treatmentOptions(S,p).options.find(o=>o.type==='bridge').disabled,true);
 p.context.implant='unfavorable';assert.equal(treatmentOptions(S,p).options.find(o=>o.type==='implant').disabled,true);
 const free={...S,conditions:{47:'missing',46:'missing'}};assert.equal(treatmentOptions(free,defaultPlanning()).options.find(o=>o.type==='bridge').disabled,true);assert.equal(treatmentOptions(free,defaultPlanning()).options.find(o=>o.type==='pap').disabled,false);
 const fracture={...S,selected:41,conditions:{41:'broken'}};assert.equal(treatmentOptions(fracture,defaultPlanning()).options[0].type,'repair');
 assert.equal(treatmentOptions({...fracture,scan:{kind:'local'}},{...defaultPlanning(),context:{...defaultPlanning().context,issue:'fracture'}}).options[0].disabled,true);
});
test('bridge counts pontics and both supports; implants add crown exactly once; PAP counts base and replacement teeth',()=>{
 const p=defaultPlanning();assert.equal(quote([{type:'bridge',material:'ceramic',sites:[47,46,45],targets:[46]}],p).total,360000);
 const implant=quote([{type:'implant',material:'ceramic',fdi:46}],p);assert.equal(implant.total,570000);assert.deepEqual(implant.lines.map(l=>l.qty),[1,1]);
 assert.equal(quote([{type:'pap',options:{style:'metal'},targets:[46,45,36,35]}],p).total,240000);
 assert.equal(quote([{type:'valplast',targets:[46]}],p).total,190000);
 p.extras={consultation:true,imaging:true,provisional:3};p.discount=10;const q=quote([{type:'bridge',material:'ceramic',sites:[47,46,45]}],p);assert.equal(q.subtotal,420000);assert.equal(q.discount,42000);assert.equal(q.total,378000);
 const option=treatmentOptions(S,p).options[0];assert.equal(prospective(option,p).total,360000);assert.equal(quote([],defaultPlanning()).total,0);
});
test('invalid fee inputs and local chart entries cannot produce negative or nonfinite estimates',()=>{
 for(const fee of [-1,NaN,Infinity,1.2,100000001]){const p=defaultPlanning();p.fees.repair=fee;assert.throws(()=>quote([],p),/Invalid/);}
 for(const d of [-1,101,Infinity]){const p=defaultPlanning();p.discount=d;assert.throws(()=>validatePlanning(p),/Invalid/);}
 assert.deepEqual(parseMissing('46, 45; 36','lower'),[46,45,36]);for(const text of ['11','46,46','x','46,'])assert.throws(()=>parseMissing(text,'lower'));
});
test('planning state persists alongside an empty scan plan; old plans remain accepted and malformed fees rejected',()=>{
 const scan={key:'sample',name:'sample',kind:'sample'},p=defaultPlanning();p.fees.crown_ceramic=135000;p.context.supports='reviewed';p.confirmed=true;
 const plan=buildPlan(scan,[],[0,0,0,1],'#c4847e',.35,{},p);validatePlan(plan,scan);assert.equal(plan.planning.fees.crown_ceramic,135000);p.fees.crown_ceramic=1;assert.equal(plan.planning.fees.crown_ceramic,135000);
 const bad=structuredClone(plan);bad.planning.fees.implant=-2;assert.throws(()=>validatePlan(bad,scan));delete bad.planning;validatePlan(bad,scan);
});
test('French and English cover static controls, dynamic build labels, import errors and clinical limits',()=>{
 setLanguage('fr');for(const en of ['Plan & estimate','Repair edge','Practice fees','Print / save PDF','Bridge preview needs 1–4 consecutive missing teeth with a tooth on each side. Other gap patterns can be previewed with PAP.'])assert.notEqual(translateText(en),en);
 assert.equal(translateText('Build Bridge'),'Créer Bridge');assert.equal(translateText('Reconstruct crown · 11'),'Reconstruire la couronne · 11');assert.equal(translateText('Tooth 11 · upper incisor'),'Dent 11 · supérieur incisive');
 assert.ok(Object.values(catalog).every(v=>typeof v==='string'&&v.length));setLanguage('en');assert.equal(translateText('Repair edge'),'Repair edge');
});


test('preview choices exclude sites with no available reference geometry',()=>{const p=defaultPlanning();p.context.includeThird=true;const state={...S,scan:{kind:'sample',originals:new Map([[47,{}],[46,{}],[45,{}]])}};assert.equal(treatmentOptions(state,p).options.find(o=>o.type==='pap').disabled,true);});
