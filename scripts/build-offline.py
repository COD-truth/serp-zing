from pathlib import Path
from base64 import b64encode
import re, json
root=Path(__file__).resolve().parents[1]
src=root/'dist'; a=src/'assets'
html=(src/'index.html').read_text();css=(a/'phone.css').read_text()
asset=lambda n:b64encode((a/n).read_bytes()).decode('ascii')
body=[];wanted=[];given={}
for n in ['edge-repair','tooth-copy','treatment','capture-core','photo-prosthesis','enamel-photo','photo-models/meta','photo-mesh-sprites','bridge-inspection','photo-core','tooth-finder','fill','photo-scan','auto','guided-camera','phone']:
 s=(a/(n+'.mjs')).read_text()
 wanted+=[(n,m[2],[x.split(' as ')[0].strip() for x in m[1].split(',')]) for m in re.finditer(r'^import \{([^}]*)\} from \'\./([\w-]+)\.mjs',s,flags=re.M)]
 s=re.sub(r'^import [^\n]*\n|^export \{[^\n]*\};\n','',s,flags=re.M)
 s=re.sub(r'^export ', '', s,flags=re.M)
 if n=='edge-repair':
  # Its helpers (clamp, median, dilate...) share names with other modules, so it stays in a scope of its own.
  assert not re.search(r'^import ',s,flags=re.M)
  s='const {repairBrokenTooth,repairByEdge,REPAIR_REASONS,labPlanes}=(()=>{\n'+s+'\nreturn {repairBrokenTooth,repairByEdge,REPAIR_REASONS,labPlanes};\n})();'
 if n=='tooth-copy':
  s='const {copyTooth,COPY_REASONS}=(()=>{\n'+s+'\nreturn {copyTooth,COPY_REASONS};\n})();'
 if n=='guided-camera':
  s=s.replace("const r=await fetch('./assets/model-upper.webp');if(!r.ok)throw new Error('practice-image');", "const r={blob:async()=>embeddedPhoto(upperImage)};")
 if n=='treatment':
  names='photoColours,crownColours,scaleTeeth,restoreTooth,restoreSpan,spanTeeth,toothFrame,fittedOutline,naturalRatio,naturalOutline,blur,clamp,smooth,toOutline,vary'
  given[n]=names.split(',')
  s='const TREATMENT=(()=>{\n'+s+'\nreturn {'+names+'};\n})(),{photoColours,crownColours,scaleTeeth,restoreTooth,restoreSpan,spanTeeth,toothFrame,fittedOutline,naturalRatio}=TREATMENT;'
 if n in ('tooth-finder','fill','photo-scan','auto'):
  # helper names repeat between modules, so each one keeps its own scope
  give={'tooth-finder':'useNetwork,hasNetwork,findMaps','fill':'fillHole','photo-scan':'scanPhoto,flipRows,toothNumber','auto':'drawTreatment,straightEnough'}[n]
  given[n]=give.split(',')
  take='const {blur,clamp,smooth,toOutline,vary,naturalOutline}=TREATMENT;\n' if n=='auto' else ''
  s='const {'+give+'}=(()=>{\n'+take+s+'\nreturn {'+give+'};\n})();'
 if n=='phone':
  net="const [a,b]=await Promise.all([fetch('./assets/teeth-net.json?v=0.33'),fetch('./assets/teeth-net.bin?v=0.33')]);if(!a.ok||!b.ok)throw new Error('library');useNetwork(await a.json(),await b.arrayBuffer());"
  assert net in s
  s=s.replace(net,'useNetwork(teethNet,Uint8Array.from(atob(teethWeights),c=>c.charCodeAt(0)).buffer);')
  for old,new in (("const steps=await fetch('./assets/demo-plan.webp');if(!steps.ok)throw new Error();S.photos.mouth=await withImage(await steps.blob(),",'S.photos.mouth=await withImage(embeddedPhoto(planImage),'),("const r=await fetch('./assets/demo-phone.webp');if(!r.ok)throw new Error('library');",'const r={blob:async()=>embeddedPhoto(demoImage)};')):
   assert old in s
   s=s.replace(old,new)
  gap="const file=await fetch('./assets/demo-gap.webp');if(!file.ok)throw new Error();S.photos.mouth=await withImage(await file.blob(),normalizeImage);"
  assert gap in s
  s=s.replace(gap,'S.photos.mouth=await withImage(embeddedPhoto(gapImage),normalizeImage);')
  sprites={f.stem:'data:image/webp;base64,'+asset('photo-models/'+f.name) for f in (a/'photo-models').glob('*.webp')}
  inspection={mode:'data:'+mime+';base64,'+asset(name) for mode,mime,name in [('after','image/webp','ridge-after.webp'),('lifted','image/webp','ridge-lifted.webp'),('section','image/svg+xml','bridge-section.svg')]}
  assert 'const BRIDGE_INSPECTION_INLINE={};' in s
  s=s.replace('const BRIDGE_INSPECTION_INLINE={};','const BRIDGE_INSPECTION_INLINE='+json.dumps(inspection,separators=(',',':'))+';')
  assert len(sprites)==18 and 'const PHOTO_MESH_INLINE={};' in s
  s=s.replace('const PHOTO_MESH_INLINE={};','const PHOTO_MESH_INLINE='+json.dumps(sprites,separators=(',',':'))+';')
  s=s.replace("const response=await fetch('./assets/demo-phone.webp');if(!response.ok)throw new Error();const result=await withImage(await response.blob(),", "const result=await withImage(embeddedPhoto(demoImage),")
  s=s.replace("$('captureStep').onclick=()=>$(VIEWS.find(key=>!S.photos[key])?.concat('CameraButton')??(S.view+'CameraButton')).click();", "$('captureStep').onclick=()=>$(VIEWS.find(key=>!S.photos[key])?.concat('FileButton')??(S.view+'FileButton')).click();")
  s=s.replace("tr('SERP-ZING · Consultation photo','SERP-ZING · Photo consultation')", "tr('SERP-ZING · Studio photo hors ligne','SERP-ZING · Offline photo studio')")
 body.append(s)
