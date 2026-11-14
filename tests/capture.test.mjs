import test from 'node:test';
import assert from 'node:assert/strict';
import {photoWarnings,cameraConstraints} from '../dist/assets/capture-core.mjs';
import {validateCase} from '../dist/assets/photo-core.mjs';
import {mountGuidedCamera} from '../dist/assets/guided-camera.mjs';
const frame=(value,w=48,h=36)=>({width:w,height:h,data:Uint8ClampedArray.from({length:w*h*4},(_,i)=>i%4===3?255:value((i>>2)%w,Math.floor((i>>2)/w)))});
test('review flags darkness, clipped highlights and low detail',()=>{
 assert.deepEqual(photoWarnings(frame(()=>20)),['dark','soft']);
 assert.deepEqual(photoWarnings(frame(()=>255)),['highlights','soft']);
 assert.deepEqual(photoWarnings(frame((x,y)=>100+(x+y)%2*67)),[]);
});
test('upper-only case v2 reopens and legacy v1 cannot interpret it as an older view',()=>{
 const c={format:'serp-zing-photo-case',version:2,photos:{face:null,mouth:null,upper:{image:'data:image/jpeg;base64,/9j/2Q==',edits:[]}},alias:'Sample',notes:'',fee:null,demo:false,treatment:'discussion'};
 assert.deepEqual(validateCase(JSON.parse(JSON.stringify(c))),c);assert.throws(()=>validateCase({...c,version:1}));
});
test('camera review rotates a still, releases hardware and prevents practice images entering a case',async()=>{
 const globals=['document','window','navigator','fetch'],descs=globals.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
 const nodes=new Map(),saves=[];let resolveCamera,stops=0;
 const ctx={translate(){},scale(){},rotate(){},drawImage(){},setTransform(){},fillRect(){},getImageData:()=>frame(()=>120,240,160)};
 const element=()=>({dataset:{},open:false,readyState:4,width:640,height:480,videoWidth:640,videoHeight:480,showModal(){this.open=true;},close(){this.open=false;},getContext:()=>ctx,setAttribute(){},addEventListener(){},focus(){},play:async()=>{}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
 const stream={getTracks:()=>[{stop:()=>stops++}],getVideoTracks:()=>[{}]};
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:element,addEventListener(){}}});
 Object.defineProperty(globalThis,'window',{configurable:true,value:{addEventListener(){}}});
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia(c){assert.deepEqual(c,cameraConstraints('upper'));return new Promise(r=>{resolveCamera=r;});}}}});
 Object.defineProperty(globalThis,'fetch',{configurable:true,value:async()=>({ok:true,blob:async()=>new Blob(['model'])})});
 try{
  const ui=mountGuidedCamera({get,tr:(_f,e)=>e,viewName:k=>k,normalizeImage:(i,c)=>({base:{width:c?.[2]??i.width,height:c?.[3]??i.height}}),decodeImage:async()=>({base:{width:640,height:480}}),save:(k,p)=>{saves.push([k,p.base]);return true;}});
  ui.open('upper');get('captureStart').onclick();resolveCamera(stream);await flush();
  get('takePhoto').onclick();assert.equal(stops,1);assert.equal(get('captureStill').hidden,false);
  get('captureRotate').onclick();get('captureUse').onclick();assert.deepEqual(saves,[['upper',{width:480,height:640}]]);
  ui.open('upper');get('captureStart').onclick();get('captureClose').onclick();resolveCamera(stream);await flush();assert.equal(stops,2);
  await ui.openFile('mouth',{size:1});assert.equal(get('captureUse').hidden,false);get('captureUse').onclick();assert.equal(saves.at(-1)[0],'mouth');
  ui.open('upper');await get('capturePractice').onclick();
  assert.equal(get('practiceMode').hidden,false);
  assert.equal(get('captureUse').hidden,true);
  get('captureUse').onclick();get('captureNext').onclick();
  assert.equal(saves.length,2);
  get('practiceToggle').onclick();assert.match(get('practiceToggle').textContent,/poor lighting/);
  get('captureClose').onclick();ui.open('upper');assert.equal(get('practiceMode').hidden,true);
 }finally{globals.forEach((k,i)=>{if(descs[i])Object.defineProperty(globalThis,k,descs[i]);else delete globalThis[k];});}
});
