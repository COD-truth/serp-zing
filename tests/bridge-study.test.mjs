import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {geometryFromData} from '../dist/assets/geometry.mjs';
import {validateGeometryData} from '../dist/assets/model.mjs';
import {ridgeSurface} from '../dist/assets/bridge-ridge.mjs';

const bytes=await readFile(new URL('../dist/assets/bridge-study/model.json.gz',import.meta.url));
const m=JSON.parse(gunzipSync(bytes));
function closed(part){
 validateGeometryData(part);const edges=new Map();
 for(let i=0;i<part.indices.length;i+=3)for(let j=0;j<3;j++){
  let a=part.indices[i+j],b=part.indices[i+(j+1)%3];if(a>b)[a,b]=[b,a];const k=a+','+b;edges.set(k,(edges.get(k)||0)+1);
 }
 assert.ok([...edges.values()].every(n=>n===2),'Every crown or retainer surface edge must meet two faces');
}
test('focused study retains source attribution and separates illustrative reconstructions from the measured scan',async()=>{
 const source=JSON.parse(await readFile(new URL('../dist/assets/bridge-scan.json',import.meta.url)));
 assert.equal(m.source.sourceCommit,source.metadata.sourceCommit);assert.equal(m.source.license,'CC BY 4.0');assert.deepEqual(m.supports,[45,47]);assert.deepEqual(m.targets,[46]);
 assert.match(m.notice,/reconstructed/);assert.match(m.notice,/No preparation, internal fit, contact or bite validation/);assert.ok(!source.faceLabels.includes(46));
 assert.deepEqual(m.teeth.map(p=>p.fdi),[44,45,46,47]);assert.deepEqual(m.connectors.map(c=>c.between),[[47,46],[46,45]]);
});
test('focused case has closed crowns and continuous hollow retainer shells with distinct prepared cores',()=>{
 m.teeth.forEach(closed);m.retainers.forEach(closed);
 assert.deepEqual(m.retainers.map(p=>p.fdi),[45,47]);assert.deepEqual(m.cores.map(p=>p.fdi),[45,47]);
 for(const core of m.cores){closed(core);const crown=geometryFromData(m.teeth.find(t=>t.fdi===core.fdi)),inside=geometryFromData(core);inside.computeBoundingBox();crown.computeBoundingBox();assert.ok(crown.boundingBox.containsBox(inside.boundingBox));crown.dispose();inside.dispose();}
});
test('refined demonstration pontic underside stays above the teaching ridge across the inspected area',()=>{
 const gum=geometryFromData(m.tissue),pontic=geometryFromData(m.teeth.find(p=>p.fdi===46)),tissue=ridgeSurface(gum,1),base=ridgeSurface(pontic,-1);let count=0,min=Infinity;
 for(let x=18;x<26;x+=.16)for(let z=-4;z<3;z+=.16){const a=base(x,z),b=tissue(x,z);if(a!==undefined&&b!==undefined){count++;min=Math.min(min,a-b);}}
 assert.ok(count>2000);assert.ok(min>=.05,'Pontic surface must not intersect the teaching ridge; sampled minimum '+min);
 gum.dispose();pontic.dispose();
});
test('all computed case views are packaged from the exact interactive model',async()=>{
 const digest=createHash('sha256').update(bytes).digest('hex'),views=JSON.parse(await readFile(new URL('../dist/assets/bridge-study/views.json',import.meta.url)));
 assert.equal(views.modelSha256,digest);
 for(const mode of ['before','after','isolated','lifted'])for(const view of ['hero','gumline','top']){
  const key=mode+'-'+view+'-A2';assert.deepEqual(Object.keys(views.views[key]).sort(),['45','46','47']);
  const image=await readFile(new URL('../dist/assets/bridge-study/'+key+'.webp',import.meta.url));assert.equal(image.toString('ascii',8,12),'WEBP');assert.ok(image.length>10000);
 }
});
