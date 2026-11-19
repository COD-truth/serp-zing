import {VIEWS,cameraConstraints,photoWarnings,stopCamera} from './capture-core.mjs?v=0.17';

export function mountGuidedCamera({get:$,tr,normalizeImage,decodeImage,save,onAccepted=()=>{},viewName,allowCamera=true}){
 const dialog=$('captureDialog'),video=$('captureVideo'),still=$('captureStill');
 const practiceToggle=$('practiceToggle');
 let captureSource=null;
 const guide={
  face:['Centrez le visage et gardez le sourire entier dans le cadre.','Center the face and keep the whole smile in frame.'],
  mouth:['Centrez les dents de face et vérifiez que leurs bords sont visibles.','Center the front teeth and check that their edges are visible.'],
  upper:['Cadrez le reflet de l’arcade : incisives et deux côtés si possible.','Frame the reflected arch: incisors and both sides if possible.']
 };
 const messages={
  dark:['Image sombre : ajoutez une lumière diffuse.','Dark image: add diffuse light.'],
  highlights:['Zones très blanches : vérifiez les reflets.','Bright areas: check for glare.'],
  soft:['Netteté faible : stabilisez le téléphone et vérifiez la mise au point.','Low detail: steady the phone and check focus.'],
  unavailable:['Vérifiez la netteté à l’écran.','Check focus on the preview.']
 };
 let frameFallback=false,stream=null,view='face',phase='idle',token=0,image=null,flip=false,turn=0,note=null,torch=false,torchBusy=false,practice=false,dim=false;
 function release(){token++;stopCamera(stream);stream=null;video.srcObject=null;torch=false;torchBusy=false;}
 function update(){
  if(!dialog.open)return;
  $('captureTitle').textContent=viewName(view);$('captureGuide').textContent=tr(...guide[view]);$('mirrorHelp').hidden=view!=='upper';
  $('captureStage').hidden=!['live','taking','review'].includes(phase);
  video.hidden=!['live','taking'].includes(phase);still.hidden=phase!=='review';$('captureOverlay').hidden=!['live','taking'].includes(phase);$('captureOverlay').dataset.view=view;
  $('captureStart').hidden=!allowCamera||!['idle','error'].includes(phase);$('captureFallback').hidden=!['idle','error','review'].includes(phase)||practice;
  $('capturePickLabel').textContent=phase==='review'?tr('Choisir une autre photo','Choose another photo'):tr('Choisir une photo','Choose a photo');
  $('takePhoto').hidden=phase!=='live';$('takePhoto').disabled=video.readyState<2||video.videoWidth<160||video.videoHeight<160;
  for(const id of ['captureFlip','captureRotate','captureRetake','captureUse'])$(id).hidden=phase!=='review';
  $('captureFlip').setAttribute('aria-pressed',String(flip));
  $('captureNext').hidden=phase!=='review'||view==='upper'||practice;
  $('captureUse').hidden=phase!=='review'||practice;
  $('capturePractice').hidden=!['idle','error'].includes(phase);
  const size=$('captureResolution');size.hidden=phase!=='review'||!captureSource;size.textContent=size.hidden?'':`${still.width} × ${still.height} px · ${tr(...captureSource)}`;
  $('practiceMode').hidden=!practice;
  $('practiceToggle').hidden=!practice||phase!=='review';
  $('practiceToggle').textContent=dim?tr('Essayer avec plus de lumière','Try with more light'):tr('Simuler un mauvais éclairage','Simulate poor lighting');
  if(practice||!allowCamera)$('captureRetake').hidden=true;
  $('captureNext').textContent=view==='face'?tr('Utiliser et passer à la bouche','Use and continue to mouth'):tr('Utiliser et passer à l’arcade','Use and continue to upper arch');
  const track=stream?.getVideoTracks()[0];$('captureTorch').hidden=phase!=='live'||!track?.getCapabilities?.()?.torch;
  $('captureTorch').disabled=torchBusy;$('captureTorch').textContent=torch?tr('Éteindre la lampe','Turn light off'):tr('Allumer la lampe','Turn light on');
  $('captureMessage').textContent=note?tr(...note):phase==='taking'?tr('Capture de la photo…','Taking the photo…'):phase==='importing'?tr('Lecture de la photo…','Reading the photo…'):phase==='requesting'?tr('Ouverture en cours…','Opening…'):phase==='live'?tr('Placez la caméra à une distance où les détails sont nets. Sans zoom numérique.','Hold the camera where details look sharp. Avoid digital zoom.'):allowCamera?tr('Ouvrez la caméra ou choisissez une photo.','Start the camera or choose a photo.'):tr('Choisissez une photo sur votre appareil.','Choose a photo from your device.');
 }
 function open(key){
  if(!VIEWS.includes(key))return;
  release();view=key;phase='idle';note=null;image=null;captureSource=null;frameFallback=false;practice=false;dim=false;still.width=still.height=1;flip=false;turn=0;if(!dialog.open)dialog.showModal();update();
 }
 async function start(){
  if(!allowCamera)return;
  release();const id=token;image=null;note=null;phase='requesting';update();let opened;
  try{
   opened=await navigator.mediaDevices.getUserMedia(cameraConstraints(view));
   if(id!==token||!dialog.open){stopCamera(opened);return;}
   stream=opened;video.srcObject=opened;await video.play();
   if(id!==token||!dialog.open)return;
   const track=opened.getVideoTracks()[0];
   if(track?.getCapabilities?.()?.focusMode?.includes('continuous'))void track.applyConstraints?.({advanced:[{focusMode:'continuous'}]})?.catch(()=>{});
   phase='live';update();
  }catch{
   if(id!==token||!dialog.open)return;
   release();phase='error';note=['Caméra inaccessible ici. Essayez le sélecteur du téléphone.','Live camera unavailable here. Try the phone’s photo picker.'];update();
  }
 }
 function paint(){
  if(!image)return;
  const {width:w,height:h}=image;still.width=turn%2?h:w;still.height=turn%2?w:h;
  const g=still.getContext('2d');g.translate(still.width/2,still.height/2);g.scale(flip?-1:1,1);g.rotate(turn*Math.PI/2);g.drawImage(image,-w/2,-h/2);
  if(practice&&dim){g.setTransform(1,0,0,1,0,0);g.fillStyle='rgba(0,0,0,.85)';g.fillRect(0,0,still.width,still.height);}
  const probe=document.createElement('canvas');probe.width=240;probe.height=160;
  const ctx=probe.getContext('2d',{willReadFrequently:true});ctx.drawImage(still,still.width*.13,still.height*.19,still.width*.74,still.height*.62,0,0,240,160);
  const flags=photoWarnings(ctx.getImageData(0,0,240,160)),isSoft=flags.includes('soft');
  note=flags.length?[0,1].map(i=>flags.map(f=>messages[f][i]).join(' ')):['Pas d’alerte automatique. Vérifiez le cadrage et la netteté.','No automatic alert. Check framing and focus yourself.'];
  if(!practice&&(frameFallback||isSoft||Math.max(still.width,still.height)<1000)){
   note=[note[0]+' Pour une image plus nette, utilisez l’appareil photo arrière du téléphone puis importez l’original.',note[1]+' For a sharper image, take it with the phone’s rear camera and import the original.'];
  }
  update();
 }
 function review(base,source=null){release();frameFallback=source?.[1]==='Video frame';image=base;captureSource=source;flip=false;turn=0;phase='review';paint();}
 async function openFile(key,file){
  if(!file||!VIEWS.includes(key))return;
  open(key);phase='importing';update();const id=token;
  try{const photo=await decodeImage(file);if(dialog.open&&id===token)review(photo.base,['Photo importée','Imported photo']);}
  catch(error){if(id!==token||!dialog.open)return;phase='error';note=error?.message==='photo-large'?['Photo trop lourde (24 Mo maximum). Choisissez une version plus légère.','Photo exceeds 24 MB. Choose a smaller copy.']:error?.message==='photo-size'?['Dimensions non prises en charge. Essayez une photo de 160 pixels minimum par côté.','Unsupported dimensions. Try a photo at least 160 pixels on each side.']:['Cette photo ne peut pas être lue ici. Essayez une copie JPG, PNG ou WebP.','This browser could not read the photo. Try a JPG, PNG or WebP copy.'];update();}
 }
 function close(){release();image=null;still.width=still.height=1;phase='idle';if(dialog.open)dialog.close();}
 function accept(next){
  if(practice||phase!=='review'||!save(view,normalizeImage(still)))return;
  if(!next){close();onAccepted(view);return;}
  open(view==='face'?'mouth':'upper');
  $(allowCamera?'captureStart':'captureFile').focus();
 }
 $('captureClose').onclick=close;dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 window.addEventListener('pagehide',close);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open&&['live','taking','requesting'].includes(phase)){release();phase='idle';note=null;update();}});
 $('capturePractice').onclick=async()=>{
  open('upper');phase='requesting';practice=true;update();const id=token;
  try{
   const r=await fetch('./assets/model-upper.webp');if(!r.ok)throw new Error('practice-image');
   const photo=await decodeImage(await r.blob());
   if(id!==token||!dialog.open)return;
   dim=true;review(photo.base);
   practiceToggle.focus();
  }catch{
   if(id!==token||!dialog.open)return;
   practice=false;phase='error';note=['Exemple indisponible.','Practice image unavailable.'];update();
  }
 };
 practiceToggle.onclick=()=>{if(practice&&phase==='review'){dim=!dim;paint();}};
 $('captureStart').onclick=$('captureRetake').onclick=()=>{void start();};
 $('captureFile').onchange=()=>{const input=$('captureFile'),file=input.files[0];input.value='';void openFile(view,file);};
 $('captureFlip').onclick=()=>{flip=!flip;paint();};$('captureRotate').onclick=()=>{turn=(turn+1)%4;paint();};
 $('captureUse').onclick=()=>accept(false);$('captureNext').onclick=()=>accept(true);
 video.addEventListener('loadeddata',update);
 $('takePhoto').onclick=async()=>{
  if(phase!=='live'||$('takePhoto').disabled)return;
  const id=token,track=stream?.getVideoTracks()[0];
  if(track&&typeof globalThis.ImageCapture==='function'){
   phase='taking';note=null;update();let timeout;
   try{
    const capture=new globalThis.ImageCapture(track);
    const photo=await Promise.race([capture.takePhoto(),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('still-timeout')),4000);})]);
    if(id!==token||!dialog.open)return;
    const decoded=await decodeImage(photo);
    if(id!==token||!dialog.open)return;
    review(decoded.base,['Photo de la caméra','Camera still']);return;
   }catch{/* Some devices only expose a video frame. */}finally{clearTimeout(timeout);}
  }
  if(id!==token||!dialog.open)return;
  if(video.videoWidth>=160&&video.videoHeight>=160)review(normalizeImage(video,[0,0,video.videoWidth,video.videoHeight]).base,['Image de la vidéo','Video frame']);
  else{release();phase='error';note=['Impossible de prendre cette photo. Essayez « Prendre une photo » depuis le dossier.','Could not capture this photo. Try Take a photo in the case panel.'];update();}
 };
 $('captureTorch').onclick=async()=>{
  const track=stream?.getVideoTracks()[0],id=token;if(!track?.getCapabilities?.()?.torch||torchBusy)return;
  torchBusy=true;update();
  try{await track.applyConstraints({advanced:[{torch:!torch}]});if(id===token){torch=track.getSettings?.().torch??!torch;note=null;}}
  catch{if(id===token)note=['Lampe indisponible. Utilisez une lumière diffuse externe.','Light unavailable. Use diffuse external lighting.'];}
  finally{if(id===token){torchBusy=false;update();}}
 };
 return {open,openFile,update};
}
