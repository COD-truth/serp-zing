"""Render the same teaching meshes used by the interactive case. Blender 4+."""
from pathlib import Path
import json,sys,math,gzip,hashlib,os
import bpy
from mathutils import Vector,Matrix
from bpy_extras.object_utils import world_to_camera_view

root=Path(__file__).resolve().parents[1]
model_bytes=(root/'dist/assets/bridge-study/model.json.gz').read_bytes()
model=json.loads(gzip.decompress(model_bytes));model_hash=hashlib.sha256(model_bytes).hexdigest()
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
selected=args or ['after-hero-A2']
out=root/'tmp/bridge-study-renders';out.mkdir(parents=True,exist_ok=True)

def light(name,location,target,power,size,color,shape='DISK',height=1):
 d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape=shape;d.size=size;d.color=color
 if shape=='RECTANGLE':d.size_y=height
 o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=location;o.rotation_euler=(target-o.location).to_track_quat('-Z','Y').to_euler()

def material(name,kind,shade='A2'):
 """Layered, physically motivated tooth/gum shader.
 Enamel: height ramp (neck warmer, edge lighter) + dentin showing through where the crown is thick,
 translucent grey-blue where it is thin (inside-AO thickness probe), warm stain in fissures (outside AO),
 perikymata growth lines + stippled micro-surface, broken-up roughness, subsurface scattering."""
 m=bpy.data.materials.new(name);m.use_nodes=True;nodes=m.node_tree.nodes;link=m.node_tree.links.new;n=nodes.get('Principled BSDF')
 tissue=kind=='tissue';dentin=kind=='dentin'
 n.inputs['IOR'].default_value=1.39 if tissue else 1.52;n.inputs['Coat Weight'].default_value=.45 if tissue else .75
 n.inputs['Coat Roughness'].default_value=.14 if tissue else .05
 n.inputs['Subsurface Weight'].default_value=.42 if tissue else .0 if dentin else .3
 n.inputs['Subsurface Scale'].default_value=.55 if tissue else .45
 n.inputs['Subsurface Radius'].default_value=(1,.30,.17) if tissue else (1,.62,.34)
 n.inputs['Transmission Weight'].default_value=.03 if tissue else .0 if dentin else .16
 n.inputs['Specular IOR Level'].default_value=.5 if tissue else .65
 tex=nodes.new('ShaderNodeTexCoord');sep=nodes.new('ShaderNodeSeparateXYZ');link(tex.outputs['Generated'],sep.inputs[0])
 def ramp_node(src,stops):
  r=nodes.new('ShaderNodeValToRGB');cr=r.color_ramp
  while len(cr.elements)<len(stops):cr.elements.new(.5)
  for e,(pos,col) in zip(cr.elements,stops):e.position=pos;e.color=col
  link(src,r.inputs[0]);return r
 def mix(a,b,fac_out,amount=1.0):
  x=nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MIX';link(fac_out,x.inputs['Factor']);link(a,x.inputs['A']);
  if isinstance(b,tuple):x.inputs['B'].default_value=b
  else:link(b,x.inputs['B'])
  return x
 def scaled(src,gain):
  mth=nodes.new('ShaderNodeMath');mth.operation='MULTIPLY';mth.inputs[1].default_value=gain;link(src,mth.inputs[0]);return mth.outputs[0]
 noise=nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=1.6 if tissue else 2.4;noise.inputs['Detail'].default_value=3.0;link(tex.outputs['Object'],noise.inputs['Vector'])
 micro=nodes.new('ShaderNodeTexNoise');micro.inputs['Scale'].default_value=42 if tissue else 26;micro.inputs['Detail'].default_value=3;link(tex.outputs['Object'],micro.inputs['Vector'])
 if tissue:
  base=ramp_node(noise.outputs['Fac'],[(.15,(.36,.135,.13,1)),(.85,(.47,.20,.185,1))])
  crev=nodes.new('ShaderNodeAmbientOcclusion');crev.inputs['Distance'].default_value=1.6;crev.samples=5
  dark=ramp_node(crev.outputs['AO'],[(.35,(1,1,1,1)),(.95,(0,0,0,1))])   # 1 in crevices
  col=mix(base.outputs['Color'],(.17,.035,.04,1),dark.outputs['Color'])
  col.inputs['Factor'].default_value=1;link(dark.outputs['Color'],col.inputs['Factor'])
  link(col.outputs['Result'],n.inputs['Base Color'])
  rough=nodes.new('ShaderNodeMapRange');rough.inputs['To Min'].default_value=.30;rough.inputs['To Max'].default_value=.46;link(micro.outputs['Fac'],rough.inputs['Value']);link(rough.outputs['Result'],n.inputs['Roughness'])
  bumpsrc=micro.outputs['Fac'];bstr,bdist=.22,.03
 else:
  tones={'A2':[(.50,.31,.13,1),(.80,.65,.40,1),(.90,.85,.71,1)],'A1':[(.62,.49,.32,1),(.87,.80,.64,1),(.90,.88,.80,1)],'B1':[(.68,.58,.44,1),(.89,.85,.74,1),(.91,.91,.85,1)]}[shade]
  if dentin:tones=[(.43,.29,.13,1),(.61,.47,.25,1),(.65,.52,.31,1)]
  base=ramp_node(sep.outputs['Y'],[(0,tones[0]),(.66,tones[1]),(1,tones[2])])
  col=base
  if not dentin:
   thick=nodes.new('ShaderNodeAmbientOcclusion');thick.inside=True;thick.inputs['Distance'].default_value=1.8;thick.samples=6
   thick_r=ramp_node(thick.outputs['AO'],[(.30,(0,0,0,1)),(.92,(1,1,1,1))])   # 1 where the crown is thick
   thin_r=ramp_node(thick.outputs['AO'],[(.12,(1,1,1,1)),(.62,(0,0,0,1))])    # 1 where the enamel is thin
   col=mix(base.outputs['Color'],(.72,.47,.18,1),scaled(thick_r.outputs['Color'],.36));
   col=mix(col.outputs['Result'],(.50,.64,.74,1),scaled(thin_r.outputs['Color'],.78))
   crev=nodes.new('ShaderNodeAmbientOcclusion');crev.inputs['Distance'].default_value=.9;crev.samples=5
   dark=ramp_node(crev.outputs['AO'],[(.58,(0,0,0,1)),(.98,(1,1,1,1))]);inv=nodes.new('ShaderNodeInvert');link(dark.outputs['Color'],inv.inputs['Color'])
   col=mix(col.outputs['Result'],(.30,.17,.06,1),scaled(inv.outputs['Color'],.46))
   # subtle hue/value drift + faint white-spot opacities
   drift=ramp_node(noise.outputs['Fac'],[(.35,(0,0,0,1)),(.65,(1,1,1,1))])
   col=mix(col.outputs['Result'],(.95,.84,.60,1),scaled(drift.outputs['Color'],.16))
  out=col.outputs['Result'] if hasattr(col,'outputs') and 'Result' in col.outputs else col.outputs['Color']
  link(out,n.inputs['Base Color'])
  rough=nodes.new('ShaderNodeMapRange');rough.inputs['To Min'].default_value=.10 if not dentin else .30;rough.inputs['To Max'].default_value=.28 if not dentin else .36;link(micro.outputs['Fac'],rough.inputs['Value']);link(rough.outputs['Result'],n.inputs['Roughness'])
  # perikymata: fine growth lines running around the crown, broken up by noise
  wave=nodes.new('ShaderNodeTexWave');wave.wave_type='BANDS';wave.bands_direction='Y';wave.inputs['Scale'].default_value=34;wave.inputs['Distortion'].default_value=3.2;wave.inputs['Detail'].default_value=2;wave.inputs['Detail Scale'].default_value=1.4;link(tex.outputs['Generated'],wave.inputs['Vector'])
  hm=nodes.new('ShaderNodeMix');hm.data_type='FLOAT';hm.inputs['Factor'].default_value=.55;link(wave.outputs['Fac'],hm.inputs['A']);link(micro.outputs['Fac'],hm.inputs['B'])
  bumpsrc=hm.outputs['Result'];bstr,bdist=.26,.02
 bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=bstr;bump.inputs['Distance'].default_value=bdist;link(bumpsrc,bump.inputs['Height']);link(bump.outputs['Normal'],n.inputs['Normal'])
 return m

