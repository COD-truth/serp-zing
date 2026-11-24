const $=id=>document.getElementById(id),state={lang:'fr',phase:'after',mode:'seated',view:'hero',split:50,live:false,expanded:false};
let viewer=null,loading3D=false,viewData=null;
const t=(fr,en)=>state.lang==='fr'?fr:en;
const notices={
 unavailable:['La 3D n’est pas disponible sur cet appareil. Les vues calculées ci-dessus utilisent le même modèle.','3D is unavailable on this device. The computed views above use the same model.'],
 lost:['La 3D a été interrompue. Les vues calculées restent disponibles.','3D was interrupted. Computed views remain available.'],
 saved:['Vue enregistrée. Illustration pédagogique uniquement.','View saved. Teaching illustration only.'],
 exportError:['Impossible d’enregistrer cette vue. Réessayez après son chargement.','Could not save this view. Try again once it has loaded.']
};
function showNotice(key=''){state.notice=key;const n=notices[key];$('status').textContent=n?t(...n):'';}
try{state.lang=localStorage.getItem('serp-study-lang')==='en'?'en':'fr';}catch{}
const imagePath=(mode,view)=>'./assets/bridge-study/'+mode+'-'+view+'-A2.webp';
for(const f of [45,46,47]){const pin=document.createElement('span');pin.id='pin'+f;pin.className='pin'+(f===46?' pontic':'');pin.textContent=f;$('pins').append(pin);}
function placePins(points,live=false){
 const box=$('stage').getBoundingClientRect(),w=live?box.width:Math.min(box.width,box.height*4/3),h=live?box.height:w*3/4,ox=(box.width-w)/2,oy=(box.height-h)/2;
 for(const f of [45,46,47]){const p=points?.[f],pin=$('pin'+f);pin.hidden=!p||p[0]<.04||p[0]>.96||p[1]<.05||p[1]>.9;if(p){pin.style.left=(ox+p[0]*w)+'px';pin.style.top=(oy+p[1]*h)+'px';}}
}
function stillPins(){
 if(state.live)return;
 const mode=state.mode==='seated'?(state.phase==='before'?'before':'after'):state.mode;
 placePins(viewData?.views?.[mode+'-'+state.view+'-A2']);
}
fetch('./assets/bridge-study/views.json?v=21').then(r=>r.ok?r.json():null).then(v=>{viewData=v;stillPins();}).catch(()=>{});
new ResizeObserver(stillPins).observe($('stage'));
function caption(){
 if(state.mode==='isolated')return t('BRIDGE SEUL · TROIS ÉLÉMENTS','BRIDGE ALONE · THREE UNITS');
 if(state.mode==='lifted')return t('VUE ÉCLATÉE · PRÉPARATIONS SCHÉMATIQUES','EXPLODED VIEW · SCHEMATIC PREPARATIONS');
 return state.phase==='before'?t('AVANT · 46 ABSENTE','BEFORE · MISSING 46'):state.phase==='compare'?t('AVANT / APRÈS · MÊME MODÈLE','BEFORE / AFTER · SAME MODEL'):t('APRÈS · BRIDGE EN PLACE','AFTER · BRIDGE IN PLACE');
}
function translate(){
 document.documentElement.lang=state.lang;
 for(const e of document.querySelectorAll('[data-en]')){e.dataset.fr??=e.textContent;e.textContent=state.lang==='en'?e.dataset.en:e.dataset.fr;}
 $('language').textContent=state.lang==='fr'?'EN':'FR';$('language').setAttribute('aria-label',state.lang==='fr'?'Switch to English':'Passer en français');
 update();showNotice(state.notice);
}
function update(){
 const seated=state.mode==='seated',compare=seated&&state.phase==='compare';
 $('phaseControls').hidden=!seated;$('comparisonControl').hidden=!compare;$('splitLine').hidden=!compare;
 for(const key of ['phase','mode','view'])for(const button of document.querySelectorAll('[data-'+key+']')){const active=button.dataset[key]===state[key];button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));}
 const mode=state.mode==='seated'?'after':state.mode;
 $('imageAfter').src=imagePath(seated&&state.phase==='before'?'before':mode,state.view);
 $('imageBefore').src=imagePath('before',state.view);$('imageBefore').hidden=!compare;
 $('imageBefore').style.clipPath='inset(0 '+(100-state.split)+'% 0 0)';$('splitLine').style.left=state.split+'%';
 $('imageAfter').alt=caption();$('imageBefore').alt=t('Modèle avant traitement : 46 absente','Model before treatment: missing 46');
 $('still').hidden=state.live;$('canvasHost').hidden=!state.live;$('viewTitle').textContent=caption();
 $('quality').textContent=state.live?t('3D interactive','Interactive 3D'):t('Rendu calculé','Computed view');
 $('activate3D').textContent=state.live?t('Revenir au rendu calculé','Return to computed view'):t('Manipuler en 3D','Manipulate in 3D');
 $('stageHint').textContent=state.live?t('Glissez pour tourner · pincez ou défilez pour zoomer.','Drag to rotate · pinch or scroll to zoom.'):t('Le même modèle est disponible en 3D interactive.','The same model is available in interactive 3D.');
 if(viewer)viewer.render();stillPins();
}
function setView(view){state.view=view;viewer?.setCamera(view);update();}
for(const key of ['phase','mode','view'])for(const button of document.querySelectorAll('[data-'+key+']'))button.onclick=()=>{if(key==='view')setView(button.dataset.view);else{state[key]=button.dataset[key];if(key==='mode')viewer?.setCamera(state.view);update();}};
['input','change'].forEach(event=>$('comparison').addEventListener(event,()=>{state.split=Number($('comparison').value);update();}));
$('language').onclick=()=>{state.lang=state.lang==='fr'?'en':'fr';try{localStorage.setItem('serp-study-lang',state.lang);}catch{}translate();};

