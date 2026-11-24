"""Render the same teaching meshes used by the interactive case. Blender 4+."""
from pathlib import Path
import json,sys,math,gzip,hashlib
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
 m=bpy.data.materials.new(name);m.use_nodes=True;nodes=m.node_tree.nodes;link=m.node_tree.links.new;n=nodes.get('Principled BSDF')
 tissue=kind=='tissue';dentin=kind=='dentin'
 n.inputs['Roughness'].default_value=.37 if tissue else .32 if dentin else .25
 n.inputs['IOR'].default_value=1.39 if tissue else 1.52;n.inputs['Coat Weight'].default_value=.33 if tissue else .52
 n.inputs['Coat Roughness'].default_value=.22 if tissue else .14
 n.inputs['Subsurface Weight'].default_value=.23 if tissue else .12
 n.inputs['Subsurface Scale'].default_value=.28 if tissue else .18
 n.inputs['Subsurface Radius'].default_value=(1,.38,.22) if tissue else (1,.7,.4)
 n.inputs['Transmission Weight'].default_value=.025 if tissue else .065
 tex=nodes.new('ShaderNodeTexCoord');sep=nodes.new('ShaderNodeSeparateXYZ');link(tex.outputs['Generated'],sep.inputs[0])
 noise=nodes.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=1.4 if tissue else 2.6;noise.inputs['Detail'].default_value=2.7;link(tex.outputs['Object'],noise.inputs['Vector'])
 ramp=nodes.new('ShaderNodeValToRGB');r=ramp.color_ramp
 if tissue:
  r.elements[0].position=.15;r.elements[0].color=(.34,.13,.125,1);r.elements[1].position=.85;r.elements[1].color=(.43,.18,.17,1)
  link(noise.outputs['Fac'],ramp.inputs[0])
 else:
  tones={'A2':[(.52,.38,.22,1),(.72,.62,.46,1),(.77,.73,.61,1)],'A1':[(.59,.47,.31,1),(.80,.73,.59,1),(.83,.81,.72,1)],'B1':[(.65,.56,.42,1),(.83,.79,.69,1),(.85,.85,.79,1)]}[shade]
  if dentin:tones=[(.43,.29,.13,1),(.61,.47,.25,1),(.65,.52,.31,1)]
  r.elements[0].position=0;r.elements[0].color=tones[0];r.elements[1].position=1;r.elements[1].color=tones[2];r.elements.new(.66).color=tones[1]
  link(sep.outputs['Y'],ramp.inputs[0])
 link(ramp.outputs['Color'],n.inputs['Base Color'])
 micro=nodes.new('ShaderNodeTexNoise');micro.inputs['Scale'].default_value=9 if tissue else 12;micro.inputs['Detail'].default_value=2;link(tex.outputs['Object'],micro.inputs['Vector'])
 bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.13 if tissue else .08;bump.inputs['Distance'].default_value=.025 if tissue else .009;link(micro.outputs['Fac'],bump.inputs['Height']);link(bump.outputs['Normal'],n.inputs['Normal'])
 return m

for key in selected:
 mode,view,shade=key.split('-');bpy.ops.wm.read_factory_settings(use_empty=True)
 scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=96 if key=='after-hero-A2' else 64;scene.cycles.use_denoising=False;scene.cycles.max_bounces=7
 scene.render.resolution_x=1280;scene.render.resolution_y=960;scene.render.resolution_percentage=100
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
