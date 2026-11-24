import {readFile,readdir,stat} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),dist=resolve(root,'dist');
for(const [page,module] of [['studio.html','assets/app.mjs'],['index.html','assets/phone.mjs'],['index.html','assets/guided-camera.mjs'],['case-study.html','assets/case-study.mjs']]){
 const html=await readFile(resolve(dist,page),'utf8'),code=await readFile(resolve(dist,module),'utf8');
 const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length,'Duplicate UI ID in '+page);for(const m of code.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),'Missing UI element: '+m[1]);
}
async function localReference(from,value){if(/^(https?:|data:|#|mailto:)/.test(value))return;const path=resolve(dirname(from),value.split(/[?#]/)[0]);assert.ok(path===dist||path.startsWith(dist+'/'),'Reference outside deployable assets: '+value);const s=await stat(path);if(s.isDirectory())await stat(resolve(path,'index.html'));}
for(const name of ['index.html','studio.html','case-study.html','assets/credits.html']){const file=resolve(dist,name),text=await readFile(file,'utf8');for(const m of text.matchAll(/(?:href|src)="([^"]+)"/g))await localReference(file,m[1]);}
for(const name of await readdir(resolve(dist,'assets'))){if(!name.endsWith('.mjs'))continue;const file=resolve(dist,'assets',name),text=await readFile(file,'utf8');for(const m of text.matchAll(/from ['"](\.\/[^'"]+)['"]/g))await localReference(file,m[1]);const result=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);}
const manifest=JSON.parse(await readFile(resolve(root,'.openai/hosting.json'),'utf8'));assert.equal(manifest.project_id,'appgprj_6acc0a64b8108191b7b4d9a6c81a126a');assert.equal(manifest.static.directory,'dist');
console.log('Application syntax, DOM bindings, static links/imports and retained Site identity pass.');
