import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {repairBrokenTooth} from '../dist/assets/edge-repair.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');

// The fictional demo photo has one real broken incisor (tooth 11). Node cannot decode WebP, so Python with Pillow
// cuts out the mouth half exactly as the app does; where Python or Pillow is missing this test reports a skip.
function demoMouth(){
 const dir=mkdtempSync(join(tmpdir(),'serp-zing-demo-'));
 try{
  const out=join(dir,'mouth.rgba'),code='import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGBA");w=im.width//2\nm=im.crop((w,0,2*w,im.height))\nopen(sys.argv[2],"wb").write(m.tobytes())\nprint(m.width,m.height)';
  for(const exe of ['python3','python']){
   const r=spawnSync(exe,['-I','-c',code,join(root,'dist/assets/demo-phone.webp'),out],{encoding:'utf8'});
   if(r.error)continue;
   if(r.status!==0)return null;
   const [width,height]=r.stdout.trim().split(' ').map(Number),raw=readFileSync(out);
   return {width,height,data:new Uint8ClampedArray(raw.buffer,raw.byteOffset,raw.length)};
  }
  return null;
 }finally{rmSync(dir,{recursive:true,force:true});}
}

test('on the demo photo only the chipped corner of tooth 11 changes, and it comes back rounded',t=>{
 const image=demoMouth();
 if(!image)return t.skip('Python with Pillow (and WebP support) is not available');
 assert.equal(image.width*image.height*4,image.data.length);
 const marks={a:[.528,.388],b:[.665,.388]},result=repairBrokenTooth(image,marks);
 assert.equal(result.ok,true,String(result.reason));
 assert.ok(result.report.addedPct>3&&result.report.addedPct<12,'the rebuilt part is a small share of the tooth: '+result.report.addedPct);
 assert.ok(result.report.symmetry>=.72);
 // Put the patch back into a copy of the photo and list every pixel that differs from the original.
 const {patch}=result,copy=new Uint8ClampedArray(image.data);
 for(let y=0;y<patch.height;y++)copy.set(patch.data.subarray(y*patch.width*4,(y+1)*patch.width*4),((patch.y+y)*image.width+patch.x)*4);
 let changed=0,x0=1e9,y0=1e9,x1=-1,y1=-1;
 for(let i=0;i<copy.length;i+=4)if(copy[i]!==image.data[i]||copy[i+1]!==image.data[i+1]||copy[i+2]!==image.data[i+2]){const p=i/4,x=p%image.width,y=Math.floor(p/image.width);changed++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
 assert.ok(changed>600&&changed<4000,'changed pixels: '+changed);
 // The chip is on the lower left corner of the tooth (about x 405–465, y 512–550 in the 768 × 1024 mouth photo).
 assert.ok(x0>=395&&x1<=480&&y0>=495&&y1<=565,`changes stay at the chip: x ${x0}-${x1}, y ${y0}-${y1}`);
 // Marks given in the other order, or nudged by a few pixels, must not change the verdict.
 assert.equal(repairBrokenTooth(image,{a:marks.b,b:marks.a}).ok,true);
 assert.equal(repairBrokenTooth(image,{a:[.532,.384],b:[.661,.393]}).ok,true);
});

test('on the demo photo, a tooth with no chip is left alone',t=>{
 const image=demoMouth();
 if(!image)return t.skip('Python with Pillow (and WebP support) is not available');
 // The right central incisor's neighbour (tooth 21) is whole: the engine must say so instead of drawing something.
 const r=repairBrokenTooth(image,{a:[.675,.388],b:[.80,.388]});
 assert.ok(r.ok===false||r.report.changedPx<200,'an intact tooth is refused or hardly touched');
});
