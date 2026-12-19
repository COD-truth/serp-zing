import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readEnamelReference} from '../dist/assets/enamel-photo.mjs';
const script=resolve(dirname(fileURLToPath(import.meta.url)),'../scripts/calibrate-cases.py');
// The calibration tool is Python (numpy + Pillow). Where those are not installed these tests report a skip, not a failure.
function python(args){
 for(const exe of ['python3','python']){
  const result=spawnSync(exe,[script,...args],{encoding:'utf8',maxBuffer:64*1024*1024});
  if(!result.error)return result;
 }
 return null;
}
const missing=r=>!r||/needs numpy and Pillow/.test(r.stderr+r.stdout);

test('calibration tool self-test: colour maths, estimator, size, gum line and bookkeeping on synthetic cases',t=>{
 const result=python(['--selftest']);
 if(missing(result))return t.skip('Python with numpy and Pillow is not available');
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/All checks passed\./);
});

const read=name=>readFileSync(resolve(dirname(fileURLToPath(import.meta.url)),'..',name),'utf8');
test('the marks picker asks for exactly the marks the calibration tool requires, and stays offline',()=>{
 const html=read('tools/marks-picker.html'),py=read('scripts/calibrate-cases.py');
 const steps=[...html.slice(html.indexOf('const STEPS=['),html.indexOf('];',html.indexOf('const STEPS=[')))].join('').match(/\['([a-z_]+)',/g).map(s=>s.slice(2,-2));
 const required=py.match(/REQUIRED_MARKS = \(([^)]*)\)/)[1].match(/'([a-z_]+)'/g).map(s=>s.slice(1,-1));
 assert.deepEqual(steps.filter(k=>k!=='grey'),required,'picker steps and REQUIRED_MARKS must list the same marks in the same order');
 assert.match(html,/Content-Security-Policy" content="default-src 'none'/);
 assert.doesNotMatch(html,/https?:\/\//,'the picker must not reference any remote address');
 assert.doesNotMatch(html,/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|indexedDB/,'the picker must not send or keep photographs');
});

function mulberry32(seed){return()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
function randomPatch(rand){
 const gauss=()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand());
 const side=5+Math.floor(rand()*10),n=side*side,share=[rand(),rand(),rand(),rand()],total=share.reduce((a,b)=>a+b)+.35;
 const body=[205+gauss()*14,188+gauss()*14,158+gauss()*16];
 const clamp=x=>Math.max(0,Math.min(255,Math.round(x)));
 return Array.from({length:n},()=>{
  const pick=rand()*total;
  if(pick<share[0])return body.map(c=>clamp(c+gauss()*7));                                  // enamel
  if(pick<share[0]+share[1])return [clamp(165+gauss()*14),clamp(80+gauss()*15),clamp(80+gauss()*15)]; // gum
  if(pick<share[0]+share[1]+share[2])return [clamp(250+gauss()*3),clamp(250+gauss()*3),clamp(248+gauss()*4)]; // glare
  if(pick<share[0]+share[1]+share[2]+share[3])return [clamp(40+gauss()*15),clamp(25+gauss()*10),clamp(22+gauss()*10)]; // dark gap
  return [Math.floor(rand()*256),Math.floor(rand()*256),Math.floor(rand()*256)];            // anything else
 });
}

test('the Python estimator gives the same tooth colour as readEnamelReference on 400 random patches',t=>{
 const rand=mulberry32(20261219),patches=Array.from({length:400},()=>randomPatch(rand));
 const dir=mkdtempSync(join(tmpdir(),'serp-zing-parity-'));
 try{
  const file=join(dir,'patches.json');writeFileSync(file,JSON.stringify(patches));
  const result=python(['--parity-json',file]);
  if(missing(result))return t.skip('Python with numpy and Pillow is not available');
  assert.equal(result.status,0,result.stderr);
  const python_=JSON.parse(result.stdout);
  assert.equal(python_.length,patches.length);
  let found=0,rejected=0;
  patches.forEach((pixels,i)=>{
   const js=readEnamelReference(new Uint8ClampedArray(pixels.flatMap(p=>[...p,255]))),py=python_[i];
   if(js===null){rejected++;assert.equal(py,null,'patch '+i+': JavaScript found no enamel, Python did');return;}
   found++;assert.ok(py,'patch '+i+': Python found no enamel, JavaScript did');
   for(const key of ['y','rg','gb','contrast'])assert.ok(Math.abs(js[key]-py[key])<1e-9,'patch '+i+' '+key+': '+js[key]+' vs '+py[key]);
  });
  assert.ok(found>100&&rejected>20,'the random patches should exercise both outcomes ('+found+' found, '+rejected+' rejected)');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