function expand(value){
 state.expanded=value;$('stage').classList.toggle('expanded',value);document.body.classList.toggle('stage-expanded',value);$('exitExpanded').hidden=!value;
 viewer?.resize();
}
$('expand').onclick=()=>expand(true);$('exitExpanded').onclick=()=>expand(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')expand(false);});

async function createViewer(){
 const [THREE,{OrbitControls},{geometryFromData},{enamelMaterial,paintEnamel,tissueMaterial,paintTissue},{createStudioEnvironment},response]=await Promise.all([
  import('./three.module.js'),import('./vendor/controls/OrbitControls.js'),import('./geometry.mjs'),import('./appearance.mjs'),import('./studio-environment.mjs'),fetch('./assets/bridge-study/model.json.gz?v=21')
 ]);
 const host=$('canvasHost');if(!response.ok)throw new Error('model');
 const bytes=await response.arrayBuffer();
 // Some hosts decompress .gz responses; accept both byte representations.
 const stream=bytes.byteLength>1&&new Uint8Array(bytes)[0]===31?new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):new Blob([bytes]).stream();
 const model=JSON.parse(await new Response(stream).text());
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.8));renderer.setClearColor(0x182e36);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.91;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 host.replaceChildren(renderer.domElement);renderer.domElement.setAttribute('aria-label',t('Modèle 3D du bridge : glissez pour tourner','3D bridge model: drag to rotate'));renderer.domElement.tabIndex=0;
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-17,17,12.75,-12.75,.1,500),controls=new OrbitControls(camera,renderer.domElement);
 camera.up.set(0,1,0);controls.enableDamping=true;controls.dampingFactor=.1;controls.enablePan=true;controls.minZoom=.65;controls.maxZoom=3;
 const pmrem=new THREE.PMREMGenerator(renderer),room=createStudioEnvironment(),env=pmrem.fromScene(room,.04);scene.environment=env.texture;room.userData.dispose();pmrem.dispose();
 scene.add(new THREE.HemisphereLight(0xe4eef0,0x744c40,.85));
 const target=new THREE.Vector3(...model.camera.target),front=new THREE.Vector3(...model.camera.front).normalize(),up=new THREE.Vector3(0,1,0),right=up.clone().cross(front).normalize();
 const addLight=(color,intensity,position)=>{const l=new THREE.DirectionalLight(color,intensity);l.position.copy(position);scene.add(l);l.target.position.copy(target);scene.add(l.target);return l;};
 const key=addLight(0xffefde,2.6,target.clone().addScaledVector(front,40).addScaledVector(up,35).addScaledVector(right,-25));key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-30,right:30,top:25,bottom:-25,near:.1,far:140});key.shadow.bias=-.0002;key.shadow.normalBias=.06;
 addLight(0xd7e9ff,.8,target.clone().addScaledVector(front,35).addScaledVector(right,36));addLight(0xfff5e9,1.4,target.clone().addScaledVector(front,-22).addScaledVector(up,30));
 const groups={context:new THREE.Group(),original:new THREE.Group(),bridge:new THREE.Group(),cores:new THREE.Group()};
 Object.values(groups).forEach(g=>scene.add(g));
 const add=(part,parent,restoration=false)=>{
  const g=geometryFromData(part);let mat;
  if(part.role==='tissue'){paintTissue(g);mat=tissueMaterial('#b87978');mat.bumpScale=.018;mat.roughness=.39;mat.transmission=.04;}
  else if(part.role==='dentin'){mat=new THREE.MeshPhysicalMaterial({color:0xc5a56e,roughness:.34,clearcoat:.25});}
  else{const cervix=part.cervix??.125;paintEnamel(g,new THREE.Color(restoration?'#e7d9c0':'#e3d3b6'),cervix,1);mat=enamelMaterial({roughness:restoration?.25:.28,clearcoat:.53,clearcoatRoughness:.14,transmission:.07,bumpScale:.006});}
  const mesh=new THREE.Mesh(g,mat);mesh.castShadow=part.role!=='tissue';mesh.receiveShadow=true;parent.add(mesh);
 };
 add(model.tissue,groups.context);
 for(const tooth of model.teeth)if(tooth.fdi!==46)add(tooth,tooth.fdi===44?groups.context:groups.original);
 for(const part of [...model.retainers,...model.teeth.filter(t=>t.fdi===46),...model.connectors])add(part,groups.bridge,true);
 model.cores.forEach(p=>add(p,groups.cores));
 let width=34,frame=0;
 const resize=()=>{const box=host.getBoundingClientRect();if(box.width<1||box.height<1)return;camera.left=-width/2;camera.right=width/2;camera.top=width*box.height/box.width/2;camera.bottom=-camera.top;camera.updateProjectionMatrix();renderer.setSize(box.width,box.height,false);};
 function setCamera(view){
  let d=view==='hero'?front.clone().addScaledVector(right,.22).addScaledVector(up,.60):view==='gumline'?front.clone().addScaledVector(up,.16):front.clone().multiplyScalar(.12).add(up);
  d.normalize();const at=target.clone();width=view==='gumline'?30:view==='top'?35:34;
  if(view==='gumline')at.y=1.2;
  if(state.mode==='isolated'){width=view==='top'?35:29;at.y=3;}if(state.mode==='lifted'){width=38;at.y=6.3;}
  camera.position.copy(at).addScaledVector(d,110);controls.target.copy(at);camera.zoom=1;camera.lookAt(at);controls.update();resize();
 }
 function apply(phase){
  groups.context.visible=state.mode!=='isolated';groups.original.visible=state.mode==='seated'&&phase==='before';groups.bridge.visible=state.mode!=='seated'||phase!=='before';groups.cores.visible=state.mode==='lifted'||(state.mode==='seated'&&phase!=='before');groups.bridge.position.y=state.mode==='lifted'?10.5:0;
 }
 function render(){
  if(!state.live)return;const b=host.getBoundingClientRect(),w=b.width,h=b.height;renderer.setScissorTest(false);renderer.setViewport(0,0,w,h);renderer.clear();
  if(state.mode==='seated'&&state.phase==='compare'){
   renderer.autoClear=false;renderer.setScissorTest(true);const split=w*state.split/100;apply('before');renderer.setScissor(0,0,split,h);renderer.render(scene,camera);apply('after');renderer.setScissor(split,0,w-split,h);renderer.render(scene,camera);renderer.setScissorTest(false);renderer.autoClear=true;
  }else{apply(state.phase);renderer.render(scene,camera);}
  const pins={};for(const f of [45,46,47]){const p=new THREE.Vector3(...model.landmarks[f]);if(state.mode==='lifted')p.y+=10.5;else if(state.mode==='seated'&&state.phase==='before'&&f===46)p.y=2.8;p.project(camera);pins[f]=[(p.x+1)/2,(1-p.y)/2];}placePins(pins,true);
 }
 controls.addEventListener('change',render);renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();state.live=false;update();showNotice('lost');});
 const observer=new ResizeObserver(()=>{resize();render();});observer.observe(host);
 const animate=()=>{frame=requestAnimationFrame(animate);if(state.live)controls.update();};animate();
 setCamera(state.view);return {render,resize:()=>{resize();render();},setCamera,canvas:renderer.domElement};
}
$('activate3D').onclick=async()=>{
 if(loading3D)return;if(state.live){state.live=false;update();return;}
 if(!viewer){
  loading3D=true;$('loading').hidden=false;$('loading').textContent=t('Préparation du modèle 3D…','Preparing the 3D model…');$('activate3D').disabled=true;
  try{viewer=await createViewer();}catch{state.live=false;update();showNotice('unavailable');return;}finally{loading3D=false;$('loading').hidden=true;$('activate3D').disabled=false;}
 }
 state.live=true;update();viewer.resize();viewer.setCamera(state.view);showNotice();
};
$('exportImage').onclick=async()=>{
 try{
  const canvas=document.createElement('canvas');canvas.width=state.live&&viewer?viewer.canvas.width:1280;canvas.height=state.live&&viewer?viewer.canvas.height:960;const g=canvas.getContext('2d');
  if(state.live&&viewer){viewer.render();g.drawImage(viewer.canvas,0,0);}
  else{await $('imageAfter').decode();g.drawImage($('imageAfter'),0,0,1280,960);if(state.mode==='seated'&&state.phase==='compare'){await $('imageBefore').decode();g.save();g.beginPath();g.rect(0,0,1280*state.split/100,960);g.clip();g.drawImage($('imageBefore'),0,0,1280,960);g.restore();}}
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('export');
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='SERP-ZING_Bridge46_Simulation.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  showNotice('saved');
 }catch{showNotice('exportError');}
};
translate();
