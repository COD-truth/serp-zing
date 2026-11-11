import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {catalog,setLanguage,startTranslation,applyTranslation,translateText} from '../dist/assets/i18n.mjs?v=0.9';
test('DOM translation changes and restores static and dynamic text without touching underlying state',()=>{
 const nodes=['Design','Build Bridge','Repair fracture · 11'].map(data=>({data,parentElement:{closest:()=>false}}));let i=0;
 const attribute={values:{title:'Front view','aria-label':'Tooth selector'},getAttribute(k){return this.values[k]??null;},setAttribute(k,v){this.values[k]=v;},closest:()=>false};
 globalThis.document={documentElement:{lang:''},body:{},createTreeWalker:()=>{i=0;return {nextNode:()=>nodes[i++]};},querySelectorAll:()=>[attribute]};
 setLanguage('fr');startTranslation();assert.deepEqual(nodes.map(n=>n.data),['Conception','Créer Bridge','Réparer la fracture · 11']);assert.equal(attribute.values.title,'Vue de face');
 nodes[1].data='Rebuild Bridge';applyTranslation();assert.equal(nodes[1].data,'Reconstruire Bridge');setLanguage('en');assert.deepEqual(nodes.map(n=>n.data),['Design','Rebuild Bridge','Repair fracture · 11']);assert.equal(attribute.values.title,'Front view');delete globalThis.document;
});
test('all substantive static interface text has a French catalog entry or documented shared vocabulary',async()=>{
 setLanguage('fr');
 const html=(await readFile(new URL('../dist/studio.html',import.meta.url),'utf8')).replace(/<script[\s\S]*?<\/script>/g,'');
 const shared=new Set(['SERP','-ZING','S','EN','Bridge · 46','Fracture · 11','PAP / flexible','PAP','Implant','Bridge','Flexible','Composite','Rotation','Occlusal','Total','0 restorations']);
 const missing=[];for(const [,raw]of html.matchAll(/>([^<>]+)</g)){const text=raw.trim();if(!/[A-Za-z]{3}/.test(text)||/^FDI\b|^\d[\d.]* XAF$/.test(text)||shared.has(text)||catalog[text]||translateText(text)!==text)continue;missing.push(text);}
 assert.deepEqual([...new Set(missing)],[]);
});
