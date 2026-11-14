import {VIEWS,SHADES,MAX_EDGE,MAX_IMAGE_BYTES,MAX_CASE_BYTES,clamp,fitPhoto,imagePoint,validPoint,validMask,validateCase,validateEdit,tintPixels,SCAN_LIBRARY} from './photo-core.mjs?v=0.10';
import {emptyPhotos} from './capture-core.mjs';
import {mountGuidedCamera} from './guided-camera.mjs?v=0.11';

const $=id=>document.getElementById(id),canvas=$('photoCanvas'),viewport=$('photoViewport');
const S={photos:emptyPhotos(),view:'face',compare:'before',split:.5,zoom:1,pan:[0,0],tool:'idle',draft:[],selected:null,expanded:false,busy:false,demo:false,gallery:false};
let lang='fr',renderFrame=0,rect=null,drag=null,toastTimer;
try{lang=localStorage.getItem('prosthosmile-language')==='en'?'en':'fr';}catch{}
const tr=(fr,en)=>lang==='fr'?fr:en;
const words=[...document.querySelectorAll('[data-en]')].map(el=>[el,el.textContent,el.dataset.en]);
const current=()=>S.photos[S.view];
const activeEdit=()=>S.selected===null?null:current()?.edits[S.selected];
const viewName=key=>key==='face'?tr('Sourire de face','Front smile'):key==='upper'?tr('Arcade supérieure · miroir','Upper arch · mirror'):tr('Vue en bouche','Inside the mouth');
const el=(tag,value,cls)=>{const node=document.createElement(tag);if(value!==undefined)node.textContent=value;if(cls)node.className=cls;return node;};
function toast(fr,en){const box=$('photoToast');box.textContent=tr(fr,en);box.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.hidden=true,4800);}
function textLanguage(){document.documentElement.lang=lang;document.title=tr('SERP-ZING · Consultation photo','SERP-ZING · Photo consultation');for(const [node,fr,en]of words)node.textContent=tr(fr,en);$('photoLang').textContent=tr('EN','FR');$('photoLang').setAttribute('aria-label',tr('Switch to English','Passer en français'));renderGallery();guidedCamera.update();refresh();}
function photoCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
async function decodeImage(blob){
 if(!blob?.size||blob.size>MAX_IMAGE_BYTES||blob.type&&!/^image\/(jpeg|png|webp|avif|heic|heif)$/.test(blob.type))throw new Error('photo-format');
 if(globalThis.createImageBitmap)try{return await createImageBitmap(blob,{imageOrientation:'from-image'});}catch{}
 const url=URL.createObjectURL(blob),img=new Image();try{img.src=url;await img.decode();return img;}finally{URL.revokeObjectURL(url);}
}
function normalizeImage(image,crop){
 const w=image.naturalWidth??image.width,h=image.naturalHeight??image.height,[x,y,cw,ch]=crop??[0,0,w,h];
 if(!Number.isFinite(cw)||!Number.isFinite(ch)||cw<160||ch<160||w*h>80000000)throw new Error('photo-size');
 const scale=Math.min(1,MAX_EDGE/Math.max(cw,ch)),base=photoCanvas(Math.round(cw*scale),Math.round(ch*scale)),g=base.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,base.width,base.height);g.drawImage(image,x,y,cw,ch,0,0,base.width,base.height);
 const thumb=photoCanvas(180,Math.round(180*base.height/base.width));thumb.getContext('2d').drawImage(base,0,0,thumb.width,thumb.height);
 return {base,thumb:thumb.toDataURL('image/jpeg',.75),edits:[],edited:null};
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
function compose(p){
 if(!p.edits.length)return p.base;if(p.edited)return p.edited;
 const {base}=p,c=photoCanvas(base.width,base.height),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(base,0,0);
 for(const e of p.edits){
  if(!e.amount)continue;
  const xs=e.points.map(v=>v[0]*c.width),ys=e.points.map(v=>v[1]*c.height),x=Math.floor(Math.min(...xs)),y=Math.floor(Math.min(...ys)),w=Math.min(c.width-x,Math.max(1,Math.ceil(Math.max(...xs))-x)),h=Math.min(c.height-y,Math.max(1,Math.ceil(Math.max(...ys))-y));if(w<1||h<1)continue;
  g.save();pointsPath(g,e.points,c.width,c.height);g.clip();
  if(e.mode==='shape')shapePatch(g,base,e,[x,y,w,h]);
  else{const patch=photoCanvas(w,h),ctx=patch.getContext('2d'),pixels=g.getImageData(x,y,w,h);tintPixels(pixels.data,e.shade,e.amount);ctx.putImageData(pixels,0,0);g.drawImage(patch,x,y);}
  g.restore();
 }
 return p.edited=c;
}
function draw(){
 renderFrame=0;const p=current();if(!p||S.gallery)return;
 const bounds=viewport.getBoundingClientRect(),W=Math.round(bounds.width),H=Math.round(bounds.height);if(W<2||H<2)return;
 const dpr=Math.min(2,devicePixelRatio||1);if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);}
 const g=canvas.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H);rect=fitPhoto(p.base.width,p.base.height,W,H,S.zoom,S.pan);const {x,y,width,height}=rect;
 g.drawImage(S.compare==='after'?compose(p):p.base,x,y,width,height);
 if(S.compare==='split'){g.save();g.beginPath();g.rect(W*S.split,0,W*(1-S.split),H);g.clip();g.drawImage(compose(p),x,y,width,height);g.restore();}
 if(S.tool==='trace'&&S.draft.length){g.save();pointsPath(g,S.draft,width,height,x,y,false);g.strokeStyle='#a1fff1';g.lineWidth=2.4;g.stroke();for(const [i,[u,v]]of S.draft.entries()){g.beginPath();g.arc(x+u*width,y+v*height,i===0?5:3,0,Math.PI*2);g.fillStyle='#e0fff9';g.fill();}g.restore();}
}
function queueDraw(){if(!renderFrame)renderFrame=requestAnimationFrame(draw);}
function onScreen(name,pressed){$(name).setAttribute('aria-pressed',String(pressed));}
function formEdit(){return {mode:$('photoMode').value,shade:$('photoShade').value,amount:Number($('photoAmount').value)/100};}
function updateEdit(){const p=current(),e=activeEdit();if(e){Object.assign(e,formEdit());p.edited=null;S.compare='after';}refresh();}
function syncFields(e){$('photoMode').value=e.mode;$('photoShade').value=e.shade;$('photoAmount').value=Math.round(e.amount*100);}
function refresh(){
 const p=current(),has=!!p,count=VIEWS.filter(key=>S.photos[key]).length,any=count>0,e=activeEdit();
 const edited=VIEWS.some(key=>S.photos[key]?.edits.length);
 $('captureProgress').textContent=tr(count+' photo(s) · arcade facultative',count+' photo(s) · arch optional');
 $('compareProgress').textContent=edited?tr('Aperçu disponible','Preview available'):tr('Tracez une zone pour simuler','Trace an area to simulate');
 $('reportProgress').textContent=S.demo?tr('Exemple fictif en FCFA','Fictional example in FCFA'):tr('Option et estimation en FCFA','Option and FCFA estimate');
 $('captureStep').disabled=S.busy;
 $('compareStep').disabled=!any||S.busy;
 $('reportStep').disabled=!any||S.busy;
 for(const key of VIEWS){const photo=S.photos[key],img=$(key+'Thumb');img.hidden=!photo;if(photo&&img.getAttribute('src')!==photo.thumb)img.src=photo.thumb;if(!photo)img.removeAttribute('src');$(key+'Status').textContent=photo?tr('Photo prête','Photo ready'):tr('À ajouter','Add a photo');}
 canvas.hidden=!has;canvas.dataset.tool=S.tool;$('photoEmpty').hidden=has;$('photoViewTitle').textContent=viewName(S.view);$('demoFlag').hidden=!has||!S.demo;
 onScreen('viewFace',S.view==='face');onScreen('viewMouth',S.view==='mouth');onScreen('viewUpper',S.view==='upper');onScreen('photoBefore',S.compare==='before');onScreen('photoAfter',S.compare==='after');onScreen('photoCompare',S.compare==='split');onScreen('panPhoto',S.tool==='pan');
 $('zoomValue').textContent=String(Number(S.zoom.toFixed(1)))+'×';$('photoZoom').value=S.zoom;$('amountValue').textContent=$('photoAmount').value+'%';$('photoDivider').style.left=S.split*100+'%';$('photoSplit').value=S.split*100;
 $('compareControl').hidden=$('photoDivider').hidden=!has||S.compare!=='split';
 $('expandPhoto').textContent=S.expanded?tr('Réduire','Exit expanded view'):tr('⛶ Agrandir','⛶ Expand');onScreen('expandPhoto',S.expanded);
 for(const id of ['photoZoom','panPhoto','photoBefore','photoAfter','photoCompare','photoMode','photoShade','photoAmount','tracePhoto'])$(id).disabled=!has||S.busy;
 $('finishTrace').disabled=S.busy||S.tool!=='trace'||S.draft.length<3;$('cancelTrace').disabled=S.busy||!S.draft.length;$('samplePhoto').disabled=S.busy||e?.mode!=='shape';$('undoEdit').disabled=S.busy||!e;
 for(const id of ['makePhotoReport','savePhotoCase','clearPhotoCase'])$(id).disabled=!any||S.busy;
 for(const id of ['demoPhoto','emptyDemo','openPhotoCase','faceCameraButton','faceFileButton','mouthCameraButton','mouthFileButton','upperCameraButton','upperFileButton'])$(id).disabled=S.busy;
 $('photoStatus').textContent=S.busy?tr('Chargement…','Loading…'):!has?tr('Ajoutez une photo pour commencer.','Add a photo to begin.'):S.tool==='trace'?tr('Placez au moins 3 points autour de la zone, puis appliquez.','Place at least 3 points around the area, then apply.'):S.tool==='sample'?tr('Touchez une zone d’émail intact pour en reprendre la texture.','Tap intact enamel to use its texture.'):S.tool==='pan'?tr('Zoomez puis faites glisser la photo.','Zoom in, then drag the photo.'):tr('Tracez une zone sur la photo ou sélectionnez une modification existante.','Trace an area on the photo or select an existing edit.');
 const edits=$('photoEdits');edits.replaceChildren();for(const [i,edit]of (p?.edits??[]).entries()){const b=el('button',(edit.mode==='shape'?tr('Contour','Contour'):tr('Teinte','Shade'))+' '+(i+1),'button');b.setAttribute('aria-pressed',String(i===S.selected));b.disabled=S.busy;b.onclick=()=>{S.selected=i;S.draft=[];S.tool='idle';S.compare='after';syncFields(edit);refresh();};edits.append(b);}
 queueDraw();
}
function chooseView(key){S.view=key;S.zoom=1;S.pan=[0,0];S.draft=[];S.tool=S.expanded?'pan':'idle';S.selected=null;S.compare=current()?.edits.length?'split':'before';if(current()?.edits.length){S.selected=0;syncFields(current().edits[0]);}refresh();}
function showGallery(on){S.gallery=on;$('photoHome').hidden=on;$('photoGallery').hidden=!on;for(const [id,active]of [['navPhoto',!on],['navGallery',on]])if(active)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current');window.scrollTo(0,0);refresh();}
function renderGallery(){const root=$('scanCards');root.replaceChildren();for(const m of SCAN_LIBRARY){const card=el('article',undefined,'card gallery-card'),img=el('img');img.src='./assets/model-'+m.id+'.webp';img.alt=tr(m.fr,m.en);img.loading='lazy';const body=el('div',undefined,'gallery-info'),name=el('h2',tr(m.fr,m.en)),meta=el('p',tr(...m.kind)+' · CC BY 4.0','kicker'),detail=el('p',tr(...m.detail),'subtle'),source=el('p',m.author+' · '+new Intl.NumberFormat(lang==='fr'?'fr-FR':'en-GB').format(m.triangles)+' triangles','gallery-meta'),links=el('div',undefined,'gallery-links'),open=el('a',tr('Ouvrir en 3D','Open in 3D'),'button primary'),ref=el('a',tr('Source','Source'),'text-link');open.href='./studio.html?model='+m.id;open.target='_blank';open.rel='noopener';ref.href=m.source;ref.target='_blank';ref.rel='noopener noreferrer';links.append(open,ref);body.append(meta,name,detail,source,links);card.append(img,body);root.append(card);}}
function setExpanded(value){
 S.expanded=value;$('photoWork').classList.toggle('is-expanded',value);document.documentElement.classList.toggle('zoomed',value);for(const node of document.querySelectorAll('.masthead,#photoHome>.intro,.case-progress,.intake,.review,#photoHome>.footer-note'))node.inert=value;
 S.tool=value?'pan':'idle';S.draft=[];refresh();$('expandPhoto').focus({preventScroll:true});
}
function applyTrace(){const p=current();if(!p||S.tool!=='trace'||S.busy)return;
 if(!validMask(S.draft)){toast('Tracez une zone fermée, assez large et sans croiser les bords.','Trace an area large enough, without crossing its edges.');return;}
 if(p.edits.length>=24){toast('Supprimez une zone avant d’en ajouter une autre.','Remove an area before adding another.');return;}
 p.edits.push(validateEdit({points:S.draft,...formEdit(),source:null}));p.edited=null;S.selected=p.edits.length-1;S.draft=[];S.tool='idle';S.compare='after';refresh();
}
function pointerPoint(event){const b=viewport.getBoundingClientRect();return imagePoint(event.clientX-b.left,event.clientY-b.top,rect);}
canvas.addEventListener('pointerdown',event=>{if(S.busy||!rect||event.button!==0)return;drag={id:event.pointerId,x:event.clientX,y:event.clientY,pan:S.pan.slice(),move:false};canvas.setPointerCapture(event.pointerId);});
canvas.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.id)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.move=true;if(S.tool==='pan'&&rect){const x=Math.max(1,(rect.width-viewport.clientWidth)/2),y=Math.max(1,(rect.height-viewport.clientHeight)/2);S.pan=[clamp(drag.pan[0]+dx/x,-1,1),clamp(drag.pan[1]+dy/y,-1,1)];queueDraw();}});
canvas.addEventListener('pointercancel',()=>drag=null);
canvas.addEventListener('pointerup',event=>{
 if(!drag||event.pointerId!==drag.id)return;const moved=drag.move;drag=null;if(moved||S.busy||!rect)return;const point=pointerPoint(event);if(!validPoint(point))return;
 if(S.tool==='sample'&&activeEdit()){activeEdit().source=point;current().edited=null;S.compare='after';S.tool='idle';refresh();return;}
 if(S.tool==='trace'){if(S.draft.length>=3&&Math.hypot((point[0]-S.draft[0][0])*rect.width,(point[1]-S.draft[0][1])*rect.height)<9){applyTrace();return;}if(S.draft.length<40){S.draft.push(point);refresh();}}
});
function confirmReplace(){return !VIEWS.some(k=>S.photos[k])||S.demo||window.confirm(tr('Remplacer les photos et les modifications de ce dossier ?','Replace the photos and edits in this case?'));}
function resetFields(){for(const id of ['photoAlias','photoFee','photoNotes'])$(id).value='';$('photoTreatment').value='discussion';}
function storePhoto(key,photo){
 if(S.busy)return false;
 if(S.photos[key]&&!S.demo&&S.photos[key].edits.length&&!window.confirm(tr('Remplacer cette photo et ses modifications ?','Replace this photo and its edits?')))return false;
 if(S.demo){S.photos=emptyPhotos();resetFields();}
 S.demo=false;S.photos[key]=photo;chooseView(key);toast('Photo enregistrée dans le dossier sur cet appareil.','Photo saved to this case on this device.');return true;
}
const guidedCamera=mountGuidedCamera({get:$,tr,normalizeImage,decodeImage:file=>withImage(file,normalizeImage),save:storePhoto,viewName});
const demoMask=(pixels,w,h)=>pixels.map(([x,y])=>[x/w,y/h]);
async function demo(){
 if(S.busy||!confirmReplace())return;S.busy=true;refresh();
 try{const response=await fetch('./assets/demo-phone.webp');if(!response.ok)throw new Error();const result=await withImage(await response.blob(),image=>{const width=image.width/2,h=image.height;return {face:normalizeImage(image,[0,0,width,h]),mouth:normalizeImage(image,[width,0,width,h])};});
  const face=demoMask([[363,670],[371,661],[386,662],[397,674],[403,691],[399,704],[388,707],[367,704],[360,699],[360,683]],768,1024);
  const mouth=demoMask([[403,520],[418,520],[431,524],[444,531],[454,541],[456,550],[435,551],[420,550],[408,546],[404,537]],768,1024);
  result.face.edits=[validateEdit({points:face,mode:'shade',shade:'B1',amount:.7,source:null})];result.mouth.edits=[validateEdit({points:mouth,mode:'shape',shade:'A2',amount:.94,source:[.599,.502]})];
  S.photos={...emptyPhotos(),...result};S.demo=true;resetFields();$('photoAlias').value='DÉMO 01';$('photoTreatment').value='composite';$('photoFee').value='35000';$('photoNotes').value=tr('Exemple fictif : discuter de la forme d’un bord incisif et de la teinte sur deux photos. Examen clinique nécessaire avant toute décision.','Fictional example: discuss an incisal edge and shade using two photos. A clinical examination is needed before any decision.');chooseView('mouth');toast('Cas fictif chargé. Comparez ou ouvrez la vue du visage.','Fictional case loaded. Compare or open the face view.');
 }catch{toast('Le cas de démonstration n’a pas pu être chargé.','The demo case could not load.');}finally{S.busy=false;refresh();}
}
function metadata(){const raw=$('photoFee').value,fee=raw===''?null:Number(raw);if(fee!==null&&(!Number.isInteger(fee)||fee<0||fee>100000000))throw new Error('fee');return {alias:$('photoAlias').value.trim(),notes:$('photoNotes').value.trim(),treatment:$('photoTreatment').value,fee,demo:S.demo};}
function saveCase(){
 try{const data=validateCase({format:'serp-zing-photo-case',version:2,...metadata(),photos:Object.fromEntries(VIEWS.map(k=>[k,S.photos[k]?{image:S.photos[k].base.toDataURL('image/jpeg',.91),edits:S.photos[k].edits}:null]))});const blob=new Blob([JSON.stringify(data)],{type:'application/json'});if(blob.size>MAX_CASE_BYTES)throw new Error('size');const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='serp-zing-dossier-photo.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Dossier exporté avec les photos. Gardez ce fichier en lieu sûr.','Case exported with its photos. Store the file securely.');}
 catch{toast('Vérifiez le montant ou la taille du dossier avant l’export.','Check the estimate or case size before exporting.');}
}
async function openCase(file){
 if(!file||S.busy||!confirmReplace())return;S.busy=true;refresh();
 try{if(file.size>MAX_CASE_BYTES)throw new Error();const data=validateCase(JSON.parse(await file.text())),result=emptyPhotos();
  for(const key of VIEWS){const photo=data.photos[key];if(!photo)continue;const [header,body]=photo.image.split(','),bytes=Uint8Array.from(atob(body),c=>c.charCodeAt(0));const p=await withImage(new Blob([bytes],{type:header.slice(5,-7)}),image=>normalizeImage(image));p.edits=photo.edits;result[key]=p;}
  S.photos=result;S.demo=data.demo;$('photoAlias').value=data.alias;$('photoFee').value=data.fee??'';$('photoNotes').value=data.notes;$('photoTreatment').value=data.treatment;chooseView(VIEWS.find(key=>result[key]));toast('Dossier ouvert.','Case opened.');
 }catch{toast('Ce dossier photo est illisible ou incompatible.','This photo case is unreadable or unsupported.');}finally{S.busy=false;refresh();}
}
function report(){
 let info;try{info=metadata();}catch{toast('Saisissez une estimation entière et positive en FCFA.','Enter a nonnegative whole estimate in FCFA.');return;}
 const root=$('phoneReportBody'),head=el('header',undefined,'report-head'),title=el('h1',tr('Compte rendu de consultation','Consultation summary'));title.id='phoneReportTitle';head.append(el('small','SERP-ZING / '+(S.demo?tr('CAS FICTIF','FICTIONAL CASE'):tr('STUDIO PHOTO','PHOTO STUDIO'))),title);
 const content=el('div',undefined,'report-content'),meta=el('div',undefined,'report-meta'),option=$('photoTreatment').selectedOptions[0].textContent;
 for(const [label,value]of [[tr('Référence','Reference'),info.alias||'—'],[tr('Option discutée','Option discussed'),option],[S.demo?tr('Montant fictif','Fictional amount'):tr('Estimation indicative','Indicative estimate'),info.fee===null?'—':new Intl.NumberFormat(lang==='fr'?'fr-CM':'en-CM').format(info.fee)+' FCFA']]){const item=el('div');item.append(el('small',label),el('strong',value));meta.append(item);}content.append(meta);
 for(const key of VIEWS){const p=S.photos[key];if(!p)continue;const section=el('section',undefined,'report-view'),pair=el('div',undefined,'report-pair');section.append(el('h2',viewName(key)));for(const [label,c]of [[tr('Photo originale','Original photo'),p.base],...(p.edits.length?[[tr('Aperçu simulé','Simulated preview'),compose(p)]]:[])]){const figure=el('figure'),img=el('img');img.src=c.toDataURL('image/jpeg',.89);img.alt=label;figure.append(img,el('figcaption',label));pair.append(figure);}section.append(pair);content.append(section);}
 if(info.notes)content.append(el('h2',tr('Motif du choix et points à vérifier','Rationale and points to verify')),el('p',info.notes,'report-notes'));
 content.append(el('p',tr('Aperçu esthétique 2D. Cette simulation ne constitue ni un diagnostic, ni une mesure, ni une validation du traitement ou de l’adaptation prothétique.','2D appearance preview. This simulation is not a diagnosis, measurement, or validation of a treatment or prosthesis fit.'),'report-disclaimer'));
 root.replaceChildren(head,content);$('phoneReport').showModal();
}
for(const key of VIEWS){
 $(key+'CameraButton').onclick=()=>guidedCamera.open(key);
 $(key+'FileButton').onclick=()=>$(key+'File').click();
 for(const kind of ['Camera','File']){const input=$(key+kind);input.onchange=()=>{const file=input.files[0];input.value='';void guidedCamera.openFile(key,file);};}
}
$('demoPhoto').onclick=$('emptyDemo').onclick=demo;$('navPhoto').onclick=()=>showGallery(false);$('navGallery').onclick=()=>showGallery(true);
$('photoLang').onclick=()=>{lang=lang==='fr'?'en':'fr';try{localStorage.setItem('prosthosmile-language',lang);}catch{}textLanguage();};
$('viewFace').onclick=()=>chooseView('face');$('viewMouth').onclick=()=>chooseView('mouth');$('viewUpper').onclick=()=>chooseView('upper');
for(const [id,mode]of [['photoBefore','before'],['photoAfter','after'],['photoCompare','split']])$(id).onclick=()=>{S.compare=mode;refresh();};
$('photoSplit').oninput=()=>{S.split=Number($('photoSplit').value)/100;$('photoDivider').style.left=S.split*100+'%';queueDraw();};
$('photoZoom').oninput=()=>{S.zoom=Number($('photoZoom').value);if(S.zoom===1)S.pan=[0,0];$('zoomValue').textContent=String(Number(S.zoom.toFixed(1)))+'×';queueDraw();};
$('expandPhoto').onclick=()=>setExpanded(!S.expanded);$('panPhoto').onclick=()=>{S.tool=S.tool==='pan'?'idle':'pan';S.draft=[];refresh();};
$('tracePhoto').onclick=()=>{S.draft=[];S.selected=null;S.tool='trace';S.compare='before';refresh();};$('cancelTrace').onclick=()=>{S.draft.pop();refresh();};$('finishTrace').onclick=applyTrace;
$('samplePhoto').onclick=()=>{S.tool=S.tool==='sample'?'idle':'sample';S.compare='before';refresh();};$('undoEdit').onclick=()=>{const p=current();if(!p||S.selected===null)return;p.edits.splice(S.selected,1);p.edited=null;S.selected=null;S.tool='idle';S.compare=p.edits.length?'after':'before';refresh();};
$('photoMode').onchange=$('photoShade').onchange=$('photoAmount').oninput=updateEdit;
$('openPhotoCase').onclick=()=>$('caseFile').click();$('caseFile').onchange=()=>{const file=$('caseFile').files[0];$('caseFile').value='';void openCase(file);};$('savePhotoCase').onclick=saveCase;
$('clearPhotoCase').onclick=()=>{if(!confirmReplace())return;S.photos=emptyPhotos();S.demo=false;resetFields();chooseView('face');};
$('captureStep').onclick=()=>$(VIEWS.find(key=>!S.photos[key])?.concat('CameraButton')??(S.view+'CameraButton')).click();
$('compareStep').onclick=()=>{
 const key=[S.view,'mouth','face','upper'].find(k=>S.photos[k]?.edits.length)??[S.view,'mouth','face','upper'].find(k=>S.photos[k]);
 if(!key)return;
 chooseView(key);const title=$('photoViewTitle');title.scrollIntoView({block:'center'});title.focus({preventScroll:true});
};
$('reportStep').onclick=$('makePhotoReport').onclick=report;$('closePhotoReport').onclick=()=>$('phoneReport').close();$('printPhotoReport').onclick=()=>window.print();
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('phoneReport').open&&!$('captureDialog').open){if(S.expanded)setExpanded(false);else if(S.tool!=='idle'){S.tool='idle';S.draft=[];refresh();}}});
if(globalThis.ResizeObserver)new ResizeObserver(queueDraw).observe(viewport);else window.addEventListener('resize',queueDraw);
textLanguage();
