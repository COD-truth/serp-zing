import {bindBridgeInspection} from './bridge-inspection.mjs?v=0.20';
import {createOptics} from './optics.mjs?v=0.17';
import {defaultConsultation,validateConsultation} from './consultation.mjs?v=0.9';
import * as THREE from './three.module.js';
import {OrbitControls} from './vendor/controls/OrbitControls.js';
import {createStudioEnvironment} from './studio-environment.mjs';
import {SHADES,MATERIALS,UPPER,LOWER,ALL_TEETH,isUpper,toothKind,defaultTransform,buildPlan,validatePlan,unitFactor} from './model.mjs?v=0.8';
import {geometryFromData,geometryData,splitSample,offsetSurface,veneerFromTooth,veneerAtPoint,centeredGeometry,implantBody} from './geometry.mjs?v=0.8';
import {parseLocalScan,validateFiles,scanKey} from './scan.mjs';
import {defaultCrownDesign,oppositeTooth,fitReferenceCrown,reshapeCrown,damageDemoTooth,crownPlacement} from './crown.mjs';
import {defaultRepairDesign,demoFractureProfile,reconstructEdge,blendRepairMaterial} from './repair.mjs?v=0.8';
import {ENAMEL_FINISH,enamelMaterial as naturalEnamel,tissueMaterial,paintEnamel,paintRepair,surfaceUV,paintTissue,metalMaterial,applianceMaterial,tissueFinish} from './appearance.mjs?v=0.17';
import {isGroup,planSpan,treatmentSites,buildProsthesis,defaultProsthesisOptions} from './prosthesis.mjs?v=0.19';
import {defaultPlanning} from './planning.mjs?v=0.8';
import {mountPlanner} from './planner-ui.mjs?v=0.9';
import {t,translateText} from './i18n.mjs?v=0.20';
import {prepareCaseTemplates,caseDefaults} from './case.mjs?v=0.8';