for n,source,names in wanted:
 missing=[x for x in names if x and x not in given.get(source,names)]
 assert not missing,f'{n} needs {missing} from {source}: add it to the list above'
html=re.sub(r'<link rel="icon"[^>]*><link rel="stylesheet"[^>]*>',lambda _:'''<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'"><link rel="icon" href="data:,"><style>'''+css+'\n</style>',html,count=1)
html=html.replace('<html lang="fr">','<html lang="fr" data-offline="true">',1)
html=html.replace('class="mark" href="./"','class="mark" href="#photoHome"').replace('id="navGallery"','id="navGallery" hidden').replace('id="photoGallery"','id="photoGallery"')
html=html.replace('data-en="Private workspace">Espace privé','data-en="Offline photo studio">Studio photo hors ligne')
html=html.replace('data-en="Use the phone camera or select a photo. Start with any view.">Utilisez l’appareil photo du téléphone ou choisissez une image. Commencez par la vue de votre choix.', 'data-en="Take a photo or choose one from your gallery. If the camera does not open, use your phone’s Camera app first. This file includes the photo studio only.">Prenez une photo ou choisissez-la dans la galerie. Si la caméra ne s’ouvre pas, utilisez d’abord l’application Appareil photo du téléphone. Ce fichier contient le studio photo uniquement.')
for key in ['face','mouth','upper']:html=html.replace(f'id="{key}CameraButton"',f'id="{key}CameraButton" hidden')
js='(()=>{\n"use strict";\n'+f'const demoImage="{asset("demo-phone.webp")}",upperImage="{asset("model-upper.webp")}",gapImage="{asset("demo-gap.webp")}",planImage="{asset("demo-plan.webp")}",teethNet={(a/"teeth-net.json").read_text()},teethWeights="{asset("teeth-net.bin")}";\n'+'function embeddedPhoto(b64){return new Blob([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],{type:"image/webp"});}\n'+'\n'.join(body)+'\n})();'
assert 'fetch(' not in js and '</script' not in js.casefold()
html=re.sub(r'<script type="module" src="[^\"]+"></script>',lambda _:'<script>'+js+'</script>',html,count=1)
assert html.count('<script>')==1 and 'connect-src \'none\'' in html
output=root/'offline/SERP-ZING_Studio_Photo_Hors_Ligne.html'
output.parent.mkdir(exist_ok=True)
output.write_text(html,encoding='utf-8')
print(output)

