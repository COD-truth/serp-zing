import test from 'node:test';
import assert from 'node:assert/strict';
import {adaptEnamelPixels,readEnamelReference,enamelPhotoDetail} from '../dist/assets/enamel-photo.mjs';
import {validatePhotoAppliance} from '../dist/assets/photo-prosthesis.mjs';
const rgba=(...colors)=>new Uint8ClampedArray(colors.flatMap(([count,...p])=>Array.from({length:count},()=>p).flat()));
test('neighbor sampling rejects red gum, dark gaps and clipped highlights',()=>{
 const tooth=[33,213,183,141,255],noise=[[23,170,75,69,255],[15,253,253,253,255],[12,32,14,11,255]];
 assert.deepEqual(readEnamelReference(rgba(tooth,...noise)),readEnamelReference(rgba(tooth)));
 assert.equal(readEnamelReference(rgba(...noise)),null);
});
test('color matching retains highlights, alpha, and components that are not enamel',()=>{
 const colors=[[1,205,183,154,255],[1,249,247,239,255],[1,164,71,80,255],[1,0,0,0,0]];
 const data=rgba(...Array.from({length:20},()=>colors).flat()),before=Array.from(data.slice(0,16));
 adaptEnamelPixels(data,{y:173,rg:24,gb:26,contrast:33},[0,0,0],true);
 assert.ok(data[0]<before[0]&&data[4]-data[0]>=before[4]-before[0]);
 assert.deepEqual(Array.from(data.slice(8,16)),before.slice(8,16));
 assert.equal(data[3],255);
 const detail=enamelPhotoDetail(rgba([23,190,169,142,255],[1,235,219,191,255],[25,190,169,142,255]),7);
 assert.ok(detail.deltas[23]>0);
});
test('new photo plans preserve anatomy and their enamel point without breaking older cases',()=>{
 const old={type:'crown',shade:'A2',arch:'upper',angle:'front',a:[.3,.4],b:[.4,.4],scale:1,height:1,rotation:0,opacity:1};
 assert.deepEqual(validatePhotoAppliance(old),old);
 const p={...old,anatomy:'anterior',enamelPoint:[.26,.47]};
 assert.deepEqual(validatePhotoAppliance(p),p);
 assert.throws(()=>validatePhotoAppliance({...p,enamelPoint:[.26,-1]}));
});
