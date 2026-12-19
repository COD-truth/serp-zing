import test from 'node:test';
import assert from 'node:assert/strict';
import {checkPath,checkContent,findProblems,trackedFiles,readFromRoot} from '../scripts/check-repo-hygiene.mjs';
const bytes=text=>Buffer.from(text,'latin1');
// Fake credentials are assembled at run time so this file never contains one.
const fake={
 github:'ghp_'+'a1B2c3D4'.repeat(5),
 aws:'AKIA'+'ABCDEFGH12345678',
 key:'-----BEGIN '+'OPENSSH PRIVATE KEY-----'
};
test('blocks exported cases, raw photographs, scans and key files',()=>{
 for(const path of ['serp-zing-dossier-photo.json','tmp/serp-zing-dossier-photo (2).json','calibration/cases/c01/after.jpg','private/notes.txt','patients/p1.txt','IMG_0042.jpg','scan/upper.stl','scan/lower.ply','export.zip','IMG_0042.HEIC','.env','config/.env.local','keys/id_ed25519','keys/server.pem'])
  assert.ok(checkPath(path).length>0,path+' should be refused');
});
test('allows the shipped assets, documentation images and the calibration folder README',()=>{
 for(const path of ['dist/assets/demo-phone.webp','dist/assets/bridge-scan.json','dist/assets/photo-models/crown-front.webp','dist/assets/mock.png','docs/images/flow.png','offline/SERP-ZING_Studio_Photo_Hors_Ligne.html','calibration/cases/README.md','history/serp-zing-original-history.bundle','.env.example','scripts/calibrate-cases.py'])
  assert.deepEqual(checkPath(path),[],path+' should be allowed');
});
test('blocks exported photo cases and credentials by content',()=>{
 assert.ok(checkContent('notes/export.json',bytes('{"format":"serp-zing-photo-case","version":3,"demo":false}')).length);
 assert.ok(checkContent('src/a.mjs',bytes('const token="'+fake.github+'";')).length);
 assert.ok(checkContent('src/b.mjs',bytes('aws='+fake.aws)).length);
 assert.ok(checkContent('src/c.txt',bytes(fake.key+'\nabc')).length);
 assert.ok(checkContent('docs/photo.md',bytes('![x](data:image/jpeg;base64,'+'A'.repeat(30000)+')')).length);
});
test('lets the offline edition and dist embed images, and ignores ordinary text',()=>{
 assert.deepEqual(checkContent('offline/page.html',bytes('<img src="data:image/jpeg;base64,'+'A'.repeat(30000)+'">')),[]);
 assert.deepEqual(checkContent('docs/note.md',bytes('Tooth 46 and the word dossier. ghp_ alone is not a token.')),[]);
 assert.deepEqual(checkContent('tests/format.test.mjs',bytes('const sample=\'{"format":"serp-zing-photo-case","version":3}\';')),[],'source may name the export format');
 assert.deepEqual(checkContent('dist/assets/x.webp',bytes(fake.github)),[]);
});
test('findProblems reports every problem per file and skips unreadable files',()=>{
 const files={'a.jpg':bytes('x'),'b.mjs':bytes(fake.github),'ok.txt':bytes('fine')};
 const found=findProblems(['a.jpg','b.mjs','ok.txt','gone.txt'],path=>{if(!(path in files))throw new Error('missing');return files[path];});
 assert.deepEqual(found.map(f=>f.path),['a.jpg','b.mjs']);
});
test('the repository itself holds no patient data or credentials',t=>{
 const paths=trackedFiles();if(!paths)return t.skip('not a git work tree');
 assert.deepEqual(findProblems(paths,readFromRoot),[]);
});
