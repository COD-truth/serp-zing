import {bindBridgeInspection} from './bridge-inspection.mjs?v=0.20';
import {VIEWS,SHADES,MAX_EDGE,MAX_IMAGE_BYTES,MAX_CASE_BYTES,clamp,fitPhoto,imagePoint,validPoint,validMask,validateCase,validateEdit,validateRepair,validateCopy,validatePlan,PLAN_TEETH,SPAN_ORDER,AUTO_ORDER,treatmentOptions,MAX_COPIES,tintPixels,SCAN_LIBRARY} from './photo-core.mjs?v=0.33';
import {emptyPhotos,photoBlobForDecode} from './capture-core.mjs?v=0.17';
import {PHOTO_APPLIANCES,validatePhotoAppliance,photoAppliancePose,drawPhotoAppliance} from './photo-prosthesis.mjs?v=0.17';
import {bridgeGuidePositions,createPhotoMeshRenderer} from './photo-mesh-sprites.mjs?v=0.20';
import {mountGuidedCamera} from './guided-camera.mjs?v=0.17';
import {enamelBandLevel,enamelPhotoDetail,readEnamelProfile,readEnamelReference} from './enamel-photo.mjs?v=0.24';
import {repairBrokenTooth,repairByEdge,REPAIR_REASONS} from './edge-repair.mjs?v=0.23';
import {copyTooth,COPY_REASONS} from './tooth-copy.mjs?v=0.25';
import {photoColours,crownColours,scaleTeeth,restoreTooth,restoreSpan,spanTeeth,toothFrame,fittedOutline,naturalRatio} from './treatment.mjs?v=0.33';
import {useNetwork,hasNetwork} from './tooth-finder.mjs?v=0.33';
import {scanPhoto,toothNumber} from './photo-scan.mjs?v=0.33';
import {drawTreatment,straightEnough} from './auto.mjs?v=0.33';
const $=id=>document.getElementById(id),canvas=$('photoCanvas'),viewport=$('photoViewport');
const S={photos:emptyPhotos(),view:'face',compare:'before',split:.5,zoom:1,pan:[0,0],tool:'idle',draft:[],selected:null,expanded:false,busy:false,demo:false,gallery:false,applianceStart:null,repairEdge:[],copyMarks:[],copyIndex:null,planMarks:[],planIndex:null,spanMarks:[],spanIndex:null,spanOption:null,applianceOutside:'front',bridgeGuides:true};
let lang='fr',renderFrame=0,rect=null,drag=null,toastTimer;
try{lang=localStorage.getItem('prosthosmile-language')==='en'?'en':'fr';}catch{}
const tr=(fr,en)=>lang==='fr'?fr:en;
const words=[...document.querySelectorAll('[data-en]')].map(el=>[el,el.textContent,el.dataset.en]);
const current=()=>S.photos[S.view];
const PHOTO_MESH_INLINE={};
const photoMeshes=createPhotoMeshRenderer({resolve:key=>PHOTO_MESH_INLINE[key]??'./assets/photo-models/'+key+'.webp?v=0.19',onReady:()=>{for(const p of Object.values(S.photos))if(p?.prosthesis)p.edited=null;queueDraw();if($('applianceDialog').open)renderApplianceOutside();}});
const activeEdit=()=>S.selected===null?null:current()?.edits[S.selected];
const viewName=key=>key==='face'?tr('Sourire de face','Front smile'):key==='upper'?tr('Arcade supérieure · miroir','Upper arch · mirror'):tr('Vue en bouche','Inside the mouth');
const el=(tag,value,cls)=>{const node=document.createElement(tag);if(value!==undefined)node.textContent=value;if(cls)node.className=cls;return node;};
function toast(fr,en){const box=$('photoToast');box.textContent=tr(fr,en);box.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.hidden=true,4800);}
function textLanguage(){document.documentElement.lang=lang;document.title=tr('SERP-ZING · Consultation photo','SERP-ZING · Photo consultation');for(const [node,fr,en]of words)node.textContent=tr(fr,en);$('photoLang').textContent=tr('EN','FR');$('photoLang').setAttribute('aria-label',tr('Switch to English','Passer en français'));renderGallery();guidedCamera.update();refresh();}
function photoCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
const enamelCache=new WeakMap();
function photoEnamel(base,a){
 const w=base.width,h=base.height,pose=photoAppliancePose({...a,scale:1,rotation:0},w,h),manual=a.enamelPoint;
 const key=(manual?manual.join(',')+'|':'')+[a.type,a.arch,a.angle,a.anchor,a.height,...a.a,...a.b].join(',');
 const cached=enamelCache.get(base);if(cached?.key===key)return cached.result;
 const patch=photoCanvas(manual?12:24,12),g=patch.getContext('2d',{willReadFrequently:true});
 const size=Math.max(5,Math.min(44,pose.width*(manual?.12:.26))),x1=Math.cos(pose.angle),y1=Math.sin(pose.angle),direction=a.arch==='upper'?1:-1;
 const sideOffset=a.type==='bridge'?.83:.74;
 const points=manual?[[manual[0]*w,manual[1]*h]]:[-1,1].map(side=>{
  const u=side*sideOffset*pose.width,v=a.angle==='front'&&a.anchor?direction*pose.width*(a.type==='bridge'?.17:.31):0;
  return [pose.x+x1*u-y1*v,pose.y+y1*u+x1*v];
 });
 for(const [i,[x,y]] of points.entries()){
  // Leave off-image samples transparent instead of substituting border pixels.
  if(x-size/2>=0&&x+size/2<=w&&y-size/2>=0&&y+size/2<=h)g.drawImage(base,x-size/2,y-size/2,size,size,i*12,0,12,12);
 }
 const result=readEnamelReference(g.getImageData(0,0,patch.width,patch.height).data);
 if(result&&manual){const detail=photoCanvas(28,28),ctx=detail.getContext('2d',{willReadFrequently:true}),x=points[0][0],y=points[0][1],sample=Math.max(12,pose.width*.53);
  if(x-sample/2>=0&&x+sample/2<=w&&y-sample/2>=0&&y+sample/2<=h){ctx.drawImage(base,x-sample/2,y-sample/2,sample,sample,0,0,28,28);result.detail=enamelPhotoDetail(ctx.getImageData(0,0,28,28).data,28);}}
 if(result&&a.angle==='front'&&a.anchor&&PROFILE_TYPES.has(a.type)){const profile=photoNeighbourProfile(base,a,pose,manual,photoMeshes.extent(a,pose));if(profile)result.profile=profile;}
 enamelCache.set(base,{key,result});return result;
}
// How bright the neighbouring teeth are from the gum margin down to the biting edge. The crown is lit the same way, so it does not
// look like a separate picture laid over the photograph.
const PROFILE_TYPES=new Set(['crown','implant','veneer']),PROFILE_HEIGHTS=[.08,.2,.35,.5,.65,.8,.92];
function photoNeighbourProfile(base,a,pose,manual,extent){
 if(!(extent>8))return null;
 const w=base.width,h=base.height,x1=Math.cos(pose.angle),y1=Math.sin(pose.angle),direction=a.arch==='upper'?1:-1;
 const size=Math.max(5,Math.min(30,pose.width*.17)),patch=photoCanvas(12,12),g=patch.getContext('2d',{willReadFrequently:true});
 const sides=manual?[(manual[0]*w-pose.x)*x1+(manual[1]*h-pose.y)*y1]:[-1,1].map(side=>side*.74*pose.width);
 const bands=PROFILE_HEIGHTS.map(f=>{
  let sum=0,red=0,yellow=0,count=0;
  for(const u of sides){
   const v=direction*f*extent,cx=pose.x+x1*u-y1*v,cy=pose.y+y1*u+x1*v;
   if(cx-size/2<0||cx+size/2>w||cy-size/2<0||cy+size/2>h)continue;
   g.clearRect(0,0,12,12);g.drawImage(base,cx-size/2,cy-size/2,size,size,0,0,12,12);
   const level=enamelBandLevel(g.getImageData(0,0,12,12).data);if(level){sum+=level.L*level.n;red+=level.a*level.n;yellow+=level.b*level.n;count+=level.n;}
  }
  return count>=10?{f,L:sum/count,a:red/count,b:yellow/count,n:count}:null;
 });
 return readEnamelProfile(bands.filter(Boolean));
}
async function decodeImage(blob){
 if(!blob?.size)throw new Error('photo-format');
 if(blob.size>MAX_IMAGE_BYTES)throw new Error('photo-large');
 blob=await photoBlobForDecode(blob);
 if(globalThis.createImageBitmap)try{return await createImageBitmap(blob,{imageOrientation:'from-image'});}catch{}
 const url=URL.createObjectURL(blob),img=new Image();try{img.src=url;await img.decode();return img;}finally{URL.revokeObjectURL(url);}
}
function normalizeImage(image,crop){
 const w=image.naturalWidth??image.width,h=image.naturalHeight??image.height,[x,y,cw,ch]=crop??[0,0,w,h];
 if(!Number.isFinite(cw)||!Number.isFinite(ch)||cw<160||ch<160||w*h>80000000)throw new Error('photo-size');
 const scale=Math.min(1,MAX_EDGE/Math.max(cw,ch)),base=photoCanvas(Math.round(cw*scale),Math.round(ch*scale)),g=base.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,base.width,base.height);g.imageSmoothingQuality='high';g.drawImage(image,x,y,cw,ch,0,0,base.width,base.height);
 const thumb=photoCanvas(180,Math.round(180*base.height/base.width));thumb.getContext('2d').drawImage(base,0,0,thumb.width,thumb.height);
 return {base,thumb:thumb.toDataURL('image/jpeg',.75),edits:[],prosthesis:null,repair:null,fix:null,copies:[],copyFits:[],plan:{scaling:0,teeth:[]},stage:3,edited:null};
}
async function withImage(blob,fn){const image=await decodeImage(blob);try{return fn(image);}finally{image.close?.();}}
function pointsPath(g,points,w,h,ox=0,oy=0,close=true){g.beginPath();points.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](ox+x*w,oy+y*h));if(close)g.closePath();}
function shapePatch(g,base,e,box){
 const [x,y,w,h]=box,desired=SHADES[e.shade],src=e.source;let rgb=desired.slice();
 if(src){const c=photoCanvas(1,1),p=c.getContext('2d',{willReadFrequently:true}),sx=clamp(src[0]*base.width-3,0,base.width-6),sy=clamp(src[1]*base.height-3,0,base.height-6);p.drawImage(base,sx,sy,6,6,0,0,1,1);const data=p.getImageData(0,0,1,1).data;rgb=rgb.map((v,i)=>Math.round(v*.14+data[i]*.86));}
 const color=(lift)=>'rgb('+rgb.map(v=>Math.round(clamp(v+lift,0,255))).join(',')+')',grad=g.createLinearGradient(x,y,x+w*.38,y+h);grad.addColorStop(0,color(-5));grad.addColorStop(.55,color(7));grad.addColorStop(1,color(-16));
 g.globalAlpha=e.amount;g.fillStyle=grad;g.fillRect(x,y,w,h);
 if(src){const sw=Math.min(w*.75,base.width*.045),sh=Math.min(h*.85,base.height*.032),sx=clamp(src[0]*base.width-sw/2,0,base.width-sw),sy=clamp(src[1]*base.height-sh/2,0,base.height-sh);g.globalAlpha=e.amount*.34;g.drawImage(base,sx,sy,sw,sh,x,y,w,h);}
}
const hasPreview=p=>!!(p?.prosthesis||p?.edits.length||p?.repair||p?.copies.length||p?.plan.scaling||p?.plan.teeth.length||p?.plan.spans?.length||p?.plan.auto?.show);
// Rebuilds only the broken part of one tooth from the tooth's own enamel (edge-repair.mjs). The dentist taps three points on the
// missing edge (start of the break, corner tip, end of the break); a saved case may also hold the older two gum-line marks.
// The answer is kept with the photo and recomputed only when the marks or the photo change.
function repairFor(p){
 if(!p?.repair)return null;
 const r=p.repair,key=r.edge?'e|'+[r.edge.p,r.edge.tip,r.edge.q].join('|'):r.a.join(',')+'|'+r.b.join(',');
 if(p.fix?.key===key)return p.fix;
 const {base}=p,image=base.getContext('2d',{willReadFrequently:true}).getImageData(0,0,base.width,base.height);
 let result;try{result=r.edge?repairByEdge(image,r.edge):repairBrokenTooth(image,r);}catch{result={ok:false,reason:r.edge?'edge-invalid':'tooth-shape'};}
 return p.fix={key,...result};
}
const repairMessage=reason=>REPAIR_REASONS[reason]??REPAIR_REASONS['tooth-shape'];
// Each missing tooth is copied in turn, so an earlier copy or a repaired tooth can serve as the matching tooth of the next one.
function drawCopies(g,p){
 p.copyFits=[];
 for(const c of p.copies){
  let fit;try{fit=copyTooth(g.getImageData(0,0,p.base.width,p.base.height),c,c);}catch{fit={ok:false,reason:'donor-outline'};}
  if(fit.ok)g.putImageData(new ImageData(fit.patch.data,fit.patch.width,fit.patch.height),fit.patch.x,fit.patch.y);
  p.copyFits.push(fit.ok?{ok:true,shape:fit.shape,frame:fit.frame}:fit);
 }
}
// Healthy enamel used for composites and crowns: the mouth half of the app's own fictional photo.
let library=null;
async function loadLibrary(){
 if(library)return library;
 const r=await fetch('./assets/demo-phone.webp');if(!r.ok)throw new Error('library');
 library=await withImage(await r.blob(),image=>{const w=image.width/2,h=image.height,c=photoCanvas(w,h),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(image,w,0,w,h,0,0,w,h);return g.getImageData(0,0,w,h);});
 return library;
}
// The small network that finds teeth. It is loaded once, on the first scan.
async function loadFinder(){
 if(hasNetwork())return;const [a,b]=await Promise.all([fetch('./assets/teeth-net.json?v=0.33'),fetch('./assets/teeth-net.bin?v=0.33')]);if(!a.ok||!b.ok)throw new Error('library');useNetwork(await a.json(),await b.arrayBuffer());
}
const pixelsOf=c=>c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height);
const optionKey=o=>o.id+':'+o.from+'-'+o.to;
const isLow=p=>p?.plan.auto?.arch==='lower';
// a makeover is offered for upper front teeth that stand in one row
const autoOptions=p=>{if(!p?.plan.auto)return [];const L=treatmentOptions(p.plan.status,p.plan.auto.seen);return L.some(o=>o.id==='veneer')&&(isLow(p)||!hasNetwork()||!scanOf(p).ok||!straightEnough(p.scan,L.find(o=>o.id==='veneer').teeth))?L.filter(o=>o.id!=='veneer'):L;};
function scanOf(p){ // the scan with the numbers and marks as corrected by the dentist
 if(!p.scan){p.scan=scanPhoto(pixelsOf(p.base),{arch:isLow(p)||p.scanLow?'lower':'upper'});}
 if(!p.scan.ok)return p.scan;const seen=p.plan.auto?.seen;if(seen?.length===p.scan.upper.length)p.scan.upper.forEach((t,i)=>{t.n=seen[i];});return p.scan;
}
function autoPicture(p,im,key){
 const o=autoOptions(p).find(o=>optionKey(o)===key);if(!o||!library||!hasNetwork())return null;const at=JSON.stringify([key,im.width,p.plan.auto.seen,p.plan.auto.arch,p.plan.auto.light,p.plan.auto.tone,p.plan.status,p.plan.scaling,p.plan.spots,p.plan.keeps,p.plan.teeth,p.repair,p.copies]);
 p.autoShots??=new Map();if(p.autoShots.has(at))return p.autoShots.get(at);
 const scan=scanOf(p);if(!scan.ok)return null;const r=drawTreatment(im,library,scan,o,p.plan.status??{},{tone:p.plan.auto.tone,light:p.plan.auto.light??1}),out=r.ok?new ImageData(r.image.data,im.width,im.height):null;
 if(p.autoShots.size>=8)p.autoShots.delete(p.autoShots.keys().next().value);p.autoShots.set(at,out);return out;
}
const planSteps=p=>[...(p.plan.scaling?[1]:[]),...(p.plan.teeth.some(t=>t.kind==='composite')?[2]:[]),...(p.plan.teeth.some(t=>t.kind==='crown')||p.plan.spans?.length||p.plan.auto?.show?[3]:[])];
const stepName=n=>[tr('Aujourd’hui','Today'),tr('Détartrage','Scaling'),tr('Composites','Fillings'),current()?.plan.spans?.length||current()?.plan.auto?.show?(/^(white|veneer):/.test(current()?.plan.auto?.show??'')?tr('Résultat','Result'):tr('Prothèse','Prosthesis')):tr('Couronnes','Crowns')][n];
function drawPlan(g,p){
 const W=p.base.width,H=p.base.height,plan=p.plan;if(!plan.scaling&&!plan.teeth.length&&!plan.spans?.length&&!plan.auto?.show)return;
 let im=g.getImageData(0,0,W,H);const colours=p.colours??=photoColours({data:g.getImageData(0,0,W,H).data,width:W,height:H});
 if(plan.scaling){
  const key=JSON.stringify([plan.scaling,plan.spots,plan.keeps,p.repair,p.copies]);if(p.scaled?.key!==key){const r=scaleTeeth(im,colours,plan.scaling,plan.spots,plan.keeps);p.scaled={key,data:r.image.data,mask:r.mask,warning:r.warning};if(r.warning){toast(...WARNINGS[r.warning]);queueMicrotask(refresh);}}
  im=new ImageData(new Uint8ClampedArray(p.scaled.data),W,H);
 }
 if(library)for(const kind of ['composite','crown']){if(p.stage<(kind==='crown'?3:2))continue;
  const shade=kind==='crown'?crownColours(im,plan.teeth.filter(t=>t.kind==='crown'),colours):colours;
  for(const t of plan.teeth){if(t.kind!==kind)continue;const r=restoreTooth(im,library,t,shade);if(!r.ok)continue;const {x,y,width,height,data}=r.patch;for(let j=0;j<height;j++)im.data.set(data.subarray(j*width*4,(j+1)*width*4),((y+j)*W+x)*4);}}
 if(library&&p.stage>=3)for(const t of shownSpans(plan)){const r=restoreSpan(im,library,t,colours);if(r.ok)im=new ImageData(r.image.data,W,H);}
 if(p.stage>=3&&plan.auto?.show)im=autoPicture(p,im,plan.auto.show)??im;
 g.putImageData(im,0,0);
}
function compose(p){
 if(!hasPreview(p))return p.base;if(p.edited)return p.edited;
 const {base}=p,c=photoCanvas(base.width,base.height),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(base,0,0);
 const fix=repairFor(p);if(fix?.ok)g.putImageData(new ImageData(fix.patch.data,fix.patch.width,fix.patch.height),fix.patch.x,fix.patch.y);
 if(p.copies.length)drawCopies(g,p);
 drawPlan(g,p);
 for(const e of p.edits){
  if(!e.amount)continue;
  const xs=e.points.map(v=>v[0]*c.width),ys=e.points.map(v=>v[1]*c.height),x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys)),w=Math.min(c.width-x,Math.max(1,Math.ceil(Math.max(...xs))-x)),h=Math.min(c.height-y,Math.max(1,Math.ceil(Math.max(...ys))-y));if(w<1||h<1)continue;
  g.save();pointsPath(g,e.points,c.width,c.height);g.clip();
  if(e.mode==='shape')shapePatch(g,base,e,[x,y,w,h]);
  else{const patch=photoCanvas(w,h),ctx=patch.getContext('2d'),pixels=g.getImageData(x,y,w,h);tintPixels(pixels.data,e.shade,e.amount);ctx.putImageData(pixels,0,0);g.drawImage(patch,x,y);}
  g.restore();
 }
 if(p.prosthesis&&p.stage>=3){const a=p.prosthesis,pose=photoAppliancePose(a,c.width,c.height),ref=photoEnamel(base,a);if(!photoMeshes.renderMounted(g,a,pose,ref)){const dy=a.anchor&&a.angle==='front'?pose.width*(a.type==='bridge'?.14:.30)*(a.arch==='upper'?1:-1):0;drawPhotoAppliance(g,a.type,a.shade,{x:pose.x-Math.sin(pose.angle)*dy,y:pose.y+Math.cos(pose.angle)*dy+pose.width*(a.offset??0)/100,width:pose.width,height:a.height,rotation:pose.angle,arch:a.arch,angle:a.angle,opacity:a.opacity});}}
 return p.edited=c;
}
function draw(){
 renderFrame=0;const p=current();if(!p||S.gallery)return;
 const bounds=viewport.getBoundingClientRect(),W=Math.round(bounds.width),H=Math.round(bounds.height);if(W<2||H<2)return;
 const dpr=Math.min(2,devicePixelRatio||1);if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);}
 const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);rect=fitPhoto(p.base.width,p.base.height,W,H,S.zoom,S.pan);const {x,y,width,height}=rect;
 g.drawImage(S.compare==='after'?compose(p):p.base,x,y,width,height);
 if(S.compare==='split'){g.save();g.beginPath();g.rect(W*S.split,0,W*(1-S.split),H);g.clip();g.drawImage(compose(p),x,y,width,height);g.restore();}
 if(S.bridgeGuides&&p.prosthesis?.type==='bridge'&&p.prosthesis.anchor==='gum'&&S.compare==='after'&&S.tool!=='prosthesis')drawBridgeGuides(g,p.prosthesis,{x,y,width,height},W,H);
 if(S.tool==='prosthesis'&&S.applianceStart){const [u,v]=S.applianceStart;g.save();g.beginPath();g.arc(x+u*width,y+v*height,8,0,Math.PI*2);g.fillStyle='#0d7e79';g.fill();g.lineWidth=2;g.strokeStyle='#bafff1';g.stroke();g.restore();}
 if(S.tool==='repair')drawMarks(g,S.repairEdge,rect,true);
 if(S.tool==='adjust'&&p.repair?.edge)drawMarks(g,[p.repair.edge.p,p.repair.edge.tip,p.repair.edge.q],rect,false);
 if(S.tool==='copy')drawMarks(g,S.copyMarks,rect,false);
 if(S.tool==='plan')drawMarks(g,S.planMarks,rect,false);
 if(S.tool==='span')drawMarks(g,S.spanMarks,rect,false);
 const span=activeSpan();if(span&&S.tool==='idle'&&S.compare!=='before')drawSpanHandles(g,p,span,rect);
 const treated=activeTooth();if(treated&&S.tool==='idle'&&S.compare!=='before')drawToothHandles(g,p,treated,rect);
 if(S.tool==='enamel'&&p.prosthesis?.enamelPoint){const [u,v]=p.prosthesis.enamelPoint;g.save();g.beginPath();g.arc(x+u*width,y+v*height,8,0,Math.PI*2);g.lineWidth=2;g.strokeStyle='#a1fff1';g.stroke();g.restore();}
 if(S.tool==='trace'&&S.draft.length){g.save();pointsPath(g,S.draft,width,height,x,y,false);g.strokeStyle='#a1fff1';g.lineWidth=2.4;g.stroke();for(const [i,[u,v]]of S.draft.entries()){g.beginPath();g.arc(x+u*width,y+v*height,i===0?5:3,0,Math.PI*2);g.fillStyle='#e0fff9';g.fill();}g.restore();}
}
const activeTooth=()=>S.planIndex===null?null:current()?.plan.teeth[S.planIndex]??null;
const spanShown=(plan,i)=>!plan.spans[i].option||i===plan.shown;
const shownSpans=plan=>(plan.spans??[]).filter((t,i)=>spanShown(plan,i)&&!(S.tool==='span'&&S.spanOption&&t.option)); // the last option steps aside while the next is placed
const spanName=t=>t.from+'–'+t.to+' · '+({bridge:tr('bridge','bridge'),partial:tr('PAP','partial denture'),total:tr('prothèse totale','complete denture')})[t.kind];
const activeSpan=()=>S.spanIndex===null?null:current()?.plan.spans?.[S.spanIndex]??null;
const spanOutlines=(p,t)=>spanTeeth(t,p.base.width,p.base.height).teeth.map(x=>fittedOutline(x,p.base.width,p.base.height));
function drawSpanHandles(g,p,t,r){
 g.save();g.lineWidth=1.5;g.setLineDash([5,4]);g.strokeStyle='#bafff1';for(const o of spanOutlines(p,t)){pointsPath(g,o,r.width,r.height,r.x,r.y);g.stroke();}g.setLineDash([]);
 for(const k of ['left','right','gum','edge']){const [u,v]=t[k];g.beginPath();g.arc(r.x+u*r.width,r.y+v*r.height,7,0,Math.PI*2);g.fillStyle='#0d7e79';g.fill();g.lineWidth=2;g.strokeStyle='#ffffff';g.stroke();}
 g.restore();
}
function toothHandles(p,t){
 const W=p.base.width,H=p.base.height,f=toothFrame(t,W,H),at=(l,d)=>[(f.a[0]+l*f.e[0]+d*f.h*f.v[0])/W,(f.a[1]+l*f.e[1]+d*f.h*f.v[1])/H];
 return {neck:t.neck,edge:t.edge,left:at(-f.l,.6),right:at(f.r,.6)};
}
function drawToothHandles(g,p,t,r){
 g.save();pointsPath(g,fittedOutline(t,p.base.width,p.base.height),r.width,r.height,r.x,r.y);g.lineWidth=1.5;g.setLineDash([5,4]);g.strokeStyle='#bafff1';g.stroke();g.setLineDash([]);
 for(const [u,v] of Object.values(toothHandles(p,t))){g.beginPath();g.arc(r.x+u*r.width,r.y+v*r.height,7,0,Math.PI*2);g.fillStyle='#0d7e79';g.fill();g.lineWidth=2;g.strokeStyle='#ffffff';g.stroke();}
 g.restore();
}
// Numbered marks. Adjustable ones are hollow, so the tooth edge under them stays visible.
function drawMarks(g,marks,r,line){
 if(!marks.length)return;const at=marks.map(([u,v])=>[r.x+u*r.width,r.y+v*r.height]),hollow=S.tool==='adjust';g.save();
 if(line&&at.length>1){g.beginPath();at.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x,y));g.lineWidth=2;g.setLineDash([5,4]);g.strokeStyle='#bafff1';g.stroke();g.setLineDash([]);}
 g.font='700 10px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
 for(const [i,[x,y]] of at.entries()){
  g.beginPath();g.arc(x,y,hollow?11:8,0,Math.PI*2);if(!hollow){g.fillStyle='#0d7e79';g.fill();}
  g.lineWidth=hollow?4:2;g.strokeStyle=hollow?'#0d4d57':'#bafff1';g.stroke();if(hollow){g.lineWidth=2;g.strokeStyle='#bafff1';g.stroke();g.beginPath();g.arc(x,y,1.5,0,Math.PI*2);g.fillStyle='#bafff1';g.fill();}
  else{g.fillStyle='#ffffff';g.fillText(String(i+1),x,y+.5);}
 }
 g.restore();
}
function drawBridgeGuides(g,a,r,W,H){
 const pose=photoAppliancePose(a,r.width,r.height),local=bridgeGuidePositions(a,pose);
 const words=[tr('Pilier','Support'),tr('Pontique','Pontic'),tr('Pilier','Support')];
 g.save();g.font='600 11px system-ui';g.textAlign='center';g.textBaseline='middle';
 for(const [i,[u,v]] of local.entries()){
  const x=r.x+u,y=r.y+v;
  if(x<3||x>W-3||y<3||y>H-3)continue;
  const yLabel=clamp(y+(a.angle==='front'&&a.arch==='upper'?-23:23),11,H-11),fill=i===1?'#805024':'#195d56';
  g.strokeStyle='#fff5dc';g.lineWidth=1.2;g.beginPath();g.moveTo(x,y);g.lineTo(x,yLabel);g.stroke();g.fillStyle=fill;g.beginPath();g.arc(x,y,4,0,Math.PI*2);g.fill();g.stroke();
  const textWidth=g.measureText(words[i]).width+10;if(pose.width>115){g.fillRect(x-textWidth/2,yLabel-8,textWidth,16);g.fillStyle='#fff';g.fillText(words[i],x,yLabel);}
 }
 g.restore();
}
function queueDraw(){if(!renderFrame)renderFrame=requestAnimationFrame(draw);}
function onScreen(name,pressed){$(name).setAttribute('aria-pressed',String(pressed));}
function formEdit(){return {mode:$('photoMode').value,shade:$('photoShade').value,amount:Number($('photoAmount').value)/100};}
function updateEdit(){const p=current(),e=activeEdit();if(e){Object.assign(e,formEdit());p.edited=null;S.compare='after';}refresh();}
function syncFields(e){$('photoMode').value=e.mode;$('photoShade').value=e.shade;$('photoAmount').value=Math.round(e.amount*100);}
function applianceFields(){return {type:$('applianceType').value,anatomy:$('applianceAnatomy').value,arch:$('applianceArch').value,shade:$('applianceShade').value,angle:$('applianceAngle').value,scale:+$('applianceWidth').value/100,height:+$('applianceHeight').value/100,rotation:+$('applianceRotation').value,opacity:+$('applianceOpacity').value/100,offset:+$('applianceMargin').value};}
function syncAppliance(p){
 const keys={applianceType:'type',applianceAnatomy:'anatomy',applianceArch:'arch',applianceShade:'shade',applianceAngle:'angle',applianceWidth:'scale',applianceHeight:'height',applianceRotation:'rotation',applianceOpacity:'opacity',applianceMargin:'offset'};
 for(const [id,key] of Object.entries(keys))$(id).value=(['scale','height','opacity'].includes(key)?Math.round(p[key]*100):(p[key]??(key==='anatomy'?'posterior':0)));
}
function paintApplianceSolo(canvas,type,shade,angle,arch,anatomy){
 const g=canvas.getContext('2d'),{width,height}=canvas;g.clearRect(0,0,width,height);g.fillStyle='#eaf3f4';g.fillRect(0,0,width,height);
 const size=type==='implant'&&angle==='front'?Math.min(111,height*.25):PHOTO_APPLIANCES[type].units>1?width*.75:width*.245;
 if(photoMeshes.renderSolo(g,type,shade,angle,width,height,arch,anatomy))return;
 drawPhotoAppliance(g,type,shade,{x:width/2,y:type==='implant'&&angle==='front'?height*.45:height*.47,width:size,angle,outside:true});
}
const BRIDGE_INSPECTION_INLINE={};
const photoBridgeView=bindBridgeInspection({root:$('phoneBridgeInspection'),imageKey:'phoneBridgeInspectionImage',captionKey:'phoneBridgeInspectionCaption',lookup:$,inline:BRIDGE_INSPECTION_INLINE,translate:tr});
$('phoneBridgeInspection').ontoggle=()=>{if($('phoneBridgeInspection').open&&!$('phoneBridgeInspectionImage').getAttribute('src'))photoBridgeView.show('after');};
function renderApplianceOutside(){
 const a=applianceFields(),spec=PHOTO_APPLIANCES[a.type];if(!spec)return;
 const rear=a.type==='bridge'||a.type==='crown'||a.type==='veneer';$('applianceTitle').textContent=tr(spec.fr,spec.en);$('applianceDetail').textContent=tr(...spec.detail);
 $('bridgePartLegend').hidden=a.type!=='bridge';$('phoneBridgeInspection').hidden=a.type!=='bridge';
 $('applianceTop').textContent=rear?tr('Dessous','Underside'):tr('Dessus','Top');$('applianceTop').hidden=a.type==='implant';
 onScreen('applianceFront',S.applianceOutside==='front');onScreen('applianceTop',S.applianceOutside==='top');$('bridge3DLink').hidden=a.type!=='bridge'||document.documentElement.dataset.offline==='true';
 paintApplianceSolo($('applianceCanvas'),a.type,a.shade,S.applianceOutside,a.arch,a.anatomy);
}
function refreshAppliance(p){
 const fields=applianceFields(),spec=PHOTO_APPLIANCES[fields.type],placed=p?.prosthesis?.type===fields.type?p.prosthesis:null;if(p)photoMeshes.prime(fields.type,fields.angle,fields.arch,fields.anatomy);
 $('applianceAnatomyControl').hidden=!['crown','implant'].includes(fields.type);
 $('photoProsthesis').hidden=!p;$('applianceFine').hidden=!placed;$('bridgeGuideControls').hidden=placed?.type!=='bridge';
 $('applianceEnamelRow').hidden=!placed;$('applianceAutoEnamel').hidden=!placed?.enamelPoint;onScreen('applianceEnamel',S.tool==='enamel');
 $('placeAppliance').disabled=!p||S.busy;$('showAppliance').disabled=S.busy;
 $('placeAppliance').textContent=placed?tr('Replacer sur la photo','Reposition on photo'):tr('Placer sur la photo','Place on photo');
 onScreen('placeAppliance',S.tool==='prosthesis');
 const bridge=fields.type==='bridge',top=fields.angle==='top';
 const instruction=bridge?(top?(S.applianceStart?tr('Touchez le centre du pilier droit.','Tap the center of the right support.'):tr('Touchez le centre du pilier gauche.','Tap the center of the left support.')):(S.applianceStart?tr('Touchez le pilier droit au bord de la gencive.','Tap the right support at its gumline.'):tr('Touchez le pilier gauche au bord de la gencive.','Tap the left support at its gumline.'))):(top?(S.applianceStart?tr('Touchez le bord droit de la zone.','Tap the right edge of the area.'):tr('Touchez le bord gauche de la zone.','Tap the left edge of the area.')):(S.applianceStart?tr('Touchez le bord droit au niveau de la gencive.','Tap the right edge on the gumline.'):tr('Touchez le bord gauche au niveau de la gencive.','Tap the left edge on the gumline.')));
 $('applianceStatus').textContent=S.tool==='enamel'?tr('Touchez le milieu d’une dent voisine, loin de la gencive et des reflets blancs.','Tap the middle of a neighboring tooth, away from the gum and bright glare.'):S.tool==='prosthesis'?instruction:placed?(placed.enamelPoint?tr('Teinte adaptée à la dent que vous avez touchée.','Shade matched to the tooth you tapped.'):placed.anchor==='gum'?tr('Aperçu placé. Ajustez la jonction gingivale ou prélevez la teinte d’une dent voisine.','Preview placed. Adjust the gumline or sample a neighboring tooth.'):tr('Ancien placement. Replacez le modèle pour utiliser le repère de gencive.','Older placement. Reposition the template to use the gumline anchor.')):tr(spec.fr+' : repérez deux points sur la photo.',spec.en+': mark two points on the photo.');
 if($('applianceDialog').open)renderApplianceOutside();
}
function updateAppliance(){
 const p=current(),fields=applianceFields();if(p?.prosthesis){if(p.prosthesis.type!==fields.type){S.compare='before';S.tool='idle';S.applianceStart=null;}else{if(!p.prosthesis.anchor)delete fields.offset;p.prosthesis=validatePhotoAppliance({...p.prosthesis,...fields});p.edited=null;S.compare='after';$('photoTreatment').value=PHOTO_APPLIANCES[p.prosthesis.type].report;}}
 refresh();
}
// Three taps on the missing edge: where the break starts, the corner tip as it should be, where the break ends.
// Then only the missing part is rebuilt from the tooth's own enamel.
async function placeRepairPoint(p,point){
 if(!p)return;
 S.repairEdge.push(point);
 if(S.repairEdge.length<3){refresh();return;}
 const [start,tip,end]=S.repairEdge;S.repairEdge=[];
 let repair;try{repair=validateRepair({edge:{p:start,tip,q:end}});}catch{toast('Placez les trois repères plus loin les uns des autres : début de la cassure, pointe du coin, fin de la cassure.','Place the three marks further apart: start of the break, corner tip, end of the break.');refresh();return;}
 S.busy=true;refresh();
 await new Promise(done=>setTimeout(done,30));
 p.repair=repair;p.fix=null;p.edited=null;const fix=repairFor(p);
 S.busy=false;S.tool='idle';
 if(fix.ok){S.compare='after';toast('Partie cassée reconstruite à partir de l’émail de cette dent.','Broken part rebuilt from this tooth’s own enamel.');}
 else{p.repair=null;p.fix=null;S.compare=hasPreview(p)?'after':'before';toast(...repairMessage(fix.reason));}
 refresh();
}
function dropTools(){S.repairEdge=[];S.copyMarks=[];S.planMarks=[];S.spanMarks=[];S.spanIndex=null;S.draft=[];S.applianceStart=null;}
const activeCopy=()=>S.copyIndex===null?null:current()?.copies[S.copyIndex]??null;
function selectCopy(i){S.copyIndex=i;if(i!==null)S.planIndex=S.spanIndex=null;const c=activeCopy();if(c){$('copyWidth').value=Math.round(c.width*100);$('copyHeight').value=Math.round(c.height*100);$('copyTone').value=Math.round(c.tone*100);$('copyMirror').checked=c.mirror;$('copyGum').checked=c.gum;}}
// Three taps: both edges of the gap at the gum line, then the matching tooth.
async function placeCopyPoint(p,point){
 if(!p)return;S.copyMarks.push(point);if(S.copyMarks.length<3){refresh();return;}
 const [a,b,donor]=S.copyMarks;S.copyMarks=[];let copy;
 try{copy=validateCopy({a,b,donor});}catch{toast(...COPY_REASONS['gap-invalid']);refresh();return;}
 S.busy=true;refresh();await new Promise(done=>setTimeout(done,30));
 p.copies.push(copy);p.edited=null;compose(p);const fit=p.copyFits.at(-1);S.busy=false;
 if(fit.ok){S.tool='idle';S.compare='after';selectCopy(p.copies.length-1);if($('photoTreatment').value==='discussion')$('photoTreatment').value='bridge';toast('Dent ajoutée. Faites-la glisser pour l’ajuster.','Tooth added. Drag it to adjust.');}
 else{p.copies.pop();p.edited=null;toast(...(COPY_REASONS[fit.reason]??COPY_REASONS['donor-outline']));}
 refresh();
}
function updateCopy(change){
 const p=current(),c=activeCopy();if(!c)return;let next;try{next=validateCopy({...c,...change});}catch{return;}
 p.copies[S.copyIndex]=next;p.edited=null;S.compare='after';compose(p);
 if(!p.copyFits[S.copyIndex].ok){p.copies[S.copyIndex]=c;p.edited=null;toast(...(COPY_REASONS[p.copyFits[S.copyIndex].reason]??COPY_REASONS['donor-outline']));}
 refresh();
}
function selectTooth(i){S.planIndex=i;const t=activeTooth();if(t){S.copyIndex=S.spanIndex=null;$('planTooth').value=String(t.n);$('planKind').value=t.kind;$('planTone').value=Math.round(t.tone*100);}}
function selectSpan(i){S.spanIndex=i;const t=activeSpan();if(t){S.copyIndex=S.planIndex=null;$('spanFrom').value=String(t.from);$('spanTo').value=String(t.to);$('spanKind').value=t.kind;$('spanTone').value=Math.round(t.tone*100);$('spanFlange').value=Math.round(t.flange*100);}}
function spanRange(){let a=SPAN_ORDER.indexOf(Number($('spanFrom').value)),b=SPAN_ORDER.indexOf(Number($('spanTo').value));if(a>b)[a,b]=[b,a];if(a===b)b<SPAN_ORDER.length-1?b++:a--;return {from:SPAN_ORDER[a],to:SPAN_ORDER[b]};}
// Three taps: both ends of the span at the gum line, then the biting edge in the middle. Everything is dragged into place afterwards.
async function placeSpanPoint(p,point){
 if(!p)return;S.spanMarks.push(point);if(S.spanMarks.length<3){refresh();return;}
 let [left,right,edge]=S.spanMarks;if(left[0]>right[0])[left,right]=[right,left];S.spanMarks=[];S.busy=true;refresh();await new Promise(done=>setTimeout(done,30));
 try{
  await loadLibrary();const W=p.base.width,H=p.base.height,dx=(right[0]-left[0])*W,dy=(right[1]-left[1])*H,len=Math.hypot(dx,dy),mid=[(left[0]+right[0])/2,(left[1]+right[1])/2],up=.07*len;
  if(len<60||((edge[1]-mid[1])*H*dx-(edge[0]-mid[0])*W*dy)/len<20)throw new Error('small');
  const gum=[clamp(mid[0]+dy/len*up/W,0,1),clamp(mid[1]-dx/len*up/H,0,1)],spans=[...(p.plan.spans??[]),{...spanRange(),kind:$('spanKind').value,left,right,gum,edge,tone:1,flange:$('spanKind').value==='total'?.12:.2,...(S.spanOption?{option:S.spanOption}:{})}];
  // an option drawn again replaces its first drawing; at most six are kept
  const now=spans.at(-1),kept=spans.slice(0,-1).filter(t=>!(now.option&&t.option===now.option&&t.from===now.from&&t.to===now.to)).slice(-5);changePlan(p,{...p.plan,spans:[...kept,now],shown:kept.length});S.spanOption=null;S.tool='idle';selectSpan(p.plan.spans.length-1);toast('Prothèse ajoutée. Tirez les points pour l’ajuster.','Prosthesis added. Drag the dots to fit it.');
 }catch(error){toast(...(error.message==='library'?['Modèle indisponible. Vérifiez la connexion puis réessayez.','Model unavailable. Check the connection and try again.']:['Touchez les deux bouts à la gencive, puis plus bas, le bord des dents au milieu.','Tap both ends at the gum, then lower down, the edge of the teeth in the middle.']));}
 S.busy=false;refresh();
}
// The finder: the dentist marks the teeth, the app lists what could replace them and draws the chosen one.
const NOTES={bone:['Demande assez d’os : cone beam et bilan avant de décider.','Needs enough bone: 3D scan and check-up before deciding.'],keep:['Les dents voisines ne sont pas taillées.','The neighbouring teeth are not cut.'],long:['Longue portée (4 dents ou plus sans pilier) : plus de risque pour le bridge et les piliers.','Long span (4 or more teeth without a pillar): more risk for the bridge and its pillars.'],part:['Ne remplace pas toutes les dents marquées.','Does not replace every marked tooth.'],cut:['Toutes les dents piliers sont taillées, même saines.','Every pillar tooth is cut down, even sound ones.'],removable:['Amovible : à retirer et nettoyer chaque jour.','Removable: taken out and cleaned every day.'],freeend:['Pas de dent d’appui au fond : la prothèse peut bouger.','No supporting tooth at the back: the denture can move.'],between:['Le dessin couvre aussi les dents gardées entre les espaces.','The drawing also covers kept teeth between the gaps.'],extract:['Demande d’extraire toutes les dents de cette arcade : seulement si elles ne peuvent pas être gardées.','Needs every tooth of this arch removed: only if they cannot be kept.'],shell:['Une fine couche d’émail est taillée : c’est définitif.','A thin layer of enamel is cut: this cannot be undone.'],bite:['Ne redresse pas les dents. L’occlusion et les gencives se contrôlent avant.','Does not straighten teeth. The bite and the gums are checked first.'],sameshape:['La forme ne change pas. Couronnes et composites ne s’éclaircissent pas ; caries et tartre se soignent avant.','The shape does not change. Crowns and fillings do not get lighter; decay and tartar are treated first.'],fades:['Aperçu : la teinte obtenue varie d’une personne à l’autre et baisse avec le temps.','Preview: the shade reached differs from person to person and fades with time.']};
const OPTION_NAMES={implant:['Implants, dent par dent','Implants, tooth by tooth'],small:['Petit bridge (3 éléments)','Small bridge (3 units)'],bridge:['Bridge court','Short bridge'],long:['Grand bridge sur les dents solides','Long bridge on the strong teeth'],partial:['Prothèse partielle amovible (PAP)','Removable partial denture'],total:['Prothèse totale (PAT)','Complete denture'],veneer:['Nouveau sourire (facettes)','Smile makeover (veneers)'],white:['Éclaircissement','Whitening']};
const toothName=(p,n)=>String(toothNumber(n,p?.plan.auto?.arch));
function drawFinder(p){
 $('photoAuto').hidden=!p;if(S.autoFor!==p){S.autoFor=p;$('autoStatus').textContent='';}if(!p)return;const auto=p.plan.auto,status=p.plan.status??{},chart=$('toothChart');chart.replaceChildren();
 $('autoScan').disabled=S.busy;$('autoScan').textContent=auto?tr('Analyser de nouveau','Scan again'):tr('Analyser la photo','Scan the photo');$('shiftRow').hidden=!auto;$('autoScanLow').disabled=S.busy;$('lightRow').hidden=!auto||!autoOptions(p).some(o=>o.kind==='white'||o.kind==='veneer');for(const b of $('lightRow').querySelectorAll('button')){b.setAttribute('aria-pressed',String(Number(b.dataset.light)===(auto?.light??1)));b.disabled=S.busy;}
 for(const [id,a] of [['rightOut','← #'],['rightIn','# →'],['leftIn','← #'],['leftOut','# →']])$(id).textContent=a.replace('#',(id.startsWith('right')?(isLow(p)?'4':'1'):(isLow(p)?'3':'2'))+'x');
 for(const n of SPAN_ORDER){const out=auto&&!auto.seen.includes(n)&&!status[n],state=status[n]??'good',b=el('button',toothName(p,n));b.type='button';b.dataset.state=out?'hidden':state;b.disabled=S.busy||out;const word=out?tr('pas vue','not seen'):{good:tr('saine','good'),weak:tr('faible','weak'),missing:tr('absente','missing')}[state];b.append(el('small',word));b.setAttribute('aria-label',tr('Dent ','Tooth ')+toothName(p,n)+' : '+word);
  b.onclick=()=>{const next={...status},to={good:'weak',weak:'missing'}[state];if(to)next[n]=to;else delete next[n];p.plan=validatePlan({...p.plan,status:next});if(auto)void drawOptions(p);refresh();[...$('toothChart').children][SPAN_ORDER.indexOf(n)]?.focus({preventScroll:true});};chart.append(b);}
 for(const id of ['rightOut','rightIn','leftIn','leftOut'])$(id).disabled=S.busy||!auto;
 const list=$('optionList');list.replaceChildren();
 for(const o of auto?autoOptions(p):treatmentOptions(status)){const a=el('article'),key=optionKey(o),drawn=auto?-1:p.plan.spans?.findIndex(t=>t.option===o.id&&t.from===o.from&&t.to===o.to)??-1;
  if(auto){const pick=el('button',undefined,'pick'),img=el('img');pick.type='button';pick.disabled=S.busy;img.alt=tr(...OPTION_NAMES[o.id]);if(p.autoThumbs?.[key])img.src=p.autoThumbs[key];pick.append(img);pick.onclick=()=>showOption(p,key);a.append(pick);a.dataset.shown=String(auto.show===key);}
  a.append(el('h4',tr(...OPTION_NAMES[o.id])+' · '+(o.kind==='implant'||o.kind==='partial'?o.teeth.map(n=>toothName(p,n)).join(', '):toothName(p,o.from)+'–'+toothName(p,o.to))));
  if(o.kind==='bridge')a.append(el('p',tr('Piliers : ','Pillars: ')+o.pillars.map(n=>toothName(p,n)).join(', ')+' · '+tr('remplace : ','replaces: ')+o.replaced.map(n=>toothName(p,n)).join(', ')));
  for(const k of o.notes)a.append(el('p',tr(...NOTES[k])));
  if(!auto&&o.kind!=='implant'){const b=el('button',drawn>=0?tr('Voir','Show'):tr('Dessiner sur la photo','Draw on the photo'),'button compact');b.type='button';b.disabled=S.busy;
   b.onclick=()=>{if(drawn>=0){dropTools();S.tool='idle';S.compare='after';p.stage=3;p.plan.shown=drawn;p.edited=null;selectSpan(drawn);refresh();}else{$('spanFrom').value=String(o.from);$('spanTo').value=String(o.to);$('spanKind').value=o.kind;if(S.tool==='span'){dropTools();S.tool='idle';}beginTool('span');S.spanOption=o.id;p.edited=null;refresh();}$('photoViewport').scrollIntoView({block:'center'});};a.append(b);}
  list.append(a);}
}
function showOption(p,key){dropTools();S.tool='idle';p.plan=validatePlan({...p.plan,auto:{...p.plan.auto,show:p.plan.auto.show===key?null:key}});p.edited=null;p.stage=3;S.compare=hasPreview(p)?'after':'before';refresh();$('photoViewport').scrollIntoView({block:'center',behavior:'smooth'});}
// a picture of 900 points across is enough for the list and is drawn several times faster
function smallOption(p,key){
 const W=p.base.width,w=Math.min(900,W),h=Math.round(p.base.height*w/W),c=photoCanvas(w,h),g=c.getContext('2d',{willReadFrequently:true}),keep=[p.plan.auto.show,p.edited];
 if(p.small?.id!==JSON.stringify([p.plan.scaling,p.plan.spots,p.plan.keeps,p.plan.teeth,p.repair,p.copies])){p.plan.auto.show=null;p.edited=null;const b=photoCanvas(w,h);b.getContext('2d').drawImage(compose(p),0,0,w,h);p.small={id:JSON.stringify([p.plan.scaling,p.plan.spots,p.plan.keeps,p.plan.teeth,p.repair,p.copies]),base:b};[p.plan.auto.show,p.edited]=keep;}
 g.drawImage(p.small.base,0,0);const r=autoPicture(p,g.getImageData(0,0,w,h),key);if(r)g.putImageData(r,0,0);return c;
}
const pause=()=>new Promise(done=>setTimeout(done,20));
// Every possible treatment is drawn in turn; the screen stays usable and a correction starts the round again.
async function drawOptions(p,only=()=>true){
 const turn=p.autoTurn=(p.autoTurn??0)+1,options=autoOptions(p);if(!p.autoThumbs||only(options[0]??{}))p.autoThumbs={};if(p.plan.auto.show&&!options.some(o=>optionKey(o)===p.plan.auto.show))p.plan.auto.show=null;p.edited=null;
 const scan=scanOf(p),W=p.base.width,H=p.base.height,keep=[p.plan.auto.show,p.stage];
 const top=Math.max(0,Math.min(...scan.upper.map(t=>t.neck[1]))*scan.k-.55*scan.tall*scan.k),low=Math.min(H,Math.max(...scan.upper.map(t=>t.edge[1]))*scan.k+.8*scan.tall*scan.k),left=Math.max(0,Math.min(...scan.upper.map(t=>t.left))*scan.k-.04*W),right=Math.min(W,Math.max(...scan.upper.map(t=>t.right))*scan.k+.04*W);
 const [y0,y1]=scan.flip?[H-low,H-top]:[top,low];
 for(let i=0;i<options.length;i++){
  if(p.autoThumbs[optionKey(options[i])]&&!only(options[i]))continue;$('autoStatus').textContent=tr('Dessin du traitement ','Drawing treatment ')+(i+1)+' / '+options.length+'…';await pause();if(p.autoTurn!==turn||current()!==p&&!Object.values(S.photos).includes(p))return;
  const key=optionKey(options[i]),show=p.plan.auto.show,stage=p.stage,edited=p.edited;p.plan.auto.show=key;p.stage=3;p.edited=null;p.edited=edited;p.plan.auto.show=show;const c=smallOption(p,key),z=c.width/W,t=photoCanvas(640,Math.round(640*(y1-y0)/(right-left)));t.getContext('2d').drawImage(c,left*z,y0*z,(right-left)*z,(y1-y0)*z,0,0,t.width,t.height);p.autoThumbs[key]=t.toDataURL('image/jpeg',.86);p.plan.auto.show=show;p.stage=stage;p.edited=edited;
  if(i===0&&!show&&current()===p&&S.tool==='idle'){p.plan.auto.show=key;p.edited=null;p.stage=3;S.compare='after';refresh();}else if(current()===p)drawFinder(p);
 }
 if(current()===p){$('autoStatus').textContent=options.length?tr(options.length+' traitements dessinés. Touchez une image pour la voir en grand.',options.length+' treatments drawn. Tap a picture to see it large.'):tr('Aucune dent absente ou cassée trouvée. Corrigez une dent si besoin.','No missing or broken tooth found. Correct a tooth if needed.');}
}
const SCAN_FAILS={unclear:['Analyse incertaine sur cette photo. Reprenez-la de face, plus près et plus nette, ou marquez les dents à la main.','The scan is unsure on this photo. Take it again from the front, closer and sharper, or mark the teeth by hand.'],'few-teeth':['Trop peu de dents trouvées. Prenez une photo de face, lèvres écartées, plus près.','Too few teeth found. Take a front photo with the lips held back, closer.'],'few-upper':['Les dents du haut ne sont pas assez visibles. Prenez une photo de face, lèvres écartées.','The upper teeth are not visible enough. Take a front photo with the lips held back.'],'few-lower':['Les dents du bas ne sont pas assez visibles. Prenez une photo de face, bouche un peu ouverte, lèvres écartées.','The lower teeth are not visible enough. Take a front photo, mouth slightly open, lips held back.']};
async function autoScan(arch='upper'){
 const p=current();if(!p||S.busy)return;dropTools();S.tool='idle';S.busy=true;$('autoStatus').textContent=tr('Analyse en cours…','Scanning…');refresh();await pause();
 try{
  await Promise.all([loadLibrary(),loadFinder()]);p.scan=null;p.small=null;p.scanLow=arch==='lower';const {auto,status,...rest}=p.plan;p.plan=rest;const scan=scanOf(p);p.autoShots=new Map();
  if(!scan.ok){$('autoStatus').textContent=tr(...SCAN_FAILS[p.scanLow&&scan.reason==='few-upper'?'few-lower':scan.reason]);S.busy=false;p.edited=null;refresh();return;}
  p.plan=validatePlan({...p.plan,status:scan.status,auto:{seen:scan.upper.map(t=>t.n),show:null,arch,light:auto?.light??1}});p.edited=null;$('optionFinder').open=true;
 }catch(error){p.scan=null;S.busy=false;$('autoStatus').textContent=error.message==='library'?tr('Modèle indisponible. Vérifiez la connexion puis réessayez.','Model unavailable. Check the connection and try again.'):tr('L’analyse a échoué sur cette photo. Utilisez les outils manuels.','The scan failed on this photo. Use the manual tools.');refresh();return;}
 S.busy=false;refresh();await drawOptions(p);
}
// Numbers are corrected one side at a time: moving a side outwards means one more missing tooth near the middle.
function shiftNumbers(side,out){
 const p=current(),auto=p?.plan.auto;if(!auto)return;const by=side*out,mine=n=>(n>20?1:-1)===side,move=n=>mine(n)?AUTO_ORDER[AUTO_ORDER.indexOf(n)+by]:n,seen=auto.seen.map(move);if(seen.some((n,i)=>!n||i&&AUTO_ORDER.indexOf(n)<=AUTO_ORDER.indexOf(seen[i-1])))return toast('Impossible : ce numéro est déjà pris.','Not possible: that number is taken.');
 const old=p.plan.status??{},status={};auto.seen.forEach((n,i)=>{if(old[n]==='weak'&&SPAN_ORDER.includes(seen[i]))status[seen[i]]='weak';});for(let a=AUTO_ORDER.indexOf(seen[0])+1;a<AUTO_ORDER.indexOf(seen.at(-1));a++)if(!seen.includes(AUTO_ORDER[a]))status[AUTO_ORDER[a]]='missing';
 p.plan=validatePlan({...p.plan,status,auto:{...auto,seen,show:null}});scanOf(p);p.edited=null;refresh();void drawOptions(p);
}
function chooseLight(light){
 const p=current();if(!p?.plan.auto||S.busy)return;p.plan=validatePlan({...p.plan,auto:{...p.plan.auto,light}});p.edited=null;refresh();void drawOptions(p,o=>o.kind==='white'||o.kind==='veneer');
}
function updateSpan(change){const p=current(),t=activeSpan(),i=S.spanIndex;if(!t)return;changePlan(p,{...p.plan,spans:p.plan.spans.map((x,k)=>k===i?{...x,...change}:x)});selectSpan(i);refresh();}
const WARNINGS={'no-gum':['Détartrage non appliqué : la gencive n’est pas visible. Prenez une photo de face, lèvres écartées. Vue de dessus, une carie serait effacée.','Scaling not applied: the gum is not visible. Take a front photo with the lips held back. From above, a cavity would be erased.'],'few-teeth':['Peu de dents sont visibles. Prenez une photo de face, dents serrées, plus près.','Few teeth are visible. Take a front photo, teeth together, closer.']};
function changePlan(p,plan){p.plan=validatePlan(plan);p.edited=null;p.stage=3;S.compare=hasPreview(p)?'after':'before';}
// Two taps: middle of the neck, middle of the biting edge. The width starts from the natural proportion and is then dragged.
async function placePlanPoint(p,point){
 if(!p)return;S.planMarks.push(point);if(S.planMarks.length<2){refresh();return;}
 const [neck,edge]=S.planMarks,n=Number($('planTooth').value),half=naturalRatio(n)/2;S.planMarks=[];S.busy=true;refresh();await new Promise(done=>setTimeout(done,30));
 try{
  await loadLibrary();const teeth=[...p.plan.teeth.filter(t=>t.n!==n),{n,kind:$('planKind').value,neck,edge,left:half,right:half,tone:1}];
  if(Math.hypot((edge[0]-neck[0])*p.base.width,(edge[1]-neck[1])*p.base.height)<24)throw new Error('small');
  changePlan(p,{...p.plan,teeth});S.tool='idle';selectTooth(p.plan.teeth.length-1);toast('Dent '+n+' ajoutée. Tirez les points pour l’ajuster.','Tooth '+n+' added. Drag the dots to adjust it.');
 }catch(error){toast(...(error.message==='library'?['Modèle indisponible. Vérifiez la connexion puis réessayez.','Model unavailable. Check the connection and try again.']:['Placez les deux repères aux deux bouts de la dent.','Place the two marks at both ends of the tooth.']));}
 S.busy=false;refresh();
}
function updateTooth(change){
 const p=current(),t=activeTooth();if(!t)return;const next={...t,...change};
 changePlan(p,{...p.plan,teeth:[...p.plan.teeth.filter((x,i)=>i!==S.planIndex&&x.n!==next.n),next]});selectTooth(p.plan.teeth.length-1);refresh();
}
function beginTool(tool){
 S.spanOption=null;if(current())current().edited=null;
 const p=current();if(!p||S.busy)return;const on=S.tool!==tool;dropTools();S.tool=on?tool:'idle';S.copyIndex=null;S.planIndex=null;
 S.compare=tool==='adjust'?'after':on?'before':hasPreview(p)?'after':'before';
 // a new tooth is placed on the current picture, so teeth already added stay visible
 if(on&&(tool==='copy'||tool==='plan'||tool==='clean'||tool==='span')&&hasPreview(p))S.compare='after';
 if(on&&tool==='span')p.stage=3;
 if(on&&tool==='clean'){p.stage=planSteps(p).length>1?1:3;p.edited=null;}
 if(on&&tool==='plan'){p.stage=3;const used=p.plan.teeth.map(t=>t.n),free=PLAN_TEETH.find(n=>!used.includes(n));if(used.includes(Number($('planTooth').value))&&free)$('planTooth').value=String(free);}
 refresh();if(on&&!S.expanded)viewport.scrollIntoView({block:'nearest'});
}
function placeAppliancePoint(p,point){
 if(!S.applianceStart){S.applianceStart=point;refresh();return;}
 let model;try{const fields=applianceFields();model=validatePhotoAppliance({...fields,anchor:'gum',a:S.applianceStart,b:point,enamelPoint:fields.type===p.prosthesis?.type?p.prosthesis.enamelPoint:undefined});}catch{toast('Placez le deuxième point un peu plus loin.','Move the second point a little farther away.');return;}
 p.prosthesis=model;p.edited=null;S.applianceStart=null;S.tool='idle';S.compare='after';$('photoTreatment').value=PHOTO_APPLIANCES[model.type].report;$('applianceFine').open=false;refresh();
}
function refresh(){
 const p=current(),has=!!p,count=VIEWS.filter(key=>S.photos[key]).length,any=count>0,e=activeEdit();
 const edited=VIEWS.some(key=>hasPreview(S.photos[key]));
 $('captureProgress').textContent=tr(count+' photo(s) · arcade facultative',count+' photo(s) · arch optional');
 $('compareProgress').textContent=edited?tr('Aperçu disponible','Preview available'):tr('Choisissez un traitement ou tracez une zone','Choose a treatment or trace an area');
 $('reportProgress').textContent=S.demo?tr('Exemple fictif en FCFA','Fictional example in FCFA'):tr('Option et estimation en FCFA','Option and FCFA estimate');
 $('captureStep').disabled=S.busy;
 $('compareStep').disabled=!any||S.busy;
 $('reportStep').disabled=!any||S.busy;
 for(const key of VIEWS){const photo=S.photos[key],img=$(key+'Thumb');img.hidden=!photo;if(photo&&img.getAttribute('src')!==photo.thumb)img.src=photo.thumb;if(!photo)img.removeAttribute('src');$(key+'Status').textContent=photo?tr('Photo prête','Photo ready'):tr('À ajouter','Add a photo');}
 canvas.hidden=!has;canvas.dataset.tool=S.tool;canvas.dataset.grab=String(S.zoom>1||!!activeCopy()||!!activeTooth()||!!activeSpan());$('photoEmpty').hidden=has;$('photoViewTitle').textContent=viewName(S.view);$('demoFlag').hidden=!has||!S.demo;
 onScreen('viewFace',S.view==='face');onScreen('viewMouth',S.view==='mouth');onScreen('viewUpper',S.view==='upper');onScreen('photoBefore',S.compare==='before');onScreen('photoAfter',S.compare==='after');onScreen('photoCompare',S.compare==='split');onScreen('panPhoto',S.tool==='pan');
 $('zoomValue').textContent=String(Number(S.zoom.toFixed(1)))+'×';$('photoZoom').value=S.zoom;$('amountValue').textContent=$('photoAmount').value+'%';$('photoDivider').style.left=S.split*100+'%';$('photoSplit').value=S.split*100;
 $('compareControl').hidden=$('photoDivider').hidden=!has||S.compare!=='split';
 $('presentBar').hidden=!S.expanded||!S.demo;$('presentLabel').textContent=S.photos.mouth?.plan.teeth.length?tr('Cas fictif · Étapes du traitement','Fictional case · Treatment steps'):S.photos.mouth?.copies.length?tr('Cas fictif · Dent absente','Fictional case · Missing tooth'):S.photos.mouth?.repair?tr('Cas fictif · Dent cassée','Fictional case · Broken tooth'):S.photos.mouth?.prosthesis?.type==='crown'?tr('Cas fictif · Couronne antérieure','Fictional case · Front crown'):tr('Cas fictif · Composite sur la 11','Fictional case · Composite on tooth 11');refreshAppliance(p);
 $('expandPhoto').textContent=S.expanded?tr('Réduire','Exit expanded view'):tr('⛶ Agrandir','⛶ Expand');onScreen('expandPhoto',S.expanded);
 $('photoRepair').hidden=!has;$('repairTooth').disabled=!has||S.busy;$('removeRepair').disabled=!p?.repair||S.busy;onScreen('repairTooth',S.tool==='repair');
 $('adjustRepair').hidden=!p?.repair?.edge;$('adjustRepair').disabled=S.busy;onScreen('adjustRepair',S.tool==='adjust');$('adjustRepair').textContent=S.tool==='adjust'?tr('Terminer','Done'):tr('Ajuster les repères','Adjust the marks');
 const copy=activeCopy(),copyHint=[tr('1/3 · Touchez un bord de l’espace, au niveau de la gencive.','1/3 · Tap one edge of the gap, at the gum line.'),tr('2/3 · Touchez l’autre bord de l’espace, au niveau de la gencive.','2/3 · Tap the other edge of the gap, at the gum line.'),tr('3/3 · Touchez le milieu de la dent jumelle.','3/3 · Tap the middle of the matching tooth.')][Math.min(2,S.copyMarks.length)];
 $('photoCopy').hidden=!has;$('addCopy').disabled=!has||S.busy||p.copies.length>=MAX_COPIES;$('removeCopy').disabled=!copy||S.busy;onScreen('addCopy',S.tool==='copy');$('copyFine').hidden=!copy;
 $('addCopy').textContent=p?.copies.length?tr('Ajouter une autre dent','Add another tooth'):tr('Ajouter la dent absente','Add the missing tooth');
 $('copyStatus').textContent=S.tool==='copy'?copyHint:p?.copies.length?tr(p.copies.length+' dent(s) ajoutée(s). Comparez avant et après.',p.copies.length+' tooth/teeth added. Compare before and after.'):tr('Aucune dent ajoutée sur cette photo.','No tooth added on this photo.');
 const list=$('copyList');list.replaceChildren();for(let i=0;i<(p?.copies.length??0);i++){const b=el('button',tr('Dent','Tooth')+' '+(i+1),'button');b.type='button';b.setAttribute('aria-pressed',String(i===S.copyIndex));b.disabled=S.busy;b.onclick=()=>{dropTools();S.tool='idle';S.compare='after';selectCopy(i===S.copyIndex?null:i);refresh();};list.append(b);}
 const treated=activeTooth(),planHint=[tr('1/2 · Touchez le milieu du collet, à la gencive.','1/2 · Tap the middle of the neck, at the gum.'),tr('2/2 · Touchez le milieu du bord libre.','2/2 · Tap the middle of the biting edge.')][Math.min(1,S.planMarks.length)],steps=p?planSteps(p):[];
 $('photoPlan').hidden=!has;$('addPlanTooth').disabled=!has||S.busy;onScreen('addPlanTooth',S.tool==='plan');onScreen('quickPlan',S.tool==='plan');$('quickPlan').disabled=!has||S.busy;
 $('planScaling').disabled=!has||S.busy;$('planScaling').checked=!!p?.plan.scaling;$('planScalingAmount').disabled=!p?.plan.scaling||S.busy;
 const cleanHint=tr('Touchez le tartre qui reste pour l’enlever. Touchez une zone nettoyée pour la remettre si c’est une carie.','Tap tartar that is left to remove it. Tap a cleaned place to bring it back if it is decay.');$('cleanSpot').hidden=!p?.plan.scaling;$('cleanSpot').disabled=S.busy;onScreen('cleanSpot',S.tool==='clean');$('cleanSpot').textContent=S.tool==='clean'?tr('Terminer','Done'):tr('Corriger le détartrage','Correct the scaling');$('undoSpot').hidden=!p?.plan.scaling||!(p.plan.spots?.length||p.plan.keeps?.length);$('undoSpot').disabled=S.busy;
 $('planFine').hidden=!has||!(S.tool==='plan'||treated);$('planToneRow').hidden=$('removePlanTooth').hidden=!treated;$('planHint').textContent=S.tool==='plan'?tr('Choisissez la dent et le soin. ','Choose the tooth and the treatment. ')+planHint:tr('Tirez les points pour ajuster, ou la dent pour la déplacer.','Drag the dots to adjust, or the tooth to move it.');
 const span=activeSpan(),spanHint=[tr('1/3 · Touchez le premier bout, à la gencive.','1/3 · Tap the first end, at the gum.'),tr('2/3 · Touchez l’autre bout, à la gencive.','2/3 · Tap the other end, at the gum.'),tr('3/3 · Touchez, au milieu, l’endroit du bord des dents.','3/3 · In the middle, tap where the edge of the teeth should be.')][Math.min(2,S.spanMarks.length)],warn=p?.plan.scaling&&p.scaled?.warning?tr(...WARNINGS[p.scaled.warning]):'';
 drawFinder(p);
 for(const id of ['addSpan','quickSpan']){$(id).disabled=!has||S.busy;onScreen(id,S.tool==='span');}$('spanFine').hidden=!has||!(S.tool==='span'||span);$('spanToneRow').hidden=$('removeSpan').hidden=!span;$('spanFlangeRow').hidden=!span||span.kind==='bridge';
 $('spanHint').textContent=S.tool==='span'?tr('Choisissez les dents et le type. ','Choose the teeth and the type. ')+spanHint:tr('Tirez les 4 points pour ajuster, ou les dents pour déplacer. Le dentiste choisit les dents piliers.','Drag the 4 dots to fit, or the teeth to move. The dentist chooses the supporting teeth.');
 $('planStatus').textContent=S.tool==='span'?spanHint:S.tool!=='plan'&&S.tool!=='clean'&&warn?warn:S.tool==='plan'?planHint:S.tool==='clean'?cleanHint:steps.length?tr('Étapes : ','Steps: ')+steps.map(stepName).join(' → '):tr('Aucune étape sur cette photo.','No step on this photo.');
 const teethList=$('planList');teethList.replaceChildren();p?.plan.teeth.forEach((t,i)=>{const b=el('button',t.n+' · '+(t.kind==='crown'?tr('couronne','crown'):'composite'),'button');b.type='button';b.setAttribute('aria-pressed',String(i===S.planIndex));b.disabled=S.busy;b.onclick=()=>{dropTools();S.tool='idle';S.compare='after';p.stage=3;p.edited=null;selectTooth(i===S.planIndex?null:i);refresh();};teethList.append(b);});
 p?.plan.spans?.forEach((t,i)=>{const b=el('button',spanName(t),'button');b.type='button';b.setAttribute('aria-pressed',String(t.option?i===p.plan.shown:i===S.spanIndex));b.disabled=S.busy;b.onclick=()=>{const next=i===S.spanIndex?null:i;if(t.option)p.plan.shown=i;dropTools();S.tool='idle';S.compare='after';p.stage=3;p.edited=null;selectSpan(next);refresh();};teethList.append(b);});
 const bar=$('planStages');bar.hidden=!steps.length;bar.replaceChildren();if(steps.length)for(const n of [0,...steps]){const b=el('button',stepName(n));b.type='button';b.disabled=S.busy;b.setAttribute('aria-pressed',String(n===0?S.compare==='before':S.compare!=='before'&&(p.stage===n||(p.stage===3&&n===steps.at(-1)))));b.onclick=()=>{dropTools();S.tool='idle';S.planIndex=S.copyIndex=S.spanIndex=null;if(n===0)S.compare='before';else{p.stage=n===steps.at(-1)?3:n;p.edited=null;S.compare='after';}refresh();};bar.append(b);}
 $('quickTools').hidden=!S.expanded||!has||S.demo;onScreen('quickRepair',S.tool==='repair');onScreen('quickCopy',S.tool==='copy');$('quickRepair').disabled=$('quickCopy').disabled=!has||S.busy;$('quickCopy').disabled||=p?.copies.length>=MAX_COPIES;
 const repairHint=[tr('1/3 · Touchez le bord de la dent, là où la cassure commence.','1/3 · Tap the tooth edge where the break starts.'),tr('2/3 · Touchez la pointe du coin, là où il devrait être.','2/3 · Tap the corner tip, where the corner should be.'),tr('3/3 · Touchez le bord de la dent, là où la cassure se termine.','3/3 · Tap the tooth edge where the break ends.')][Math.min(2,S.repairEdge.length)];
 $('repairStatus').textContent=S.tool==='repair'?repairHint:p?.repair&&repairFor(p)?.ok?tr('Partie cassée reconstruite. Comparez avant et après.','Broken part rebuilt. Compare before and after.'):tr('Aucune réparation sur cette photo.','No repair on this photo.');
 if(S.tool==='adjust')$('repairStatus').textContent=tr('Faites glisser un repère : le bord est redessiné.','Drag a mark: the edge is redrawn.');
 $('quickStatus').textContent=S.tool==='repair'?repairHint:S.tool==='copy'?copyHint:S.tool==='plan'?planHint:S.tool==='clean'?cleanHint:S.tool==='span'?spanHint:S.zoom>1?tr('Faites glisser pour déplacer la photo.','Drag to move the photo.'):tr('Choisissez un outil, ou pincez pour zoomer.','Choose a tool, or pinch to zoom.');
 for(const id of ['photoZoom','panPhoto','photoBefore','photoAfter','photoCompare','photoMode','photoShade','photoAmount','tracePhoto'])$(id).disabled=!has||S.busy;
 $('finishTrace').disabled=S.busy||S.tool!=='trace'||S.draft.length<3;$('cancelTrace').disabled=S.busy||!S.draft.length;$('samplePhoto').disabled=S.busy||e?.mode!=='shape';$('undoEdit').disabled=S.busy||!e;
 for(const id of ['makePhotoReport','savePhotoCase','clearPhotoCase'])$(id).disabled=!any||S.busy;
 for(const id of ['demoPlan','demoGap','demoRepair','demoCrown','presentDemo','demoPhoto','emptyDemo','caseFile','faceCameraButton','faceFile','faceTake','mouthCameraButton','mouthFile','mouthTake','upperCameraButton','upperFile','upperTake'])$(id).disabled=S.busy;
 $('photoStatus').textContent=S.busy?tr('Chargement…','Loading…'):!has?tr('Ajoutez une photo pour commencer.','Add a photo to begin.'):S.tool==='repair'?repairHint:S.tool==='copy'?copyHint:S.tool==='plan'?planHint:S.tool==='clean'?cleanHint:S.tool==='span'?spanHint:S.tool==='trace'?tr('Placez au moins 3 points autour de la zone, puis appliquez.','Place at least 3 points around the area, then apply.'):S.tool==='sample'?tr('Touchez une zone d’émail intact pour en reprendre la texture.','Tap intact enamel to use its texture.'):S.tool==='pan'?tr('Zoomez puis faites glisser la photo.','Zoom in, then drag the photo.'):tr('Tracez une zone sur la photo ou sélectionnez une modification existante.','Trace an area on the photo or select an existing edit.');
 const edits=$('photoEdits');edits.replaceChildren();for(const [i,edit]of (p?.edits??[]).entries()){const b=el('button',(edit.mode==='shape'?tr('Contour','Contour'):tr('Teinte','Shade'))+' '+(i+1),'button');b.setAttribute('aria-pressed',String(i===S.selected));b.disabled=S.busy;b.onclick=()=>{S.selected=i;S.draft=[];S.tool='idle';S.compare='after';syncFields(edit);refresh();};edits.append(b);}
 queueDraw();
}
function chooseView(key){S.view=key;S.zoom=1;S.pan=[0,0];S.draft=[];S.applianceStart=null;S.repairEdge=[];S.copyMarks=[];S.copyIndex=null;S.planMarks=[];S.planIndex=null;S.spanMarks=[];S.spanIndex=null;S.tool='idle';S.selected=null;const p=current();S.compare=hasPreview(p)?'split':'before';if(p?.edits.length){S.selected=0;syncFields(p.edits[0]);}if(p?.prosthesis)syncAppliance(p.prosthesis);else{$('applianceAngle').value=key==='upper'?'top':'front';$('applianceMargin').value=0;$('applianceAnatomy').value=key==='face'?'anterior':'posterior';if(key==='upper'||key==='face')$('applianceArch').value='upper';}$('applianceFine').open=false;refresh();}
function showGallery(on){S.gallery=on;$('photoHome').hidden=on;$('photoGallery').hidden=!on;for(const [id,active]of [['navPhoto',!on],['navGallery',on]])if(active)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current');window.scrollTo(0,0);refresh();}
function renderGallery(){if(document.documentElement.dataset.offline==='true')return;const root=$('scanCards');root.replaceChildren();for(const m of SCAN_LIBRARY){const card=el('article',undefined,'card gallery-card'),img=el('img');img.src='./assets/model-'+m.id+'.webp';img.alt=tr(m.fr,m.en);img.loading='lazy';const body=el('div',undefined,'gallery-info'),name=el('h2',tr(m.fr,m.en)),meta=el('p',tr(...m.kind)+' · CC BY 4.0','kicker'),detail=el('p',tr(...m.detail),'subtle'),source=el('p',m.author+' · '+new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-GB').format(m.triangles)+' triangles','gallery-meta'),links=el('div',undefined,'gallery-links'),open=el('a',tr('Ouvrir en 3D','Open in 3D'),'button primary'),ref=el('a',tr('Source','Source'),'text-link');open.href='./studio.html?model='+m.id;open.target='_blank';open.rel='noopener';ref.href=m.source;ref.target='_blank';ref.rel='noopener noreferrer';links.append(open,ref);body.append(meta,name,detail,source,links);card.append(img,body);root.append(card);}}
function setExpanded(value){
 S.expanded=value;$('photoWork').classList.toggle('is-expanded',value);document.documentElement.classList.toggle('zoomed',value);for(const node of document.querySelectorAll('.masthead,#photoHome>.intro,.case-progress,.intake,.review,#photoHome>.footer-note'))node.inert=value;
 if(S.tool!=='repair'&&S.tool!=='copy'&&S.tool!=='plan'&&S.tool!=='clean'&&S.tool!=='span'&&S.tool!=='adjust')S.tool='idle';S.draft=[];refresh();$('expandPhoto').focus({preventScroll:true});
}
function applyTrace(){const p=current();if(!p||S.tool!=='trace'||S.busy)return;
 if(!validMask(S.draft)){toast('Tracez une zone fermée, assez large et sans croiser les bords.','Trace an area large enough, without crossing its edges.');return;}
 if(p.edits.length>=24){toast('Supprimez une zone avant d’en ajouter une autre.','Remove an area before adding another.');return;}
 p.edits.push(validateEdit({points:S.draft,...formEdit(),source:null}));p.edited=null;S.selected=p.edits.length-1;S.draft=[];S.tool='idle';S.compare='after';refresh();
}
function pointerPoint(event){const b=viewport.getBoundingClientRect();return imagePoint(event.clientX-b.left,event.clientY-b.top,rect);}
// Keep the photo point under (x, y) in place while the zoom changes; dx, dy then move the photo.
function zoomAt(zoom,x,y,dx=0,dy=0){
 const p=current();if(!p||!rect)return;const W=viewport.clientWidth,H=viewport.clientHeight,[u,v]=imagePoint(x,y,rect);S.zoom=clamp(zoom,1,5);
 const r=fitPhoto(p.base.width,p.base.height,W,H,S.zoom,[0,0]),mx=Math.max(0,(r.width-W)/2),my=Math.max(0,(r.height-H)/2);
 S.pan=[mx?clamp((x+dx-u*r.width-(W-r.width)/2)/mx,-1,1):0,my?clamp((y+dy-v*r.height-(H-r.height)/2)/my,-1,1):0];
 rect=fitPhoto(p.base.width,p.base.height,W,H,S.zoom,S.pan);$('photoZoom').value=S.zoom;$('zoomValue').textContent=String(Number(S.zoom.toFixed(1)))+'×';canvas.dataset.grab=String(S.zoom>1||!!activeCopy()||!!activeTooth()||!!activeSpan());queueDraw();
}
const fingers=new Map();let pinch=null,liveFrame=0;
const pinchState=()=>{const [m,n]=[...fingers.values()];return {d:Math.max(12,Math.hypot(m.x-n.x,m.y-n.y)),x:(m.x+n.x)/2,y:(m.y+n.y)/2};};
const insideShape=(shape,[u,v])=>{let odd=false;for(let i=0,j=shape.length-1;i<shape.length;j=i++){const m=shape[j],n=shape[i];if((m[1]>v)!==(n[1]>v)&&u<(n[0]-m[0])*(v-m[1])/(n[1]-m[1])+m[0])odd=!odd;}return odd;};
// What a drag starting here moves: a mark of the repair, the selected tooth, or the photo itself.
function dragTarget(event){
 const p=current(),b=viewport.getBoundingClientRect(),point=pointerPoint(event);
 if(S.tool==='adjust'&&p?.repair?.edge){let best=null,far=26;for(const key of ['p','tip','q']){const [u,v]=p.repair.edge[key],d=Math.hypot(rect.x+u*rect.width-(event.clientX-b.left),rect.y+v*rect.height-(event.clientY-b.top));if(d<far){far=d;best=key;}}if(best)return {kind:'mark',key:best,from:structuredClone(p.repair)};}
 const sp=activeSpan();
 if(S.tool==='idle'&&sp&&S.compare!=='before'){let best=null,far=26;for(const key of ['left','right','gum','edge']){const [u,v]=sp[key],d=Math.hypot(rect.x+u*rect.width-(event.clientX-b.left),rect.y+v*rect.height-(event.clientY-b.top));if(d<far){far=d;best=key;}}
  if(best||spanOutlines(p,sp).some(o=>insideShape(o,point)))return {kind:'span',key:best??'all',from:structuredClone(sp)};}
 const t=activeTooth();
 if(S.tool==='idle'&&t&&S.compare!=='before'){
  let best=null,far=24;for(const [key,[u,v]] of Object.entries(toothHandles(p,t))){const d=Math.hypot(rect.x+u*rect.width-(event.clientX-b.left),rect.y+v*rect.height-(event.clientY-b.top));if(d<far){far=d;best=key;}}
  if(best||insideShape(fittedOutline(t,p.base.width,p.base.height),point))return {kind:'tooth',key:best??'all',from:structuredClone(t)};
 }
 const c=activeCopy(),fit=p?.copyFits[S.copyIndex];
 if(S.tool==='idle'&&c&&fit?.ok&&S.compare!=='before'&&insideShape(fit.shape,point))return {kind:'copy',from:{...c},frame:fit.frame};
 return {kind:'photo'};
}
function moveTarget(d){
 const p=current();if(!p)return;const dx=d.dx/rect.width,dy=d.dy/rect.height;
 if(d.target.kind==='mark'){
  const edge=structuredClone(d.target.from.edge);edge[d.target.key]=[clamp(edge[d.target.key][0]+dx,0,1),clamp(edge[d.target.key][1]+dy,0,1)];
  try{p.repair=validateRepair({edge});p.edited=null;}catch{}
 }else if(d.target.kind==='span'){
  const t=structuredClone(d.target.from);for(const k of d.target.key==='all'?['left','right','gum','edge']:[d.target.key])t[k]=[clamp(t[k][0]+dx,0,1),clamp(t[k][1]+dy,0,1)];p.plan.spans[S.spanIndex]=t;queueDraw();return;
 }else if(d.target.kind==='tooth'){
  // only the outline follows the finger; the tooth is drawn again when it is released
  const t=structuredClone(d.target.from),W=p.base.width,H=p.base.height,f=toothFrame(t,W,H),move=q=>[clamp(q[0]+dx,0,1),clamp(q[1]+dy,0,1)],side=(dx*W*f.e[0]+dy*H*f.e[1])/f.h,key=d.target.key;
  if(key==='neck'||key==='all')t.neck=move(t.neck);if(key==='edge'||key==='all')t.edge=move(t.edge);
  if(key==='left')t.left=clamp(t.left-side,.08,1.2);if(key==='right')t.right=clamp(t.right+side,.08,1.2);
  if(key==='neck'||key==='edge'){const g=toothFrame(t,W,H);t.left=clamp(f.l/g.h,.08,1.2);t.right=clamp(f.r/g.h,.08,1.2);}
  p.plan.teeth[S.planIndex]=t;queueDraw();return;
 }else{
  const {e,v,gap}=d.target.frame,X=dx*p.base.width,Y=dy*p.base.height,c=d.target.from;
  p.copies[S.copyIndex]={...c,side:clamp(c.side+(X*e[0]+Y*e[1])/gap,-1,1),shift:clamp(c.shift+(X*v[0]+Y*v[1])/gap,-1,1)};p.edited=null;
 }
 S.compare='after';queueDraw();
}
canvas.addEventListener('pointerdown',event=>{
 if(S.busy||!rect||event.button!==0)return;canvas.setPointerCapture(event.pointerId);fingers.set(event.pointerId,{x:event.clientX,y:event.clientY});
 if(fingers.size===2){if(drag?.move&&drag.target.kind!=='photo')finishDrag(drag);drag=null;pinch=pinchState();return;}
 if(fingers.size>2)return;
 drag={id:event.pointerId,x:event.clientX,y:event.clientY,pan:S.pan.slice(),move:false,target:dragTarget(event)};
});
canvas.addEventListener('pointermove',event=>{
 if(fingers.has(event.pointerId))fingers.set(event.pointerId,{x:event.clientX,y:event.clientY});
 if(pinch&&fingers.size===2){const next=pinchState(),b=viewport.getBoundingClientRect();zoomAt(S.zoom*next.d/pinch.d,pinch.x-b.left,pinch.y-b.top,next.x-pinch.x,next.y-pinch.y);pinch=next;return;}
 if(!drag||event.pointerId!==drag.id)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.move=true;if(!drag.move||!rect)return;
 if(drag.target.kind!=='photo'){drag.dx=dx;drag.dy=dy;const d=drag;if(!liveFrame)liveFrame=requestAnimationFrame(()=>{liveFrame=0;if(drag===d)moveTarget(d);});return;}
 const x=Math.max(1,(rect.width-viewport.clientWidth)/2),y=Math.max(1,(rect.height-viewport.clientHeight)/2);S.pan=[clamp(drag.pan[0]+dx/x,-1,1),clamp(drag.pan[1]+dy/y,-1,1)];queueDraw();
});
canvas.addEventListener('wheel',event=>{if(!rect||!current()||!(event.ctrlKey||S.expanded||S.zoom>1))return;event.preventDefault();const b=viewport.getBoundingClientRect();zoomAt(S.zoom*Math.exp(-event.deltaY*.0022),event.clientX-b.left,event.clientY-b.top);},{passive:false});
canvas.addEventListener('pointercancel',event=>{fingers.delete(event.pointerId);if(fingers.size<2)pinch=null;if(drag?.move&&drag.target.kind!=='photo')finishDrag(drag);drag=null;});
// A drag that ends where nothing safe can be drawn goes back to where it started.
function finishDrag(d){
 const p=current();if(!p)return;if(d.dx!==undefined)moveTarget(d);
 if(d.target.kind==='span'){try{p.plan=validatePlan(p.plan);const f=spanTeeth(p.plan.spans[S.spanIndex],p.base.width,p.base.height);if(!(f.len>40&&f.tall>24))throw new Error('small');}catch{p.plan.spans[S.spanIndex]=d.target.from;}p.edited=null;}
 else if(d.target.kind==='tooth'){try{p.plan=validatePlan(p.plan);}catch{p.plan.teeth[S.planIndex]=d.target.from;}p.edited=null;}
 else if(d.target.kind==='mark'){const fix=repairFor(p);if(!fix?.ok){p.repair=d.target.from;p.edited=null;toast(...repairMessage(fix?.reason));}}
 else{compose(p);if(!p.copyFits[S.copyIndex]?.ok){p.copies[S.copyIndex]=d.target.from;p.edited=null;}}
 refresh();
}
canvas.addEventListener('pointerup',event=>{
 fingers.delete(event.pointerId);if(pinch){if(fingers.size<2)pinch=null;drag=null;return;}
 if(!drag||event.pointerId!==drag.id)return;const moved=drag.move,done=drag;drag=null;if(moved&&done.target.kind!=='photo'){finishDrag(done);return;}if(moved||S.busy||!rect||done.target.kind==='span')return;const point=pointerPoint(event);if(!validPoint(point))return;
 if(S.tool==='prosthesis'){placeAppliancePoint(current(),point);return;}
 if(S.tool==='repair'){void placeRepairPoint(current(),point);return;}
 if(S.tool==='copy'){void placeCopyPoint(current(),point);return;}
 if(S.tool==='plan'){void placePlanPoint(current(),point);return;}
 if(S.tool==='span'){void placeSpanPoint(current(),point);return;}
 if(S.tool==='idle'&&S.compare!=='before'){const p=current(),spans=p?.stage>=3?p.plan.spans??[]:[],hit=spans.findLastIndex((t,i)=>spanShown(p.plan,i)&&spanOutlines(p,t).some(o=>insideShape(o,point)));if(hit>=0||S.spanIndex!==null){selectSpan(hit>=0?hit:null);refresh();return;}}
 if(S.tool==='clean'){
  // one tap: brown that is left is cleaned; a place that was cleaned is brought back
  const p=current(),stage=p.stage,W=p.base.width,H=p.base.height,done=(p.scaled?.mask[Math.min(H-1,Math.floor(point[1]*H))*W+Math.min(W-1,Math.floor(point[0]*W))]??0)>90,away=q=>Math.hypot(q[0]-point[0],(q[1]-point[1])*H/W)>.024;
  let spots=(p.plan.spots??[]).filter(away),keeps=(p.plan.keeps??[]).filter(away);if(done)keeps=[...keeps,point];else spots=[...spots,point];
  if(spots.length<=60&&keeps.length<=60){changePlan(p,{...p.plan,spots,keeps});p.stage=stage;}refresh();return;}
 if(S.tool==='idle'&&S.compare!=='before'){const p=current(),teeth=p?.plan.teeth??[],hit=p?teeth.findLastIndex(t=>p.stage>=(t.kind==='crown'?3:2)&&insideShape(fittedOutline(t,p.base.width,p.base.height),point)):-1;if(hit>=0||S.planIndex!==null){selectTooth(hit>=0?hit:null);refresh();return;}}
 if(S.tool==='idle'&&S.compare!=='before'){const fits=current()?.copyFits??[],i=fits.findLastIndex(f=>f.ok&&insideShape(f.shape,point));if(i>=0||S.copyIndex!==null){selectCopy(i>=0?i:null);refresh();return;}}
 if(S.tool==='enamel'){
  const p=current(),a=p?.prosthesis;if(!a)return;
  const next=validatePhotoAppliance({...a,enamelPoint:point});
  if(!photoEnamel(p.base,next)){toast('Émail difficile à isoler ici. Touchez le milieu d’une dent bien éclairée.','Could not isolate enamel there. Tap the middle of a well-lit tooth.');return;}
  p.prosthesis=next;p.edited=null;S.tool='idle';S.compare='after';refresh();return;
 }
 if(S.tool==='sample'&&activeEdit()){activeEdit().source=point;current().edited=null;S.compare='after';S.tool='idle';refresh();return;}
 if(S.tool==='trace'){if(S.draft.length>=3&&Math.hypot((point[0]-S.draft[0][0])*rect.width,(point[1]-S.draft[0][1])*rect.height)<9){applyTrace();return;}if(S.draft.length<40){S.draft.push(point);refresh();}}
});
function confirmReplace(){return !VIEWS.some(k=>S.photos[k])||S.demo||window.confirm(tr('Remplacer les photos et les modifications de ce dossier ?','Replace the photos and edits in this case?'));}
function resetFields(){for(const id of ['photoAlias','photoFee','photoNotes'])$(id).value='';$('photoTreatment').value='discussion';}
function storePhoto(key,photo){
 if(S.busy)return false;
 if(S.photos[key]&&!S.demo&&hasPreview(S.photos[key])&&!window.confirm(tr('Remplacer cette photo et ses modifications ?','Replace this photo and its edits?')))return false;
 if(S.demo){S.photos=emptyPhotos();resetFields();}
 S.demo=false;S.photos[key]=photo;chooseView(key);toast('Photo enregistrée dans le dossier sur cet appareil.','Photo saved to this case on this device.');return true;
}
const guidedCamera=mountGuidedCamera({get:$,tr,normalizeImage,decodeImage:file=>withImage(file,normalizeImage),save:storePhoto,onAccepted:()=>{const title=$('photoViewTitle');title.scrollIntoView({block:'start'});title.focus({preventScroll:true});},viewName,allowCamera:document.documentElement.dataset.offline!=='true'});
const demoMask=(pixels,w,h)=>pixels.map(([x,y])=>[x/w,y/h]);
async function demo(mode){
 if(S.busy||!confirmReplace())return false;S.busy=true;refresh();
 try{const response=await fetch('./assets/demo-phone.webp');if(!response.ok)throw new Error();const result=await withImage(await response.blob(),image=>{const width=image.width/2,h=image.height;return {face:normalizeImage(image,[0,0,width,h]),mouth:normalizeImage(image,[width,0,width,h])};});
  const face=demoMask([[363,670],[371,661],[386,662],[397,674],[403,691],[399,704],[388,707],[367,704],[360,699],[360,683]],768,1024);
  const mouth=demoMask([[403,520],[418,520],[431,524],[444,531],[454,541],[456,550],[435,551],[420,550],[408,546],[404,537]],768,1024);
  result.face.edits=[validateEdit({points:face,mode:'shade',shade:'B1',amount:.7,source:null})];result.mouth.edits=[validateEdit({points:mouth,mode:'shape',shade:'A2',amount:.94,source:[.599,.502]})];
  S.photos={...emptyPhotos(),...result};S.demo=true;resetFields();$('photoAlias').value='DÉMO 01';$('photoTreatment').value='composite';$('photoFee').value='35000';$('photoNotes').value=tr('Exemple fictif : discuter de la forme d’un bord incisif et de la teinte sur deux photos. Examen clinique nécessaire avant toute décision.','Fictional example: discuss an incisal edge and shade using two photos. A clinical examination is needed before any decision.');chooseView('mouth');toast('Cas fictif chargé. Comparez ou ouvrez la vue du visage.','Fictional case loaded. Compare or open the face view.');
  if(mode==='crown'){
   result.mouth.edits=[];result.mouth.prosthesis=validatePhotoAppliance({type:'crown',arch:'upper',anatomy:'anterior',shade:'A2',angle:'front',a:[.528,.388],b:[.665,.388],anchor:'gum',enamelPoint:[.432,.455],offset:0,scale:1.08,height:1.00,rotation:1,opacity:1});
   $('photoAlias').value='DÉMO COURONNE';$('photoTreatment').value='crown';$('photoFee').value='';$('photoNotes').value=tr('Cas fictif. Aperçu visuel d’une couronne antérieure. La lumière et la teinte sont adaptées à cette photo.','Fictional case. Visual preview of a front crown. Light and shade are adapted to this photograph.');chooseView('mouth');
  }
  if(mode==='plan'){
   const steps=await fetch('./assets/demo-plan.webp');if(!steps.ok)throw new Error();S.photos.mouth=await withImage(await steps.blob(),normalizeImage);await loadLibrary();result.face.edits=[];
   S.photos.mouth.plan=validatePlan({scaling:.9,teeth:[
    {n:12,kind:'composite',neck:[.308,.407],edge:[.309,.528],left:.32,right:.32},{n:22,kind:'composite',neck:[.720,.402],edge:[.727,.532],left:.27,right:.30},{n:21,kind:'crown',neck:[.601,.388],edge:[.601,.545],left:.41,right:.41}]});
   $('photoAlias').value='DÉMO ÉTAPES';$('photoTreatment').value='crown';$('photoFee').value='';$('photoNotes').value=tr('Cas fictif. Détartrage, composites sur 12 et 22, puis restauration de la 21 absente. Apparence possible, à confirmer par un examen clinique.','Fictional case. Scaling, fillings on 12 and 22, then restoration of missing tooth 21. A possible appearance, to be confirmed by a clinical examination.');chooseView('mouth');
  }
  if(mode==='gap'){
   const file=await fetch('./assets/demo-gap.webp');if(!file.ok)throw new Error();S.photos.mouth=await withImage(await file.blob(),normalizeImage);
   result.face.edits=[];S.photos.mouth.copies=[validateCopy({a:[.519,.412],b:[.683,.412],donor:[.44,.465]})];
   $('photoAlias').value='DÉMO DENT ABSENTE';$('photoTreatment').value='bridge';$('photoFee').value='';$('photoNotes').value=tr('Cas fictif. La 21 absente est reproduite à partir de la 11 du même patient. Apparence possible, à confirmer par un examen clinique.','Fictional case. Missing tooth 21 is reproduced from tooth 11 of the same patient. A possible appearance, to be confirmed by a clinical examination.');chooseView('mouth');
  }
  if(mode==='repair'){
   result.face.edits=[];result.mouth.edits=[];result.mouth.repair=validateRepair({edge:{p:[.531,.52],tip:[.5617,.5322],q:[.596,.537]}});
   $('photoAlias').value='DÉMO RÉPARATION';$('photoTreatment').value='composite';$('photoFee').value='';$('photoNotes').value=tr('Cas fictif. Reconstruction visuelle de l’angle cassé de la 11 à partir de l’émail de la même dent. Examen clinique nécessaire avant toute décision.','Fictional case. Visual rebuild of the broken corner of tooth 11 from the same tooth’s own enamel. A clinical examination is needed before any decision.');chooseView('mouth');
  }
  return true;
 }catch{toast('Le cas de démonstration n’a pas pu être chargé.','The demo case could not load.');return false;}finally{S.busy=false;refresh();}
}
function metadata(){const raw=$('photoFee').value,fee=raw===''?null:Number(raw);if(fee!==null&&(!Number.isInteger(fee)||fee<0||fee>100000000))throw new Error('fee');return {alias:$('photoAlias').value.trim(),notes:$('photoNotes').value.trim(),treatment:$('photoTreatment').value,fee,demo:S.demo};}
function saveCase(){
 try{const data=validateCase({format:'serp-zing-photo-case',version:8,...metadata(),photos:Object.fromEntries(VIEWS.map(k=>[k,S.photos[k]?{image:S.photos[k].base.toDataURL('image/jpeg',.91),edits:S.photos[k].edits,prosthesis:S.photos[k].prosthesis,repair:S.photos[k].repair,copies:S.photos[k].copies,plan:S.photos[k].plan}:null]))});const blob=new Blob([JSON.stringify(data)],{type:'application/json'});if(blob.size>MAX_CASE_BYTES)throw new Error('size');const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='serp-zing-dossier-photo.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Dossier exporté avec les photos. Gardez ce fichier en lieu sûr.','Case exported with its photos. Store the file securely.');}
 catch{toast('Vérifiez le montant ou la taille du dossier avant l’export.','Check the estimate or case size before exporting.');}
}
async function openCase(file){
 if(!file||S.busy||!confirmReplace())return;S.busy=true;refresh();
 try{if(file.size>MAX_CASE_BYTES)throw new Error();const data=validateCase(JSON.parse(await file.text())),result=emptyPhotos();
  for(const key of VIEWS){const photo=data.photos[key];if(!photo)continue;const [header,body]=photo.image.split(','),bytes=Uint8Array.from(atob(body),c=>c.charCodeAt(0));const p=await withImage(new Blob([bytes],{type:header.slice(5,-7)}),image=>normalizeImage(image));p.edits=photo.edits;p.prosthesis=photo.prosthesis??null;p.repair=photo.repair??null;p.copies=photo.copies??[];if(photo.plan){p.plan=photo.plan;if(p.plan.teeth.length||p.plan.spans?.length||p.plan.auto)await loadLibrary();if(p.plan.auto){await loadFinder();if(scanOf(p).ok&&p.scan.upper.length===p.plan.auto.seen.length)setTimeout(()=>void drawOptions(p),300);else delete p.plan.auto;}}if(p.repair)repairFor(p);result[key]=p;}
  S.photos=result;S.demo=data.demo;$('photoAlias').value=data.alias;$('photoFee').value=data.fee??'';$('photoNotes').value=data.notes;$('photoTreatment').value=data.treatment;chooseView(VIEWS.find(key=>result[key]));toast('Dossier ouvert.','Case opened.');
 }catch{toast('Ce dossier photo est illisible ou incompatible.','This photo case is unreadable or unsupported.');}finally{S.busy=false;refresh();}
}
// The report shows every treatment step when there is more than one.
function reportSteps(p){
 if(p.plan.auto&&hasNetwork()&&library){const options=autoOptions(p);if(options.length){
  const keep=[p.plan.auto.show,p.stage],copy=c=>{const o=photoCanvas(c.width,c.height);o.getContext('2d').drawImage(c,0,0);return o;},{auto,...rest}=p.plan;p.plan.auto.show=null;p.edited=null;const out=hasPreview(p)?reportStages(p).map(([l,c])=>[l,copy(c)]):[];
  options.forEach((o,k)=>{p.plan.auto.show=optionKey(o);p.stage=3;p.edited=null;out.push([tr('Option ','Option ')+(k+1)+' : '+tr(...OPTION_NAMES[o.id]),copy(compose(p))]);});[p.plan.auto.show,p.stage]=keep;p.edited=null;return out;}}
 const options=(p.plan.spans??[]).map((t,i)=>t.option?i:-1).filter(i=>i>=0);if(options.length<2)return reportStages(p);
 // several options drawn: the steps before, then one picture for each option
 const keep=[p.plan.shown,p.stage],copy=c=>{const o=document.createElement('canvas');o.width=c.width;o.height=c.height;o.getContext('2d').drawImage(c,0,0);return o;},out=reportStages(p).slice(0,-1);
 options.forEach((i,k)=>{p.plan.shown=i;p.stage=3;p.edited=null;out.push([tr('Option ','Option ')+(k+1)+' : '+spanName(p.plan.spans[i]),copy(compose(p))]);});[p.plan.shown,p.stage]=keep;p.edited=null;return out;
}
function reportStages(p){
 if(!hasPreview(p))return [];const steps=planSteps(p),keep=p.stage;if(steps.length<2){p.stage=3;p.edited=null;return [[tr('Aperçu simulé','Simulated preview'),compose(p)]];}
 const out=steps.map((n,i)=>{p.stage=i===steps.length-1?3:n;p.edited=null;return [(i+1)+'. '+tr('Après : ','After: ')+stepName(n).toLowerCase(),compose(p)];});p.stage=keep;p.edited=null;return out;
}
function report(){
 let info;try{info=metadata();}catch{toast('Saisissez une estimation entière et positive en FCFA.','Enter a nonnegative whole estimate in FCFA.');return;}
 const root=$('phoneReportBody'),head=el('header',undefined,'report-head'),title=el('h1',tr('Compte rendu de consultation','Consultation summary'));title.id='phoneReportTitle';head.append(el('small','SERP-ZING / '+(S.demo?tr('CAS FICTIF','FICTIONAL CASE'):tr('STUDIO PHOTO','PHOTO STUDIO'))),title);
 const content=el('div',undefined,'report-content'),meta=el('div',undefined,'report-meta'),option=$('photoTreatment').selectedOptions[0].textContent;
 for(const [label,value]of [[tr('Référence','Reference'),info.alias||'—'],[tr('Option discutée','Option discussed'),option],[S.demo?tr('Montant fictif','Fictional amount'):tr('Estimation indicative','Indicative estimate'),info.fee===null?'—':new Intl.NumberFormat(lang==='fr'?'fr-CM':'en-CM').format(info.fee)+' FCFA']]){const item=el('div');item.append(el('small',label),el('strong',value));meta.append(item);}content.append(meta);
 for(const key of VIEWS){const p=S.photos[key];if(!p)continue;const section=el('section',undefined,'report-view'),pair=el('div',undefined,'report-pair');section.append(el('h2',viewName(key)));for(const [label,c]of [[tr('Photo originale','Original photo'),p.base],...reportSteps(p)]){const figure=el('figure'),img=el('img');img.src=c.toDataURL('image/jpeg',.89);img.alt=label;figure.append(img,el('figcaption',label));pair.append(figure);}section.append(pair);if(p.prosthesis){const a=p.prosthesis,spec=PHOTO_APPLIANCES[a.type],preview=photoCanvas(380,200),figure=el('figure',undefined,'report-appliance'),img=el('img');paintApplianceSolo(preview,a.type,a.shade,'front',a.arch,a.anatomy);img.src=preview.toDataURL('image/jpeg',.89);img.alt=tr(spec.fr,spec.en);figure.append(img,el('figcaption',tr('Prothèse seule · ','Prosthesis alone · ')+tr(spec.fr,spec.en)));section.append(figure);}content.append(section);}
 if(info.notes)content.append(el('h2',tr('Motif du choix et points à vérifier','Rationale and points to verify')),el('p',info.notes,'report-notes'));
 content.append(el('p',tr('Aperçu esthétique 2D. Cette simulation ne constitue ni un diagnostic, ni une mesure, ni une validation du traitement ou de l’adaptation prothétique.','2D appearance preview. This simulation is not a diagnosis, measurement, or validation of a treatment or prosthesis fit.'),'report-disclaimer'));
 root.replaceChildren(head,content);$('phoneReport').showModal();
}
for(const key of VIEWS){
 $(key+'CameraButton').onclick=()=>guidedCamera.open(key);
 for(const kind of ['File','Take']){const input=$(key+kind);input.onchange=()=>{const file=input.files?.[0];input.value='';void guidedCamera.openFile(key,file);};}
}
$('presentDemo').onclick=async()=>{if(await demo()){S.split=.56;setExpanded(true);}};
$('demoPlan').onclick=async()=>{if(await demo('plan')){S.compare='after';S.zoom=2;setExpanded(true);refresh();}};
$('demoGap').onclick=async()=>{if(await demo('gap')){S.split=.71;S.zoom=2;setExpanded(true);}};
$('demoRepair').onclick=async()=>{if(await demo('repair')){S.split=.5;S.zoom=2;setExpanded(true);}};
$('demoCrown').onclick=async()=>{if(await demo('crown')){S.split=.54;S.zoom=1.65;setExpanded(true);}};
$('demoPhoto').onclick=$('emptyDemo').onclick=demo;$('navPhoto').onclick=()=>showGallery(false);$('navGallery').onclick=()=>showGallery(true);
$('photoLang').onclick=()=>{lang=lang==='fr'?'en':'fr';try{localStorage.setItem('prosthosmile-language',lang);}catch{}textLanguage();};
$('viewFace').onclick=()=>chooseView('face');$('viewMouth').onclick=()=>chooseView('mouth');$('viewUpper').onclick=()=>chooseView('upper');
for(const [id,mode]of [['photoBefore','before'],['photoAfter','after'],['photoCompare','split']])$(id).onclick=()=>{S.compare=mode;refresh();};
$('photoSplit').oninput=()=>{S.split=Number($('photoSplit').value)/100;$('photoDivider').style.left=S.split*100+'%';queueDraw();};
$('photoZoom').oninput=()=>{S.zoom=Number($('photoZoom').value);if(S.zoom===1)S.pan=[0,0];$('zoomValue').textContent=String(Number(S.zoom.toFixed(1)))+'×';queueDraw();};
$('expandPhoto').onclick=()=>setExpanded(!S.expanded);$('panPhoto').onclick=()=>{S.tool=S.tool==='pan'?'idle':'pan';S.draft=[];refresh();};
$('tracePhoto').onclick=()=>{dropTools();S.copyIndex=null;S.selected=null;S.tool='trace';S.compare='before';refresh();};$('cancelTrace').onclick=()=>{S.draft.pop();refresh();};$('finishTrace').onclick=applyTrace;
$('samplePhoto').onclick=()=>{S.tool=S.tool==='sample'?'idle':'sample';S.compare='before';refresh();};$('undoEdit').onclick=()=>{const p=current();if(!p||S.selected===null)return;p.edits.splice(S.selected,1);p.edited=null;S.selected=null;S.tool='idle';S.compare=hasPreview(p)?'after':'before';refresh();};
$('photoMode').onchange=$('photoShade').onchange=$('photoAmount').oninput=updateEdit;
$('placeAppliance').onclick=()=>{if(!current())return;S.tool='prosthesis';dropTools();S.copyIndex=null;S.compare='before';S.draft=[];refresh();viewport.scrollIntoView({block:'nearest'});};
$('applianceEnamel').onclick=()=>{if(!current()?.prosthesis)return;const selecting=S.tool!=='enamel';S.tool=selecting?'enamel':'idle';S.compare=selecting?'before':'after';S.draft=[];S.applianceStart=null;refresh();if(selecting)viewport.scrollIntoView({block:'nearest'});};
$('applianceAutoEnamel').onclick=()=>{const p=current();if(!p?.prosthesis)return;p.prosthesis=validatePhotoAppliance({...p.prosthesis,enamelPoint:undefined});p.edited=null;S.tool='idle';S.compare='after';refresh();};
for(const id of ['applianceType','applianceArch','applianceAnatomy','applianceShade','applianceAngle'])$(id).onchange=updateAppliance;
for(const id of ['applianceWidth','applianceHeight','applianceRotation','applianceOpacity','applianceMargin'])$(id).oninput=updateAppliance;
$('bridgeGuides').onchange=event=>{S.bridgeGuides=event.target.checked;queueDraw();};
$('removeAppliance').onclick=()=>{const p=current();if(!p)return;p.prosthesis=null;p.edited=null;S.tool='idle';S.applianceStart=null;S.compare=hasPreview(p)?'after':'before';refresh();$('placeAppliance').focus();};
$('repairTooth').onclick=$('quickRepair').onclick=()=>beginTool('repair');$('adjustRepair').onclick=()=>beginTool('adjust');$('addCopy').onclick=$('quickCopy').onclick=()=>beginTool('copy');
$('addPlanTooth').onclick=$('quickPlan').onclick=()=>beginTool('plan');
$('cleanSpot').onclick=()=>beginTool('clean');$('undoSpot').onclick=()=>{const p=current(),stage=p?.stage;if(!p)return;changePlan(p,{...p.plan,spots:[],keeps:[]});p.stage=stage;refresh();};
const setScaling=()=>{const p=current();if(!p)return;dropTools();S.tool='idle';changePlan(p,{...p.plan,scaling:$('planScaling').checked?Number($('planScalingAmount').value)/100:0});refresh();};$('planScaling').onchange=setScaling;$('planScalingAmount').onchange=setScaling;
$('autoScan').onclick=()=>void autoScan();$('autoScanLow').onclick=()=>void autoScan('lower');for(const b of $('lightRow').querySelectorAll('button'))b.onclick=()=>chooseLight(Number(b.dataset.light));$('rightOut').onclick=()=>shiftNumbers(-1,1);$('rightIn').onclick=()=>shiftNumbers(-1,-1);$('leftOut').onclick=()=>shiftNumbers(1,1);$('leftIn').onclick=()=>shiftNumbers(1,-1);$('addSpan').onclick=$('quickSpan').onclick=()=>{S.spanOption=null;beginTool('span');};for(const id of ['spanFrom','spanTo'])$(id).onchange=()=>{if(activeSpan())updateSpan(spanRange());};$('spanKind').onchange=()=>updateSpan({kind:$('spanKind').value});$('spanTone').onchange=()=>updateSpan({tone:Number($('spanTone').value)/100});$('spanFlange').onchange=()=>updateSpan({flange:Number($('spanFlange').value)/100});
$('removeSpan').onclick=()=>{const p=current(),i=S.spanIndex;if(!activeSpan())return;S.spanIndex=null;changePlan(p,{...p.plan,spans:p.plan.spans.filter((_,k)=>k!==i),shown:Math.max(0,(p.plan.shown??0)-((p.plan.shown??0)>=i?1:0))});refresh();$('addSpan').focus();};
$('planTooth').onchange=()=>{if(activeTooth())updateTooth({n:Number($('planTooth').value)});};$('planKind').onchange=()=>{if(activeTooth())updateTooth({kind:$('planKind').value});};$('planTone').onchange=()=>updateTooth({tone:Number($('planTone').value)/100});
$('removePlanTooth').onclick=()=>{const p=current();if(!activeTooth())return;const teeth=p.plan.teeth.filter((_,i)=>i!==S.planIndex);S.planIndex=null;changePlan(p,{...p.plan,teeth});refresh();$('addPlanTooth').focus();};
$('removeCopy').onclick=()=>{const p=current();if(!activeCopy())return;p.copies.splice(S.copyIndex,1);p.edited=null;S.copyIndex=null;S.compare=hasPreview(p)?'after':'before';refresh();$('addCopy').focus();};
for(const [id,key] of [['copyWidth','width'],['copyHeight','height'],['copyTone','tone']])$(id).oninput=()=>updateCopy({[key]:Number($(id).value)/100});
for(const [id,key] of [['copyMirror','mirror'],['copyGum','gum']])$(id).onchange=()=>updateCopy({[key]:$(id).checked});
$('removeRepair').onclick=()=>{const p=current();if(!p)return;p.repair=null;p.fix=null;p.edited=null;S.tool='idle';S.repairEdge=[];S.compare=hasPreview(p)?'after':'before';refresh();$('repairTooth').focus();};
$('showAppliance').onclick=()=>{S.applianceOutside='front';renderApplianceOutside();$('applianceDialog').showModal();};
$('applianceFront').onclick=$('applianceTop').onclick=event=>{S.applianceOutside=event.currentTarget.id==='applianceTop'?'top':'front';renderApplianceOutside();};
$('closeAppliance').onclick=()=>$('applianceDialog').close();
$('caseFile').onchange=()=>{const file=$('caseFile').files[0];$('caseFile').value='';void openCase(file);};$('savePhotoCase').onclick=saveCase;
$('clearPhotoCase').onclick=()=>{if(!confirmReplace())return;S.photos=emptyPhotos();S.demo=false;resetFields();chooseView('face');};
$('captureStep').onclick=()=>{const input=$((VIEWS.find(key=>!S.photos[key])??S.view)+'File');input.scrollIntoView({block:'center'});input.focus({preventScroll:true});};
$('compareStep').onclick=()=>{
 const key=[S.view,'mouth','face','upper'].find(k=>hasPreview(S.photos[k]))??[S.view,'mouth','face','upper'].find(k=>S.photos[k]);
 if(!key)return;
 chooseView(key);const title=$('photoViewTitle');title.scrollIntoView({block:'center'});title.focus({preventScroll:true});
};
$('presentReport').onclick=$('reportStep').onclick=$('makePhotoReport').onclick=report;$('closePhotoReport').onclick=()=>$('phoneReport').close();$('printPhotoReport').onclick=()=>window.print();
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!drag&&!$('phoneReport').open&&!$('captureDialog').open&&!$('applianceDialog').open){if(S.expanded)setExpanded(false);else if(S.tool!=='idle'){S.tool='idle';dropTools();refresh();}}});
if(globalThis.ResizeObserver)new ResizeObserver(queueDraw).observe(viewport);else window.addEventListener('resize',queueDraw);
textLanguage();