for key in selected:
 mode,view,shade=key.split('-');bpy.ops.wm.read_factory_settings(use_empty=True)
 scene=bpy.context.scene;scene.render.engine='CYCLES';quick=os.environ.get('QUICK')=='1';scene.cycles.samples=24 if quick else (44 if key=='after-hero-A2' else 32);scene.cycles.use_denoising=True;scene.cycles.denoiser='OPENIMAGEDENOISE';scene.cycles.max_bounces=6;scene.cycles.adaptive_threshold=.02;scene.cycles.use_adaptive_sampling=True
 scene.render.resolution_x=1280;scene.render.resolution_y=960;scene.render.resolution_percentage=50 if quick else 100
 scene.render.film_transparent=False;scene.render.image_settings.file_format='PNG';scene.view_settings.view_transform='AgX'
 scene.world=bpy.data.worlds.new('Clinical environment');scene.world.use_nodes=True;bg=scene.world.node_tree.nodes.get('Background');bg.inputs[0].default_value=(.08,.13,.15,1);bg.inputs[1].default_value=.35
 mats={k:material(k,k,shade if k=='restoration' else 'A2') for k in ['tooth','restoration','tissue','dentin']}
 items=[]
 if mode!='isolated':
  items=[model['tissue']]+[t for t in model['teeth'] if t['fdi']!=46 and (mode=='before' or t['fdi']==44)]
 if mode in ['after','isolated','lifted']:
  bridge=model['retainers']+[t for t in model['teeth'] if t['fdi']==46]+model['connectors']
  items += [{**p,'restorative':True,'lift':10.5 if mode=='lifted' else 0} for p in bridge]
  if mode in ['after','lifted']:items+=model['cores']
 for p in items:
  positions=list(zip(p['positions'][::3],p['positions'][1::3],p['positions'][2::3]));positions=[(x,y+p.get('lift',0),z) for x,y,z in positions]
  faces=list(zip(p['indices'][::3],p['indices'][1::3],p['indices'][2::3]));mesh=bpy.data.meshes.new(p['role']);mesh.from_pydata(positions,[],faces);mesh.update();o=bpy.data.objects.new(p['role'],mesh);bpy.context.collection.objects.link(o)
  mesh.materials.append(mats['restoration' if p.get('restorative') else p['role']]);mesh.polygons.foreach_set('use_smooth',[True]*len(faces))
 target=Vector(model['camera']['target']);front=Vector(model['camera']['front']).normalized();right=Vector((0,1,0)).cross(front).normalized();up=Vector((0,1,0))
 if view=='hero':d=(front+right*.22+up*.60).normalized();width=34
 elif view=='gumline':d=(front+up*.16).normalized();width=30;target.y=1.2
 else:d=(front*.12+up).normalized();width=35
 if mode=='isolated':width=35 if view=='top' else 29;target.y=3
 if mode=='lifted':width=38;target.y=6.3
 camdata=bpy.data.cameras.new('Case camera');camdata.type='ORTHO';camdata.ortho_scale=width;cam=bpy.data.objects.new('Case camera',camdata);bpy.context.collection.objects.link(cam);cam.location=target+d*110
 screen_right=up.cross(d).normalized();screen_up=d.cross(screen_right).normalized();cam.rotation_euler=Matrix((screen_right,screen_up,d)).transposed().to_euler();scene.camera=cam
 light('Broad key',target+front*40+up*35-right*25,target,19000,28,(1,.94,.86))
 light('Cool fill',target+front*35+right*36+up*5,target,6500,30,(.83,.92,1))
 light('Edge',target-front*22+up*30,target,14500,24,(1,.96,.90))
 light('Enamel reflection',target+front*31-right*7+up*8,target,1600,4,(1,.98,.95),'RECTANGLE',16)
 scene.render.filepath=str(out/(key+'.png'));bpy.ops.render.render(write_still=True)
 labels={}
 for f in [45,46,47]:
  p=Vector(model['landmarks'][str(f)])
  if mode=='before' and f==46:p.y=2.8
  if mode=='lifted':p.y+=10.5
  q=world_to_camera_view(scene,cam,p);labels[str(f)]=[round(q.x,5),round(1-q.y,5)]
 (out/(key+'.json')).write_text(json.dumps({'modelSha256':model_hash,'labels':labels}))
