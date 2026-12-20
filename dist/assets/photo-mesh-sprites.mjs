import {PHOTO_MESH_META} from './photo-models/meta.mjs?v=0.20';
import {adaptEnamelPixels} from './enamel-photo.mjs?v=0.24';
const shadeAdjust={natural:[0,0,0],A1:[8,6,3],A2:[0,0,0],A3:[-7,-10,-13],B1:[11,11,10]};
const imgs=new Map(), tinted=new Map();
const modelKey=(type,angle,outside,arch,anatomy)=>`${type==='implant'||type==='crown'?(anatomy==='anterior'?'crown-anterior':arch==='upper'?'crown-upper':'crown'):(type==='partial'||type==='flexible')&&!outside?type+'-mount':type}-${angle}`;
export function meshProjection(meta,type,angle,anchor='gum'){
 const [l,r]=[...meta.marks].sort((a,b)=>a.center[0]-b.center[0]).filter((_,i,a)=>i===0||i===a.length-1);
 if(type==='bridge'){
  const key=anchor==='gum'&&angle==='front'?'neck':'center',a=l[key],b=r[key];
  return {x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,span:Math.hypot(b[0]-a[0],b[1]-a[1]),angle:Math.atan2(b[1]-a[1],b[0]-a[0])};
 }
 const key=anchor==='gum'&&angle==='front'?'neck':'center',pts=meta.marks.map(p=>p[key]);
 return {x:pts.reduce((sum,p)=>sum+p[0],0)/pts.length,y:pts.reduce((sum,p)=>sum+p[1],0)/pts.length,span:meta.w*.97,angle:0};
}
export function bridgeGuidePositions(model,pose){
 const meta=PHOTO_MESH_META[modelKey('bridge',model.angle,false,model.arch)],at=meshProjection(meta,'bridge',model.angle,model.anchor),s=pose.width/at.span,flip=model.arch==='upper'&&model.angle==='front'?-1:1;
 const c=Math.cos(pose.angle),d=Math.sin(pose.angle),u=Math.cos(at.angle),v=Math.sin(at.angle);
 return [...meta.marks].sort((a,b)=>a.center[0]-b.center[0]).map((mark,i)=>{
  const [x,y]=(i!==1&&model.angle==='front'?mark.neck:mark.center),a=x-at.x,b=y-at.y;
  const dx=s*(a*u+b*v),dy=s*flip*model.height*(b*u-a*v)+pose.width*(model.offset??0)/100;
  return [pose.x+c*dx-d*dy,pose.y+d*dx+c*dy];
 });
}
export function createPhotoMeshRenderer({resolve,onReady=()=>{}}){
 function preload(key){
  if(!Object.hasOwn(PHOTO_MESH_META,key))return null;
  if(imgs.has(key))return imgs.get(key);
  const record={image:new Image(),state:'loading'};imgs.set(key,record);
  record.image.onload=()=>{record.state='ready';onReady();};record.image.onerror=()=>{record.state='failed';onReady();};
  record.image.src=resolve(key);return record;
 }
 function imageFor(key,shade,record,reference,mounted=false){
  // a front crown or veneer drawn on a photograph always gets its edges shaped, even when no neighbouring enamel could be read
  const shaped=mounted&&/^(crown|veneer).*front$/.test(key);
  if(!reference&&!shaped&&(shade==='natural'||shade==='A2'||!shadeAdjust[shade]))return record.image;
  const id=key+'/'+shade+(reference?'/'+[reference.y,reference.rg,reference.gb,reference.contrast,reference.detail?.key??0,reference.profile?.key??0].map(Math.round):shaped?'/mounted':'');if(tinted.has(id))return tinted.get(id);
  const canvas=document.createElement('canvas'),meta=PHOTO_MESH_META[key];canvas.width=meta.w;canvas.height=meta.h;
  const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(record.image,0,0);const pixels=g.getImageData(0,0,canvas.width,canvas.height);
  adaptEnamelPixels(pixels.data,reference,shadeAdjust[shade]??shadeAdjust.natural,/^(partial|flexible)/.test(key),meta.w,/^(crown|veneer).*front$/.test(key));
  g.putImageData(pixels,0,0);if(tinted.size>=10){const old=tinted.keys().next().value;tinted.delete(old);}tinted.set(id,canvas);return canvas;
 }
 function renderMounted(g,model,pose,reference){
  const key=modelKey(model.type,model.angle,false,model.arch,model.anatomy),rec=preload(key);if(rec?.state!=='ready')return false;
  const meta=PHOTO_MESH_META[key],at=meshProjection(meta,model.type,model.angle,model.anchor),ratio=pose.width/at.span;
  g.save();g.translate(pose.x,pose.y);g.rotate(pose.angle);g.translate(0,pose.width*(model.offset??0)/100);g.scale(ratio,ratio*model.height);
  // Every front sprite is baked with the biting surface toward the top.
  if(model.arch==='upper'&&model.angle==='front')g.scale(1,-1);
  g.rotate(-at.angle);g.globalAlpha=model.opacity;g.imageSmoothingQuality='high';g.shadowColor='rgba(54,26,20,.13)';g.shadowBlur=Math.max(.7,pose.width*.010);
  g.drawImage(imageFor(key,model.shade,rec,reference,true),-at.x,-at.y);g.restore();return true;
 }
 // How tall the crown is in the photograph, from its gum margin to its biting edge, in pixels.
 function extent(model,pose){
  const meta=PHOTO_MESH_META[modelKey(model.type,model.angle,false,model.arch,model.anatomy)];if(!meta?.marks?.length)return 0;
  return meta.marks[0].neck[1]*pose.width/meshProjection(meta,model.type,model.angle,model.anchor).span*model.height;
 }
 function renderSolo(g,type,shade,angle,w,h,arch,anatomy){
  if(type==='implant'||(angle==='top'&&['bridge','crown','veneer'].includes(type)))return false;
  const key=modelKey(type,angle,true,arch,anatomy),rec=preload(key);if(rec?.state!=='ready')return false;
  const m=PHOTO_MESH_META[key],s=Math.min(w*(m.marks.length>1?.83:.59)/m.w,h*.82/m.h),rw=m.w*s,rh=m.h*s;
  g.save();g.imageSmoothingQuality='high';g.shadowColor='rgba(26,51,59,.18)';g.shadowBlur=Math.max(5,w*.011);g.shadowOffsetY=Math.max(3,w*.008);g.drawImage(imageFor(key,shade,rec),(w-rw)/2,(h-rh)/2,rw,rh);g.restore();return true;
 }
 return {renderMounted,renderSolo,extent,prime(type,angle,arch,anatomy){preload(modelKey(type,angle,false,arch,anatomy));preload(modelKey(type,'front',true,arch,anatomy));}};
}