const $=id=>document.getElementById(id),v=arr=>new THREE.Vector3(...arr);
let planner=null;
const S={consultation:defaultConsultation(),planning:defaultPlanning(),scan:null,arch:'upper',selected:11,type:'repair',shade:'A1',material:'composite',matchShade:true,design:defaultRepairDesign(),conditions:{},targets:[],prosthesis:defaultProsthesisOptions(),restorations:[],active:null,anchor:null,compare:'after',split:.5,gumColor:'#c4847e',gumGloss:.35,busy:false,view:'front',sampleCache:new Map(),selectionMarker:null};
let optics,scene,camera,renderer,controls,modelRoot,scanRoot,treatmentRoot,raycaster,resizeObserver,raf,fitDistance=110,available=true;
const enamelMaterial=()=>naturalEnamel();
const gumMaterial=()=>tissueFinish(tissueMaterial(S.gumColor),S.gumGloss);
function restorationMaterial(r){const settings=MATERIALS[r.material],material=naturalEnamel({...settings,clearcoatRoughness:.12,transmission:r.type==='repair'?.025:settings.transmission,thickness:.7});return r.type==='repair'?blendRepairMaterial(material,ENAMEL_FINISH):material;}
function repairAppearance(g,r){const enamel=new THREE.Color(0xe4d7bd),patch=r.matchShade?enamel:new THREE.Color(SHADES.find(s=>s.id===r.shade).color),reference=geometryFromData(r.referenceGeometry);paintRepair(g,reference,r.fracture,enamel,patch);reference.dispose();return g;}
const treatmentName=type=>({repair:'Edge repair',crown:'Crown',veneer:'Veneer',implant:'Implant',bridge:'Bridge',pap:'PAP',valplast:'Flexible partial'}[type]);
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timeout);toast.timeout=setTimeout(()=>$('toast').hidden=true,5000);}
function status(message){$('stageStatus').textContent=message;}
function busy(value,message='Preparing the dental scan'){S.busy=value;$('patientReport').disabled=value||!S.scan;$('loading').hidden=!value;$('loading').querySelector('strong').textContent=message;for(const control of document.querySelectorAll('.case-panel button,.case-panel input,.case-panel select,.inspector button,.inspector input,.inspector select,#savePlan'))control.disabled=value;if(!value){if(S.scan){$('unitSelect').disabled=false;$('scanTint').disabled=S.scan.kind==='sample'||S.scan.hasColor||S.scan.hasTexture;}refreshSelection();}}
function error(message){toast(message);status(message);}
function disposeObject(root){if(!root)return;const gs=new Set(),ms=new Set(),textures=new Set();root.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){ms.add(m);for(const key of ['map','bumpMap','normalMap','roughnessMap','metalnessMap','emissiveMap','transmissionMap','thicknessMap'])if(m[key]&&!m[key].userData.shared)textures.add(m[key]);}});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}
function initViewer(){
  const host=$('viewport');scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(33,1,.1,4000);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0x101f27,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
  host.insertBefore(renderer.domElement,host.firstChild);renderer.domElement.setAttribute('aria-label','3D dental scan. Drag to orbit, scroll to zoom, click to select a site.');renderer.domElement.tabIndex=0;
  optics=createOptics(scene,renderer);
  const pmrem=new THREE.PMREMGenerator(renderer),room=createStudioEnvironment();const env=pmrem.fromScene(room,.035);scene.environment=env.texture;room.userData.dispose();pmrem.dispose();
  modelRoot=new THREE.Group();scanRoot=new THREE.Group();treatmentRoot=new THREE.Group();modelRoot.add(scanRoot,treatmentRoot);scene.add(modelRoot);
  controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;controls.minDistance=8;controls.maxDistance=1000;controls.enablePan=true;
  raycaster=new THREE.Raycaster();let down=null;
  renderer.domElement.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY,t:performance.now(),button:e.button};});
  renderer.domElement.addEventListener('pointerup',e=>{if(!down||down.button!==0||Math.hypot(e.clientX-down.x,e.clientY-down.y)>5||S.busy||!S.scan)return;selectAt(e);});
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();error('The 3D context was interrupted. Reload the page to continue.');});
  resizeObserver=new ResizeObserver(resize);resizeObserver.observe(host);resize();
  const animate=()=>{raf=requestAnimationFrame(animate);controls.update();render();};animate();
}
function resize(){const rect=$('viewport').getBoundingClientRect();if(!renderer||rect.width<1||rect.height<1)return;camera.aspect=rect.width/rect.height;camera.updateProjectionMatrix();renderer.setSize(rect.width,rect.height,false);}
function fitView(view=S.view){
  if(!S.scan)return;S.view=view;scanRoot.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(scanRoot),sphere=box.getBoundingSphere(new THREE.Sphere());
  const fov=camera.fov*Math.PI/180,smallAngle=Math.min(fov,2*Math.atan(Math.tan(fov/2)*camera.aspect));fitDistance=Math.max(15,sphere.radius/Math.sin(smallAngle/2)*1.12);
  const dir=view==='occlusal'?new THREE.Vector3(0,S.arch==='upper'?-1:1,.08):view==='side'?new THREE.Vector3(1,.08,.35):new THREE.Vector3(.08,S.arch==='upper'?-.13:.13,1);
  camera.up.set(0,1,0);camera.position.copy(sphere.center).addScaledVector(dir.normalize(),fitDistance);camera.near=Math.max(.05,sphere.radius/200);camera.far=Math.max(2000,fitDistance*15);camera.updateProjectionMatrix();controls.target.copy(sphere.center);controls.minDistance=Math.max(2,sphere.radius*.2);controls.maxDistance=fitDistance*6;controls.update();
  ['Front','Occlusal','Side'].forEach(name=>$('view'+name).classList.toggle('active',name.toLowerCase()===view));
}
function focusSelectedTooth(gumline=false){
  if(!S.scan)return;modelRoot.updateMatrixWorld(true);let box;const r=activeRestoration(),group=r&&isGroup(r.type),object=r?treatmentRoot.children.find(o=>o.userData.restorationId===r.id):null,spec=S.scan.data?.bridgeCase;
  if(group&&object)box=new THREE.Box3().setFromObject(object);
  else if(S.scan.kind==='sample'){const sites=spec&&spec.targets.includes(S.selected)?[...spec.supports,...spec.targets]:[S.selected];box=new THREE.Box3();for(const fdi of sites){const source=S.scan.originals.get(fdi);if(!source)continue;source.computeBoundingBox();box.union(source.boundingBox);}if(box.isEmpty())return;box.applyMatrix4(modelRoot.matrixWorld);}else{if(!object){toast('Select or add a restoration to inspect its detail.');return;}box=new THREE.Box3().setFromObject(object);}
  const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()),detailScale=(group||spec?.targets.includes(S.selected)) ? .65 : .85,radius=Math.max(8,Math.max(size.x,size.y,size.z)*detailScale),fov=camera.fov*Math.PI/180,angle=Math.min(fov,2*Math.atan(Math.tan(fov/2)*camera.aspect));
  const pitch=(S.arch==='upper'?-1:1)*(gumline===true?.095:.8);
  const landmark=S.scan.data?.landmarks[r?.fdi??S.selected];
  const direction=(group||spec?.targets.includes(S.selected))&&landmark?v(landmark.buccalDirection).add(new THREE.Vector3(0,pitch,0)):new THREE.Vector3(0,S.arch==='upper'?-.12:.12,1);
  if(gumline===true&&landmark){direction.y=pitch;center.y-=.7*(S.arch==='upper'?-1:1);}
  direction.normalize().transformDirection(modelRoot.matrixWorld);camera.position.copy(center).addScaledVector(direction,radius/Math.sin(angle/2)*(gumline===true?.88:1.1));camera.up.set(0,1,0);controls.target.copy(center);controls.update();$('viewport').classList.add('focus-detail');
}
function inspectGumline(){
 if(!S.scan?.data?.bridgeCase)return;
 $('isolateProsthesis').checked=false;setCompare('after');focusSelectedTooth(true);
}
function showRidgeStill(){
 const view=bindBridgeInspection({root:$('ridgeStill'),imageKey:'ridgeStillImage',captionKey:'ridgeStillCaption',lookup:$,translate:(fr,en)=>t(en,fr)});
 $('studioShell').classList.add('ridge-preview-mode');$('caseTitle').textContent='45–46–47 bridge · Gumline';
 $('viewport').dataset.staticBridge='true';$('ridgeStill').hidden=false;$('bridgeMaterialKey').hidden=false;
 $('beforeButton').onclick=()=>view.show('before');$('afterButton').onclick=()=>view.show('after');
 $('splitButton').disabled=true;view.show('after');status('3D unavailable on this device · scan comparison shown');
}
function displayMode(treated){
  treatmentRoot.visible=treated;
  scanRoot.visible=!(treated&&$('isolateProsthesis').checked&&S.restorations.length);
  if(S.selectionMarker)S.selectionMarker.visible=S.compare!=='split';
  if(S.scan?.kind==='sample')for(const [fdi,mesh]of S.scan.parts)mesh.visible=S.conditions[fdi]!=='missing'&&!(treated&&S.restorations.some(r=>treatmentSites(r).includes(fdi)&&r.type!=='veneer'));
  const transparent=treated&&$('showImplant').checked&&S.restorations.some(r=>r.type==='implant');
  for(const mesh of S.scan?.meshes??[]){if(S.scan.kind==='sample'&&mesh.userData.fdi!==0)continue;for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){mat.transparent=transparent;mat.opacity=transparent?.23:1;mat.depthWrite=!transparent;}}
}
function render(){
  if(!renderer)return;if(optics&&modelRoot)optics.fit(modelRoot);renderer.setScissorTest(false);
  if(S.compare==='split'){
    const size=renderer.getSize(new THREE.Vector2()),cut=Math.round(size.x*S.split);renderer.setScissorTest(true);renderer.setScissor(0,0,cut,size.y);displayMode(false);renderer.render(scene,camera);renderer.setScissor(cut,0,size.x-cut,size.y);displayMode(true);renderer.render(scene,camera);renderer.setScissorTest(false);
  }else{displayMode(S.compare==='after');renderer.render(scene,camera);}
}
async function getSample(arch){
  if(!S.sampleCache.has(arch)){const response=await fetch('./assets/'+arch+'-scan.json');if(!response.ok)throw new Error('The sample scan could not be loaded. Try reloading.');S.sampleCache.set(arch,await response.json());}
  return S.sampleCache.get(arch);
}
function clearScene(){
  if(S.selectionMarker){modelRoot.remove(S.selectionMarker);disposeObject(S.selectionMarker);S.selectionMarker=null;}
  for(const child of [...scanRoot.children]){scanRoot.remove(child);disposeObject(child);}for(const child of [...treatmentRoot.children]){treatmentRoot.remove(child);disposeObject(child);}
  S.consultation=defaultConsultation();S.planning.context=defaultPlanning().context;S.planning.extras=defaultPlanning().extras;S.planning.discount=0;S.scan?.originals?.forEach(g=>g.dispose());S.scan?.disposeUrls?.();S.restorations=[];S.conditions={};S.targets=[];S.active=null;S.anchor=null;S.design=S.type==='repair'?defaultRepairDesign():defaultCrownDesign();modelRoot.quaternion.identity();scanRoot.position.set(0,0,0);scanRoot.scale.setScalar(1);$('isolateProsthesis').checked=false;
}
async function loadSample(arch){
  if(S.busy)return;busy(true);try{
    const key=arch,data=await getSample(key),defaults=caseDefaults(data);if(defaults)arch=defaults.arch;const prepared=prepareCaseTemplates(data,splitSample(data)),group=new THREE.Group(),parts=new Map(),meshes=[];
    for(const [fdi,g]of prepared.parts){if(fdi)paintEnamel(g,new THREE.Color(0xe4d7bd),data.landmarks[fdi].cervixY-prepared.center.y,data.landmarks[fdi].occlusalDirection[1]);else paintTissue(g);const mesh=new THREE.Mesh(g,fdi===0?gumMaterial():enamelMaterial());mesh.castShadow=mesh.receiveShadow=true;mesh.userData.fdi=fdi;group.add(mesh);parts.set(fdi,mesh);meshes.push(mesh);}
    clearScene();scanRoot.add(group);S.arch=arch;S.selected=arch==='upper'?11:31;S.scan={key:'demo:'+key+':'+data.metadata.sourceCommit,kind:'sample',caseId:key,name:data.metadata.displayName??(arch==='upper'?'Maxillary typodont':'Mandibular typodont'),data,center:prepared.center,parts,meshes,originals:new Map([...parts].filter(([fdi])=>fdi!==0).map(([fdi,mesh])=>[fdi,mesh.geometry.clone()])),vertices:data.positions.length/3,faces:data.indices.length/3};if(defaults){Object.assign(S,defaults);S.material='ceramic';S.design=defaultCrownDesign();setCompare('before');}else{S.type='repair';S.material='composite';S.design=defaultRepairDesign();setDemoCondition(S.selected,'broken');setCompare('before');}
    $('scanName').textContent=S.scan.name;$('scanStats').textContent=Math.round(S.scan.faces/1000)+'k triangles';$('colorSource').textContent='Simulated enamel + gingiva';$('caseTitle').textContent=defaults?'Bridge · '+data.bridgeCase.targets.join(', '):(arch==='upper'?'Maxillary demo':'Mandibular demo');$('sampleUpper').classList.toggle('active',key==='upper');$('sampleLower').classList.toggle('active',key==='lower');$('sampleBridge').classList.toggle('active',key==='bridge');$('scanTint').disabled=true;$('unitSelect').disabled=true;
    $('gumHint').textContent=defaults?'Uncolored intraoral scan. Enamel and gingival colors are simulated.':'Demo gingiva is shaded from a manual mask.';$('interactionHint').lastElementChild.textContent='Click a tooth to select';$('bridgeCaseNote').hidden=!defaults;$('bridgeCaseSummary').textContent=defaults?data.bridgeCase.description:'';fitView('front');if(defaults)focusSelectedTooth();refreshSelection();refreshList();status(defaults?'New scan · missing '+S.targets.join(', ')+' · supports '+data.bridgeCase.supports.join(' / ')+' · click Build bridge':'Broken-tooth demo · Repair edge completes tooth '+S.selected+' while preserving remaining anatomy');
  }catch(e){error(e.message);if(!S.scan){$('viewerError').hidden=false;$('viewerError').textContent=e.message;}}finally{busy(false);}
}
async function loadScan(files){
  if(S.busy)return;try{validateFiles(files);}catch(e){error(e.message);return;}busy(true,'Reading your local scan');
  let parsed;
  try{
    parsed=await parseLocalScan(files);const key=(await scanKey(files))+':units:'+$('unitSelect').value,factor=unitFactor($('unitSelect').value,parsed.maxDimension);
    if(parsed.maxDimension*factor>2000||parsed.maxDimension*factor<2)throw new Error('The selected units do not fit a dental scan. Choose Unknown · visual fit, then load again.');
    const wrapper=new THREE.Group();wrapper.add(parsed.root);wrapper.position.copy(parsed.center).multiplyScalar(-1);const units=new THREE.Group();units.scale.setScalar(factor);units.add(wrapper);
    clearScene();scanRoot.add(units);S.scan={...parsed,key,kind:'local',name:parsed.primary.name,root:units,hasColor:parsed.hasColor,hasTexture:parsed.hasTexture,units:$('unitSelect').value};S.scan.meshes.forEach(m=>{m.castShadow=m.receiveShadow=true;});
    $('scanName').textContent=S.scan.name;$('scanStats').textContent=Math.round(parsed.faces/1000)+'k triangles';$('colorSource').textContent=parsed.hasTexture?'Imported texture':parsed.hasColor?'Imported vertex colors':'Uncolored · neutral tint';$('caseTitle').textContent='Your scan';$('sampleUpper').classList.remove('active');$('sampleLower').classList.remove('active');$('sampleBridge').classList.remove('active');$('bridgeCaseNote').hidden=true;$('scanTint').disabled=parsed.hasTexture||parsed.hasColor;$('unitSelect').disabled=false;
    $('selectionHint').textContent='Click the intended tooth or site, then assign an FDI number. Placement is manual.';$('placementHint').textContent='Click your scan to set a site first. Anatomical crowns use the demo tooth library.';$('gumHint').textContent='Imported tissue colors are preserved. Gingiva controls apply to the demo only.';$('interactionHint').lastElementChild.textContent='Click a site to place';fitView('front');refreshSelection();refreshList();status('Local scan loaded · select a site on the surface');
    $('viewerError').hidden=true;
  }catch(e){parsed?.disposeUrls?.();if(parsed)disposeObject(parsed.root);error(e.message);}finally{busy(false);$('scanInput').value='';}
}
function selectAt(e){
  const rect=renderer.domElement.getBoundingClientRect(),ndc=new THREE.Vector2(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(ndc,camera);modelRoot.updateMatrixWorld(true);
  const restorationHits=raycaster.intersectObjects(treatmentRoot.children,true);if(restorationHits.length&&S.compare!=='before'&&treatmentRoot.visible){let object=restorationHits[0].object;while(object&&!object.userData.restorationId)object=object.parent;if(object?.userData.restorationId){selectRestoration(object.userData.restorationId);return;}}
  if(!scanRoot.visible)return;const hits=raycaster.intersectObjects(S.scan.meshes.filter(mesh=>mesh.visible),false);if(!hits.length)return;const hit=hits[0];
  if(S.scan.kind==='sample'){
    if(!hit.object.userData.fdi){toast('Choose a tooth in the demo, or select its FDI number below.');return;}
    if(isGroup(S.type)){toggleTarget(hit.object.userData.fdi);return;}S.selected=hit.object.userData.fdi;S.anchor=null;const existing=S.restorations.find(r=>treatmentSites(r).includes(S.selected));if(existing)selectRestoration(existing.id);else{S.active=null;setTransformFields(defaultTransform());refreshSelection();}
  }else{
    const point=hit.object.worldToLocal(hit.point.clone()),normal=hit.face.normal.clone();S.anchor={mesh:hit.object,point,normal};S.active=null;setTransformFields(defaultTransform());markSite(modelRoot.worldToLocal(hit.point.clone()));refreshSelection();status('Site selected · assign FDI '+S.selected+' or choose another number');
  }
}
function markSite(point){
  if(S.selectionMarker){modelRoot.remove(S.selectionMarker);disposeObject(S.selectionMarker);}S.selectionMarker=new THREE.Mesh(new THREE.SphereGeometry(.45,16,10),new THREE.MeshBasicMaterial({color:0x72c4b1,depthTest:false,transparent:true,opacity:.8}));S.selectionMarker.position.copy(point);S.selectionMarker.renderOrder=20;modelRoot.add(S.selectionMarker);
}
function refreshSelection(){
  const groupMode=isGroup(S.type),active=activeRestoration(),scanCase=S.scan?.data?.bridgeCase;
  const showRidge=!!scanCase; $('focusGumline').hidden=!showRidge;$('bridgeMaterialKey').hidden=!showRidge;$('focusRidgeSection').hidden=!showRidge;
  S.targets=(S.arch==='upper'?UPPER:LOWER).filter(f=>S.targets.includes(f));
  $('fdiSelect').value=S.selected;$('siteBadge').textContent=groupMode?S.targets.length+' missing':'FDI '+S.selected;
  $('addRestoration').textContent=groupMode?(active?'Rebuild ':'Build ')+treatmentName(S.type):S.type==='repair'?'Repair fracture · '+S.selected:S.type==='crown'?'Reconstruct crown · '+S.selected:'+ Add '+S.type+' to tooth '+S.selected;
  for(const option of $('fdiSelect').options)option.disabled=S.scan?.kind==='sample'&&!S.scan.parts.has(Number(option.value));
  let span=null,spanError='';if(groupMode&&S.scan){try{span=planSpan(S.type,S.targets,availableTeeth(),S.arch);if(S.scan.kind==='sample'&&span.supports.some(f=>S.conditions[f]==='missing'))throw new Error('Include all missing sites in this arch, or restore the supporting teeth first.');}catch(e){spanError=e.message;}}
  $('addRestoration').disabled=S.busy||!S.scan||(groupMode?!!spanError:(S.type==='repair'&&(S.scan.kind!=='sample'||S.conditions[S.selected]!=='broken'))||(S.scan.kind==='sample'&&(!S.scan.parts.has(S.selected)||(S.conditions[S.selected]==='missing'&&S.type==='veneer'))))||(S.scan?.kind==='local'&&!S.anchor);
  if(S.scan?.kind==='sample'){
    $('placementHint').textContent=groupMode?'Replacement teeth use measured demo anatomy; bases, connectors and clasps are visual approximations.':S.type==='repair'?'Only the missing edge is rebuilt. Remaining tooth geometry stays in place.':'Replacement crown uses reference anatomy and approximate dimension matching.';
    $('selectionHint').textContent=groupMode?'Click FDI buttons to mark multiple missing teeth. Click again to restore a tooth.':S.conditions[S.selected]==='broken'?'Simulated fracture: repair the edge or reconstruct the crown.':S.conditions[S.selected]==='missing'?'Missing demo tooth: choose a crown, implant or multi-tooth prosthesis.':'Choose Broken crown to test reconstruction on this demo tooth.';
    if(scanCase){$('placementHint').textContent='Supporting crowns follow this scan. The pontic uses fitted reference tooth anatomy; contacts and occlusion remain unvalidated.';$('selectionHint').textContent='This scan already has a gap. The bridge sites are selected: click Build bridge, then Compare.';}
  }else if(S.scan?.kind==='local')$('placementHint').textContent=groupMode?'Manual template: click '+(span?'FDI '+span.targets[0]:'the first replacement site')+' on your scan. The appliance uses demo anatomy; adjust orientation and placement. No automatic tissue fit.':S.type==='repair'?'Edge repair requires the known demo fracture boundary.':'Click a site on your scan. Reference anatomy is placed manually.';
  $('demoConditionPanel').hidden=S.scan?.kind!=='sample'||groupMode||!!scanCase;$('demoCondition').value=S.conditions[S.selected]??'intact';$('crownDesignPanel').hidden=S.type==='veneer'||groupMode;$('matchShadePanel').hidden=S.type!=='repair';$('matchShade').checked=S.matchShade;$('contourHeading').textContent=S.type==='repair'?'EDGE CONTOUR':'CROWN CONTOUR';
  for(const key of Object.keys(defaultTransform()))$(key).disabled=S.busy||!active||active.type==='repair';$('resetTransform').disabled=S.busy||!active||active.type==='repair';setCrownFields();
  $('prosthesisPanel').hidden=!groupMode;$('partialOptions').hidden=S.type==='bridge';$('papStylePanel').hidden=S.type!=='pap';$('posteriorPreset').disabled=S.busy||S.type==='bridge'||!!scanCase;$('centralPreset').disabled=S.busy||!!scanCase;
  $('missingSites').textContent=S.targets.length?S.targets.join(', '):'None selected';$('spanHint').textContent=spanError||(span?'Supports: '+span.supports.join(', ')+(S.scan?.kind==='local'?' · demo template':' · approximate demo design'):'');
  $('papStyle').value=S.prosthesis.style;$('baseThickness').value=S.prosthesis.thickness;$('baseThicknessValue').textContent=S.prosthesis.thickness.toFixed(1);$('flangeHeight').value=S.prosthesis.flange;$('flangeHeightValue').textContent=S.prosthesis.flange.toFixed(1);
  document.querySelector('.map-note').textContent=groupMode?'Click to toggle missing teeth':'Select a tooth to preview';
  const teeth=S.arch==='upper'?UPPER:LOWER,map=$('toothMap');map.replaceChildren();
  teeth.forEach((fdi,index)=>{const button=document.createElement('button');button.className='tooth-button'+(fdi===S.selected?' selected':'');button.textContent=fdi;button.dataset.midline=index===7;button.dataset.restored=S.restorations.some(r=>treatmentSites(r).includes(fdi));button.dataset.condition=S.conditions[fdi]??'intact';button.dataset.target=groupMode&&S.targets.includes(fdi);button.title=(groupMode?'Toggle missing tooth ':'Select tooth ')+fdi;button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(groupMode?S.targets.includes(fdi):fdi===S.selected));if(S.scan?.kind==='sample'&&!S.scan.parts.has(fdi))button.disabled=true;button.onclick=()=>groupMode?toggleTarget(fdi):selectFDI(fdi);map.append(button);});
  for(const button of $('restorationTypes').querySelectorAll('button')){button.classList.toggle('active',button.dataset.type===S.type);button.setAttribute('aria-pressed',String(button.dataset.type===S.type));button.disabled=S.busy||(!!scanCase&&button.dataset.type==='repair');}
  for(const button of $('shadeOptions').querySelectorAll('button')){button.classList.toggle('active',button.dataset.shade===S.shade);button.setAttribute('aria-pressed',String(button.dataset.shade===S.shade));}
  $('shadeName').textContent=S.type==='repair'&&S.matchShade?'Match':S.shade;$('materialSelect').value=S.material;$('implantToggle').hidden=S.type!=='implant'&&!S.restorations.some(r=>r.type==='implant');
  $('typeDescription').textContent={repair:'Complete the fractured edge as a continuous surface, preserving healthy anatomy.',crown:'Rebuild a replacement crown from reference anatomy. Contour controls reshape its mesh live.',veneer:'A thin labial surface shell following the tooth contour.',implant:'An anatomical crown with a schematic titanium screw. No bone or surgical planning.',bridge:'Replace a bounded gap with pontics, supporting crowns and connected geometry.',pap:'Prothèse adjointe partielle: replacement teeth, pink saddles and clasps. Choose acrylic or a metal framework.',valplast:'Valplast-style visual preview: replacement teeth, a translucent pink nylon-style base and flexible clasp extensions.'}[S.type];
  planner?.refresh();
}
function availableTeeth(){return S.scan?.kind==='sample'?[...S.scan.originals.keys()]:(S.arch==='upper'?UPPER:LOWER.filter(f=>![38,48].includes(f)));}
function toggleTarget(fdi){
  if(S.busy)return;const spec=S.scan?.data?.bridgeCase;if(spec){S.targets=[...spec.targets];S.selected=fdi;refreshSelection();return;}const selected=S.targets.includes(fdi);
  for(const r of [...S.restorations])if(treatmentSites(r).includes(fdi)||r.id===S.active)removeRestoration(r.id,false);
  S.targets=selected?S.targets.filter(f=>f!==fdi):[...S.targets,fdi];S.selected=fdi;S.active=null;
  if(S.scan.kind==='sample')setDemoCondition(fdi,selected?'intact':'missing');setTransformFields(defaultTransform());setCompare('after');refreshSelection();refreshList();
}
function gapPreset(posterior){
  if(S.busy)return;[...S.restorations].forEach(r=>removeRestoration(r.id,false));
  if(S.scan.kind==='sample')for(const fdi of S.scan.originals.keys())setDemoCondition(fdi,'intact');
  S.targets=posterior?(S.arch==='upper'?[15,16,25,26]:[35,36,45,46]):[S.arch==='upper'?11:31];S.selected=S.targets[0];
  if(S.scan.kind==='sample')for(const fdi of S.targets)setDemoCondition(fdi,'missing');setCompare('before');refreshSelection();refreshList();
}
function setDemoCondition(fdi,condition){
  if(S.scan?.kind!=='sample'||!S.scan.originals.has(fdi))return;if(S.scan.data.bridgeCase?.sourceMissing.includes(fdi)){S.conditions[fdi]='missing';return;}const original=S.scan.originals.get(fdi),mesh=S.scan.parts.get(fdi),landmark=S.scan.data.landmarks[fdi];const damaged=damageDemoTooth(original,landmark.cervixY-S.scan.center.y,landmark.occlusalDirection[1],condition);mesh.geometry.dispose();mesh.geometry=damaged??original.clone();S.conditions[fdi]=condition;
}
function setCrownFields(){
  $('crownShape').value=S.design.shape;$('crownFullness').value=S.design.fullness;$('crownLength').value=S.design.length;$('crownFullnessValue').textContent=Math.round(S.design.fullness*100)+'%';$('crownLengthValue').textContent=(S.design.length>=0?'+':'')+S.design.length.toFixed(2);const r=activeRestoration(),legacy=r&&r.type!=='veneer'&&!r.referenceGeometry;$('crownEditStatus').textContent=legacy?'Reconstruct to edit':r&&r.type!=='veneer'?'Editing live':S.type==='repair'?'New repair':'New crown';for(const id of ['crownShape','crownFullness','crownLength'])$(id).disabled=S.busy||!!legacy;
}
function updateCrownDesign(){
  S.design={shape:$('crownShape').value,fullness:Number($('crownFullness').value),length:Number($('crownLength').value)};const r=activeRestoration();if(r?.referenceGeometry&&r.type!=='veneer'){r.design={...S.design};const base=geometryFromData(r.referenceGeometry),g=r.type==='repair'?reconstructEdge(base,r.fracture,v(r.buccal),r.design):reshapeCrown(base,r.cervix,r.crownDirection,v(r.buccal),r.design);base.dispose();if(r.type==='repair')repairAppearance(g,r);else paintEnamel(g,new THREE.Color(SHADES.find(s=>s.id===r.shade).color),r.cervix,r.crownDirection);const object=treatmentRoot.children.find(o=>o.userData.restorationId===r.id);object.children[0].geometry.dispose();object.children[0].geometry=g;r.geometry=geometryData(g,r.type==='repair');setCompare('after');status((r.type==='repair'?'Repair ':'Crown ')+r.fdi+' contour updated · geometry changed');}setCrownFields();
}
function selectFDI(fdi){if(S.busy)return;S.selected=fdi;if(S.scan?.kind==='local'&&S.arch!==(isUpper(fdi)?'upper':'lower')){S.arch=isUpper(fdi)?'upper':'lower';S.targets=[];}if(isGroup(S.type)){refreshSelection();return;}const existing=S.restorations.find(r=>treatmentSites(r).includes(fdi));if(existing){selectRestoration(existing.id);return;}S.active=null;setTransformFields(defaultTransform());refreshSelection();refreshList();}
async function prosthesisContext(arch){
  if(S.scan.kind==='sample')return {parts:S.scan.originals,gum:S.scan.parts.get(0)?.geometry,center:S.scan.center,landmarks:S.scan.data.landmarks,ridgeTargets:S.scan.data.bridgeCase?.targets,arch,dispose:()=>{}};
  const data=await getSample(arch),split=splitSample(data);return {...split,landmarks:data.landmarks,arch,dispose:()=>split.parts.forEach(g=>g.dispose())};
}
function serializeProsthesis(built,alignment,origin=null){
  const matrix=new THREE.Matrix4().fromArray(alignment),box=new THREE.Box3();
  for(const part of built.parts){part.geometry.applyMatrix4(matrix);part.geometry.computeBoundingBox();box.union(part.geometry.boundingBox);if(part.cervix!==undefined)part.cervix+=matrix.elements[13];}
  const center=origin?v(origin):box.getCenter(new THREE.Vector3());
  const parts=built.parts.map(part=>{part.geometry.translate(-center.x,-center.y,-center.z);return {role:part.role,...(part.fdi?{fdi:part.fdi}:{}),...(part.cervix!==undefined?{cervix:part.cervix-center.y}:{}),geometry:geometryData(part.geometry,true)};});
  return {parts,position:center.toArray(),geometry:parts[0].geometry};
}
async function makeProsthesis(){
  if(S.scan.kind==='local'&&!S.anchor){toast('Click the first replacement site on your scan.');return;}
  busy(true,'Building the complete prosthesis');let context,built;
  try{
    context=await prosthesisContext(S.arch);built=buildProsthesis(S.type,S.targets,context,S.prosthesis);
    if(S.scan.kind==='sample'&&built.supports.some(f=>S.conditions[f]==='missing'))throw new Error('The proposed supports are missing. Include these sites or restore the supporting teeth.');
    const alignment=new THREE.Matrix4();
    if(S.scan.kind==='local'){
      const first=built.targets[0],reference=context.parts.get(first),sourceNormal=v(context.landmarks[first].buccalDirection);sourceNormal.y=0;sourceNormal.normalize();
      S.anchor.mesh.updateMatrixWorld(true);const target=modelRoot.worldToLocal(S.anchor.mesh.localToWorld(S.anchor.point.clone())),normal=S.anchor.normal.clone().transformDirection(S.anchor.mesh.matrixWorld).transformDirection(new THREE.Matrix4().copy(modelRoot.matrixWorld).invert());normal.y=0;if(normal.lengthSq()<.01)normal.set(0,0,1);normal.normalize();
      const q=new THREE.Quaternion().setFromUnitVectors(sourceNormal,normal),refCenter=reference.boundingBox.getCenter(new THREE.Vector3()).applyQuaternion(q);target.addScaledVector(normal,-reference.boundingBox.getSize(new THREE.Vector3()).z*.43);alignment.makeRotationFromQuaternion(q);alignment.setPosition(target.sub(refCenter));
    }
    const surfaces=serializeProsthesis(built,alignment.toArray()),r={id:crypto.randomUUID(),fdi:built.targets[0],type:S.type,arch:S.arch,source:S.scan.kind==='sample'?'sample':'template',available:[...context.parts.keys()].filter(f=>f!==0),targets:built.targets,supports:built.supports,sites:built.sites,options:{...S.prosthesis},alignment:alignment.toArray(),shade:S.shade,material:S.material,transform:defaultTransform(),cervix:0,crownDirection:S.arch==='upper'?-1:1,...surfaces};
    const object=buildRestorationObject(r);for(const old of [...S.restorations])if(old.id===S.active||treatmentSites(old).some(f=>r.sites.includes(f)))removeRestoration(old.id,false);
    if(S.scan.kind==='sample')for(const fdi of r.targets)setDemoCondition(fdi,'missing');S.restorations.push(r);treatmentRoot.add(object);S.active=r.id;S.targets=[...r.targets];S.selected=r.fdi;if(S.selectionMarker){modelRoot.remove(S.selectionMarker);disposeObject(S.selectionMarker);S.selectionMarker=null;}setTransformFields(r.transform);setCompare('after');refreshSelection();refreshList();status(treatmentName(r.type)+' built · '+r.targets.length+' replacement teeth · '+(r.source==='template'?'manual alignment required':'approximate visual preview'));if(S.scan.data?.bridgeCase)focusSelectedTooth();else fitView();
  }catch(e){error(e.message);}finally{built?.parts.forEach(p=>p.geometry.dispose());context?.dispose();busy(false);}
}
async function updateProsthesisOptions(){
  S.prosthesis={style:$('papStyle').value,thickness:Number($('baseThickness').value),flange:Number($('flangeHeight').value)};
  const r=activeRestoration();if(!r||!isGroup(r.type)){refreshSelection();return;}busy(true,'Updating the partial denture');let context,built;
  try{context=await prosthesisContext(r.arch);built=buildProsthesis(r.type,r.targets,context,S.prosthesis);const fields=serializeProsthesis(built,r.alignment,r.position),updated={...r,...fields,options:{...S.prosthesis}},replacement=buildRestorationObject(updated),old=treatmentRoot.children.find(o=>o.userData.restorationId===r.id);treatmentRoot.remove(old);disposeObject(old);Object.assign(r,updated);treatmentRoot.add(replacement);setCompare('after');refreshList();status('Partial-denture base and framework updated');}catch(e){error(e.message);S.prosthesis={...r.options};}finally{built?.parts.forEach(p=>p.geometry.dispose());context?.dispose();busy(false);}
}
async function makeRestoration(){
  if(!S.scan||S.busy)return;
  if(isGroup(S.type)){await makeProsthesis();return;}
  if(S.type==='repair'&&(S.scan.kind!=='sample'||S.conditions[S.selected]!=='broken')){toast('Select a broken tooth in the demo to use edge repair.');return;}
  if(S.scan.kind==='local'&&!S.anchor){toast('Click a site on your scan first.');return;}
  busy(true,'Preparing the restoration');
  try{
    let g,position,cervix,buccal,crownDirection=isUpper(S.selected)?-1:1;
    if(S.scan.kind==='sample'){
      const mesh=S.scan.parts.get(S.selected),landmark=S.scan.data.landmarks[S.selected];if(!mesh||!landmark)throw new Error('No measured tooth is available at this demo site.');
      buccal=v(landmark.buccalDirection).normalize();
      if(S.type==='repair')g=S.scan.originals.get(S.selected).clone();else if(S.type==='veneer'){const complete=S.scan.originals.get(S.selected),profile=S.conditions[S.selected]==='broken'?demoFractureProfile(complete,landmark.cervixY-S.scan.center.y,landmark.occlusalDirection[1]):null;g=veneerFromTooth(profile?complete:mesh.geometry,buccal,profile);}else{const donorFDI=oppositeTooth(S.selected),reference=S.scan.originals.get(donorFDI)??S.scan.originals.get(S.selected),donor=S.scan.data.landmarks[donorFDI]??landmark;g=fitReferenceCrown(reference,S.scan.originals.get(S.selected),v(donor.buccalDirection),buccal,donorFDI!==S.selected);}
      const centered=centeredGeometry(g);g.dispose();g=centered.geometry;position=centered.center;cervix=landmark.cervixY-S.scan.center.y-position.y;crownDirection=landmark.occlusalDirection[1];
    }else if(S.type==='veneer'){
      const anchor=S.anchor;anchor.mesh.updateMatrixWorld(true);const patch=veneerAtPoint(anchor.mesh.geometry,anchor.point,anchor.normal,4.5/anchor.mesh.matrixWorld.getMaxScaleOnAxis());patch.applyMatrix4(new THREE.Matrix4().copy(modelRoot.matrixWorld).invert().multiply(anchor.mesh.matrixWorld));const centered=centeredGeometry(patch);patch.dispose();g=centered.geometry;position=centered.center;cervix=-g.boundingBox.getSize(new THREE.Vector3()).y/2;
    }else{
      const arch=isUpper(S.selected)?'upper':'lower',sample=await getSample(arch),parts=splitSample(sample);let fdi=S.selected;if(!parts.parts.has(fdi))fdi=arch==='upper'?17:37;
      const source=parts.parts.get(fdi),landmark=sample.landmarks[fdi],centered=centeredGeometry(source);g=centered.geometry;const outward=v(landmark.buccalDirection);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(outward,new THREE.Vector3(0,0,1)));
      S.anchor.mesh.updateMatrixWorld(true);position=modelRoot.worldToLocal(S.anchor.mesh.localToWorld(S.anchor.point.clone()));const worldNormal=S.anchor.normal.clone().transformDirection(S.anchor.mesh.matrixWorld);const localNormal=worldNormal.transformDirection(new THREE.Matrix4().copy(modelRoot.matrixWorld).invert());localNormal.y=0;if(localNormal.lengthSq()<.01)localNormal.set(0,0,1);localNormal.normalize();buccal=localNormal.clone();g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),localNormal));g.computeBoundingBox();position.addScaledVector(localNormal,-g.boundingBox.getSize(new THREE.Vector3()).z*.43);cervix=landmark.cervixY-parts.center.y-centered.center.y;parts.parts.forEach(p=>p.dispose());
    }
    const r={id:crypto.randomUUID(),fdi:S.selected,type:S.type,shade:S.shade,material:S.material,transform:defaultTransform(),geometry:geometryData(g),position:position.toArray(),cervix,crownDirection};if(S.type!=='veneer'){r.referenceGeometry=geometryData(g,S.type==='repair');r.design={...S.design};r.buccal=buccal.toArray();if(S.type==='repair'){r.fracture=demoFractureProfile(g,cervix,crownDirection,position.z);r.matchShade=S.matchShade;}const rebuilt=S.type==='repair'?reconstructEdge(g,r.fracture,buccal,r.design):reshapeCrown(g,cervix,crownDirection,buccal,r.design);r.geometry=geometryData(rebuilt,S.type==='repair');rebuilt.dispose();}g.dispose();
    for(const old of [...S.restorations])if(treatmentSites(old).includes(S.selected))removeRestoration(old.id,false);S.restorations.push(r);const group=buildRestorationObject(r);treatmentRoot.add(group);S.active=r.id;if(S.selectionMarker){modelRoot.remove(S.selectionMarker);disposeObject(S.selectionMarker);S.selectionMarker=null;}setTransformFields(r.transform);setCompare('after');refreshSelection();refreshList();if(r.type==='repair'){focusSelectedTooth();status('Edge restored · tooth '+r.fdi+' · remaining anatomy preserved');}else status('Tooth '+r.fdi+' · '+r.type+' added · refine placement in the panel');
  }catch(e){error(e.message);}finally{busy(false);}
}
function buildRestorationObject(r){
  const group=new THREE.Group();group.userData.restorationId=r.id;
  if(isGroup(r.type)){
    for(const part of r.parts){const geometry=geometryFromData(part.geometry);surfaceUV(geometry);const tooth=['tooth','retainer','connector'].includes(part.role);if(tooth)paintEnamel(geometry,new THREE.Color(SHADES.find(s=>s.id===r.shade).color),part.cervix??0,r.crownDirection);if(!tooth&&part.role!=='metal')paintTissue(geometry);const material=tooth?restorationMaterial(r):part.role==='metal'?metalMaterial():tissueFinish(applianceMaterial(S.gumColor,part.role==='flexible'),S.gumGloss);const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;mesh.userData={restorationId:r.id,role:part.role};group.add(mesh);}
  }else{
    let geometry;if(r.type==='repair'){const reference=geometryFromData(r.referenceGeometry);geometry=reconstructEdge(reference,r.fracture,v(r.buccal),r.design);reference.dispose();repairAppearance(geometry,r);r.geometry=geometryData(geometry,true);}else{geometry=geometryFromData(r.geometry);paintEnamel(geometry,new THREE.Color(SHADES.find(s=>s.id===r.shade).color),r.cervix,r.crownDirection);}
    const mesh=new THREE.Mesh(geometry,restorationMaterial(r));mesh.userData.restorationId=r.id;group.add(mesh);if(r.type==='implant'){const body=implantBody(r.cervix,r.crownDirection);body.userData.implant=true;group.add(body);}
  }
  group.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;});applyTransform(group,r);return group;
}
function applyTransform(group,r){const t=r.transform;group.position.copy(crownPlacement(r.position,r.type==='veneer'?0:r.cervix,t));group.scale.set(t.width,t.height,t.depth);group.rotation.y=t.rotation*Math.PI/180;}
function selectRestoration(id){const r=S.restorations.find(r=>r.id===id);if(!r)return;S.active=id;S.selected=r.fdi;S.type=r.type;S.shade=r.shade;S.material=r.material;S.matchShade=r.matchShade??true;S.design=r.design?{...r.design}:defaultCrownDesign();if(isGroup(r.type)){S.arch=r.arch;S.targets=[...r.targets];S.prosthesis={...r.options};}setTransformFields(r.transform);refreshSelection();refreshList();}
function removeRestoration(id,refresh=true){const object=treatmentRoot.children.find(o=>o.userData.restorationId===id);if(object){treatmentRoot.remove(object);disposeObject(object);}S.restorations=S.restorations.filter(r=>r.id!==id);if(S.active===id){S.active=null;setTransformFields(defaultTransform());}if(refresh){refreshSelection();refreshList();}}
function refreshList(){
  const list=$('restorationList');list.replaceChildren();$('restorationCount').textContent=S.restorations.length;
  if(!S.restorations.length){const p=document.createElement('p');p.className='muted';p.textContent='Your restorations will appear here.';list.append(p);planner?.refresh();return;}
  for(const r of S.restorations){const row=document.createElement('div');row.className='restoration-item'+(r.id===S.active?' active':'');row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-label','Edit '+r.type+' on tooth '+r.fdi);row.onclick=()=>selectRestoration(r.id);row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectRestoration(r.id);}};const swatch=document.createElement('span');swatch.className='mini-swatch';swatch.style.background=SHADES.find(s=>s.id===r.shade).color;const info=document.createElement('div');info.className='item-info';const title=document.createElement('strong');title.textContent=isGroup(r.type)?treatmentName(r.type)+' · '+r.targets.join(', '):'Tooth '+r.fdi+' · '+treatmentName(r.type);const description=document.createElement('small');description.textContent=r.shade+' / '+r.material+(r.type==='pap'?' · '+r.options.style:r.type==='valplast'?' · nylon-style':'');info.append(title,description);const remove=document.createElement('button');remove.textContent='×';remove.title='Remove restoration';remove.setAttribute('aria-label','Remove '+r.type+' on tooth '+r.fdi);remove.onclick=e=>{e.stopPropagation();removeRestoration(r.id);};row.append(swatch,info,remove);list.append(row);}
planner?.refresh();
}
function activeRestoration(){return S.restorations.find(r=>r.id===S.active);}
function updateMaterial(){const r=activeRestoration();if(r){r.shade=S.shade;r.material=S.material;if(r.type==='repair')r.matchShade=S.matchShade;const object=treatmentRoot.children.find(o=>o.userData.restorationId===r.id);if(isGroup(r.type)){object.children.forEach((mesh,i)=>{const part=r.parts[i];if(!['tooth','retainer','connector'].includes(part.role))return;paintEnamel(mesh.geometry,new THREE.Color(SHADES.find(s=>s.id===r.shade).color),part.cervix??0,r.crownDirection);mesh.material.dispose();mesh.material=restorationMaterial(r);});}else{const mesh=object.children[0];if(r.type==='repair')repairAppearance(mesh.geometry,r);else paintEnamel(mesh.geometry,new THREE.Color(SHADES.find(s=>s.id===r.shade).color),r.cervix,r.crownDirection);mesh.material.dispose();mesh.material=restorationMaterial(r);}refreshList();}refreshSelection();}
function setTransformFields(t){for(const key of Object.keys(defaultTransform())){$(key).value=t[key];updateTransformOutput(key,t[key]);}}
function updateTransformOutput(key,value){$(key+'Value').textContent=['width','height','depth'].includes(key)?Math.round(value*100)+'%':key==='rotation'?value+'°':value.toFixed(1);}
function setCompare(mode){S.compare=mode;['before','after','split'].forEach(name=>$(name+'Button').classList.toggle('active',name===mode));$('beforeLabel').hidden=mode!=='split';$('splitLine').hidden=mode!=='split';$('compareSlider').hidden=mode!=='split';$('viewLabel').textContent=mode==='before'?(S.scan?.data?.bridgeCase?'BEFORE · ORIGINAL INTRAORAL SCAN':S.scan?.kind==='sample'&&Object.values(S.conditions).some(c=>c!=='intact')?'BEFORE · SIMULATED DEMO DAMAGE':'BEFORE · ORIGINAL SURFACE'):'AFTER · RESTORATION PREVIEW';$('viewLabel').style.left=mode==='split'?(S.split*100+3)+'%':'20px';}
function updateGingiva(){$('bridgeMaterialKey').style.setProperty('--legend-gum',S.gumColor);const mesh=S.scan?.kind==='sample'?S.scan.parts.get(0):null;if(mesh){mesh.material.color.set(S.gumColor);tissueFinish(mesh.material,S.gumGloss);}for(const object of treatmentRoot.children)for(const child of object.children)if(['base','flexible'].includes(child.userData.role)){child.material.color.set(S.gumColor);tissueFinish(child.material,S.gumGloss);}$('gumGlossValue').textContent=Math.round(S.gumGloss*100)+'%';$('gumGloss').value=S.gumGloss;for(const button of $('gumOptions').querySelectorAll('button'))button.classList.toggle('active',button.dataset.gum===S.gumColor);}
function download(blob,name){const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function savePlan(){if(!S.scan)return;try{validateConsultation(S.consultation);}catch(e){error(e.message);return;}const restorationData=S.restorations.map(({id,...rest})=>rest),plan=buildPlan(S.scan,restorationData,modelRoot.quaternion.toArray(),S.gumColor,S.gumGloss,S.conditions,S.planning,S.consultation);download(new Blob([JSON.stringify(plan)],{type:'application/json'}),'serp-zing-plan.json');toast('Plan saved. Reload the same scan before reopening this plan.');}
async function openPlan(file){
  if(!file||!S.scan)return;if(file.size>20*1024*1024){error('This plan is too large.');return;}
  try{
    const plan=validatePlan(JSON.parse(await file.text()),S.scan),prepared=[];for(const r of plan.restorations){const record={...r,id:crypto.randomUUID()};prepared.push({record,object:buildRestorationObject(record)});}
    [...S.restorations].forEach(r=>removeRestoration(r.id,false));for(const {record,object}of prepared){S.restorations.push(record);treatmentRoot.add(object);}if(S.scan.kind==='sample'){S.conditions=Object.fromEntries((S.scan.data.bridgeCase?.sourceMissing??[]).map(f=>[f,'missing']));for(const fdi of S.scan.originals.keys())setDemoCondition(fdi,plan.demoConditions?.[fdi]??'intact');}S.consultation=plan.consultation?validateConsultation(plan.consultation):defaultConsultation();if(plan.planning)S.planning=structuredClone(plan.planning);modelRoot.quaternion.fromArray(plan.orientation);S.gumColor=plan.gumColor;S.gumGloss=plan.gumGloss;updateGingiva();S.active=null;S.targets=[];$('isolateProsthesis').checked=false;setCompare('after');refreshSelection();refreshList();fitView('front');if(S.restorations.length)selectRestoration(S.restorations[0].id);if(S.scan.data?.bridgeCase)focusSelectedTooth();toast('Plan restored on this scan.');
  }catch(e){error(e.message);}
}
function captureViews(){
 if(!renderer||!S.scan)return null;const marker=S.selectionMarker,visible=marker?.visible,isolate=$('isolateProsthesis').checked;
 const frame=()=>{const canvas=document.createElement('canvas');canvas.width=renderer.domElement.width;canvas.height=renderer.domElement.height;const ctx=canvas.getContext('2d');ctx.fillStyle='#132c3d';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(renderer.domElement,0,0);return canvas.toDataURL('image/png');};
 try{S.selectionMarker=null;if(marker)marker.visible=false;$('isolateProsthesis').checked=false;renderer.setScissorTest(false);displayMode(false);renderer.render(scene,camera);const before=frame();displayMode(true);renderer.render(scene,camera);return {before,after:frame()};}
 finally{S.selectionMarker=marker;if(marker)marker.visible=visible;$('isolateProsthesis').checked=isolate;render();}
}
function snapshot(){
  if(!renderer||!S.scan)return;const markerVisible=S.selectionMarker?.visible;if(S.selectionMarker)S.selectionMarker.visible=false;render();
  const canvas=document.createElement('canvas'),size=renderer.getSize(new THREE.Vector2()),ratio=renderer.getPixelRatio();canvas.width=size.x*ratio;canvas.height=size.y*ratio+62*ratio;const ctx=canvas.getContext('2d');ctx.fillStyle='#15262e';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(renderer.domElement,0,0);ctx.fillStyle='#d6e7df';ctx.font=`${13*ratio}px sans-serif`;ctx.fillText('SERP-ZING · '+S.scan.name+' · '+S.compare,20*ratio,canvas.height-36*ratio);ctx.fillStyle='#91aba2';ctx.font=`${10*ratio}px sans-serif`;ctx.fillText(t('Visual preview only · no clinical fit or implant validation','Aperçu visuel · sans validation clinique ni implantaire'),20*ratio,canvas.height-17*ratio);canvas.toBlob(blob=>{if(blob)download(blob,'serp-zing-preview.png');else error('Image export was unavailable on this device.');});if(S.selectionMarker)S.selectionMarker.visible=markerVisible;
}
function bindUI(){
  let frameExpanded=false;
  const expandFrame=value=>{frameExpanded=value;$('studioShell').classList.toggle('frame-expanded',value);$('expandViewer').setAttribute('aria-pressed',String(value));$('expandViewer').textContent=value?'Restore panels':'Expand view';if(renderer)requestAnimationFrame(resize);};
  $('expandViewer').onclick=()=>expandFrame(!frameExpanded);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&frameExpanded&&!$('summaryDialog').open&&!$('helpDialog').open)expandFrame(false);});
  const zoomViewer=factor=>{if(!S.scan||!camera||!controls)return;const offset=camera.position.clone().sub(controls.target),distance=offset.length();if(distance<.0001)return;offset.multiplyScalar(THREE.MathUtils.clamp(distance*factor,controls.minDistance,controls.maxDistance)/distance);camera.position.copy(controls.target).add(offset);controls.update();};
  $('zoomViewerIn').onclick=()=>zoomViewer(.8);$('zoomViewerOut').onclick=()=>zoomViewer(1.25);
  const lighting=()=>{if(!optics)return;optics.apply($('lightingPreset').value,Number($('exposure').value),$('renderQuality').value);resize();};$('lightingPreset').onchange=lighting;$('renderQuality').onchange=lighting;$('exposure').oninput=lighting;
  for(const fdi of ALL_TEETH){const option=document.createElement('option');option.value=fdi;option.textContent='Tooth '+fdi+' · '+(isUpper(fdi)?'upper':'lower')+' '+toothKind(fdi);$('fdiSelect').append(option);}
  for(const shade of SHADES){const button=document.createElement('button');button.textContent=shade.id;button.dataset.shade=shade.id;button.style.setProperty('--swatch',shade.color);button.setAttribute('aria-label','Enamel shade '+shade.id);button.onclick=()=>{S.shade=shade.id;if(S.type==='repair')S.matchShade=false;updateMaterial();};$('shadeOptions').append(button);}
  $('sampleUpper').onclick=()=>loadSample('upper');$('sampleLower').onclick=()=>loadSample('lower');$('sampleBridge').onclick=()=>loadSample('bridge');$('scanInput').onchange=e=>loadScan(Array.from(e.target.files));$('fdiSelect').onchange=e=>selectFDI(Number(e.target.value));
  $('restorationTypes').querySelectorAll('button').forEach(button=>button.onclick=()=>{if(S.type===button.dataset.type)return;S.type=button.dataset.type;S.active=null;S.design=S.type==='repair'?defaultRepairDesign():defaultCrownDesign();S.material=S.type==='repair'?'composite':'ceramic';if(isGroup(S.type)){S.targets=S.scan?.kind==='sample'?availableTeeth().filter(f=>S.conditions[f]==='missing'):S.targets;}setTransformFields(defaultTransform());refreshSelection();refreshList();});$('materialSelect').onchange=e=>{S.material=e.target.value;updateMaterial();};$('addRestoration').onclick=makeRestoration;$('matchShade').onchange=e=>{S.matchShade=e.target.checked;updateMaterial();};
  $('demoCondition').onchange=e=>{for(const r of [...S.restorations])if(isGroup(r.type)&&treatmentSites(r).includes(S.selected))removeRestoration(r.id,false);setDemoCondition(S.selected,e.target.value);if(e.target.value!=='broken'){const repair=S.restorations.find(r=>r.fdi===S.selected&&r.type==='repair');if(repair)removeRestoration(repair.id,false);}setCompare('before');refreshSelection();refreshList();status('Simulated '+e.target.value+' demo tooth '+S.selected+' · reconstruct or compare');};$('crownShape').onchange=updateCrownDesign;$('crownFullness').oninput=updateCrownDesign;$('crownLength').oninput=updateCrownDesign;
  for(const key of Object.keys(defaultTransform()))$(key).oninput=e=>{const value=Number(e.target.value);updateTransformOutput(key,value);const r=activeRestoration();if(r){r.transform[key]=value;applyTransform(treatmentRoot.children.find(o=>o.userData.restorationId===r.id),r);}};
  $('centralPreset').onclick=()=>gapPreset(false);$('posteriorPreset').onclick=()=>gapPreset(true);$('papStyle').onchange=updateProsthesisOptions;$('baseThickness').onchange=updateProsthesisOptions;$('flangeHeight').onchange=updateProsthesisOptions;
  $('baseThickness').oninput=e=>$('baseThicknessValue').textContent=Number(e.target.value).toFixed(1);$('flangeHeight').oninput=e=>$('flangeHeightValue').textContent=Number(e.target.value).toFixed(1);
  $('resetTransform').onclick=()=>{const r=activeRestoration();if(r){r.transform=defaultTransform();applyTransform(treatmentRoot.children.find(o=>o.userData.restorationId===r.id),r);}setTransformFields(defaultTransform());};
  $('gumOptions').querySelectorAll('button').forEach(button=>button.onclick=()=>{S.gumColor=button.dataset.gum;updateGingiva();});$('gumGloss').oninput=e=>{S.gumGloss=Number(e.target.value);updateGingiva();};
  ['before','after','split'].forEach(mode=>$(mode+'Button').onclick=()=>setCompare(mode));$('compareSlider').oninput=e=>{S.split=Number(e.target.value)/100;$('splitLine').style.left=S.split*100+'%';$('viewLabel').style.left=(S.split*100+3)+'%';};
  ['front','occlusal','side'].forEach(view=>$('view'+view[0].toUpperCase()+view.slice(1)).onclick=()=>fitView(view));$('fitView').onclick=()=>fitView();$('focusTooth').onclick=focusSelectedTooth;$('focusGumline').onclick=inspectGumline;
  const ridgeDialogView=bindBridgeInspection({root:$('ridgeSectionDialog'),imageKey:'ridgeDialogImage',captionKey:'ridgeDialogCaption',lookup:$,translate:(fr,en)=>t(en,fr)});
  $('focusRidgeSection').onclick=()=>{ridgeDialogView.show('after');$('ridgeSectionDialog').showModal();};$('closeRidgeSection').onclick=()=>$('ridgeSectionDialog').close();
  document.querySelectorAll('[data-axis]').forEach(button=>button.onclick=()=>{if(!S.scan)return;modelRoot.rotateOnWorldAxis({x:new THREE.Vector3(1,0,0),y:new THREE.Vector3(0,1,0),z:new THREE.Vector3(0,0,1)}[button.dataset.axis],Math.PI/2);fitView('front');});
  $('unitSelect').onchange=()=>{if(S.scan?.kind==='local')toast('Units apply to the next scan import. Reload the scan to change units.');};
  $('scanTint').onchange=e=>{if(!S.scan||S.scan.kind==='sample'||S.scan.hasColor||S.scan.hasTexture)return;const color={neutral:0xc5cbd0,enamel:0xe4d7bd,gingiva:0xc4847e}[e.target.value];S.scan.meshes.forEach(mesh=>{for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material])mat.color.set(color);});};
  $('clearRestorations').onclick=()=>{[...S.restorations].forEach(r=>removeRestoration(r.id,false));refreshSelection();refreshList();};$('savePlan').onclick=savePlan;$('loadPlanButton').onclick=()=>$('planInput').click();$('planInput').onchange=e=>{openPlan(e.target.files[0]);e.target.value='';};$('snapshot').onclick=snapshot;
  $('helpButton').onclick=()=>$('helpDialog').showModal();$('closeHelp').onclick=()=>$('helpDialog').close();$('helpDialog').addEventListener('click',e=>{if(e.target===$('helpDialog')){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.target.close();}});
  const drop=$('viewport');drop.addEventListener('dragover',e=>{e.preventDefault();});drop.addEventListener('drop',e=>{e.preventDefault();if(e.dataTransfer.files.length)loadScan(Array.from(e.dataTransfer.files));});
}
async function previewOption(option){
 if(S.busy||!S.scan)return;
 S.type=option.type;S.material=option.material;S.active=null;S.design=S.type==='repair'?defaultRepairDesign():defaultCrownDesign();S.prosthesis={...S.prosthesis,style:option.style??'acrylic'};
 S.targets=[...option.targets];S.selected=option.targets[0]??S.selected;
 setTransformFields(defaultTransform());refreshSelection();
 if(S.scan.kind==='local'&&!S.anchor){toast(t('Click the first replacement site on the scan, then Build preview.','Cliquez sur le premier site à remplacer, puis Créer l’aperçu.'));planner?.setTab('design');return;}
 if($('addRestoration').disabled){toast(translateText($('spanHint').textContent)||t('This preview is unavailable for the selected site.','Cet aperçu est indisponible pour le site sélectionné.'));return;}
 await makeRestoration();
}
async function demoCase(kind){
 if(S.busy)return;
 if(kind==='bridge'){await loadSample('bridge');return;}
 await loadSample('upper');if(!S.scan||S.scan.caseId!=='upper')return;
 S.type=kind==='fracture'?'repair':'pap';S.material='composite';S.active=null;S.design=defaultRepairDesign();S.prosthesis=defaultProsthesisOptions();
 if(kind==='partial')gapPreset(true);else{S.selected=11;setDemoCondition(11,'broken');S.targets=[];setCompare('before');refreshSelection();refreshList();focusSelectedTooth();}
}
try{bindUI();initViewer();planner=mountPlanner(S,{preview:previewOption,demo:demoCase,capture:captureViews,build:()=>{if(!$('addRestoration').disabled)makeRestoration();else toast(t('Choose a valid site in Design first.','Choisissez d’abord un site valide dans Conception.'));},toast});const params=new URLSearchParams(location.search),model=params.get('model');await loadSample(['upper','lower','bridge'].includes(model)?model:'bridge');if(model==='bridge'&&['seated','isolated'].includes(params.get('demo'))&&S.scan?.caseId==='bridge'){await makeRestoration();if(S.restorations.length){$('isolateProsthesis').checked=params.get('demo')==='isolated';setCompare('after');if(params.get('demo')==='seated')inspectGumline();}}}catch(e){available=false;$('loading').hidden=true;const requested=new URLSearchParams(location.search).get('model');if((requested===null||requested==='bridge')&&/webgl/i.test(e.message)){showRidgeStill();}else{$('viewerError').hidden=false;$('viewerError').textContent='The 3D viewer could not start. Enable WebGL / hardware acceleration in a current browser, then reload. '+e.message;status('3D viewer unavailable');}}
window.addEventListener('pagehide',event=>{if(event.persisted)return;cancelAnimationFrame(raf);resizeObserver?.disconnect();S.scan?.disposeUrls?.();controls?.dispose();renderer?.dispose();});
