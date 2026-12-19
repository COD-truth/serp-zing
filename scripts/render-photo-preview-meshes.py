"""Bake reusable photo-model sprites. Run with Blender 4+ in background mode."""
from pathlib import Path
import json, sys
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

source,dest,*only=sys.argv[sys.argv.index('--')+1:]

def load_bridge_material():
    """Reuse the layered enamel/gingiva shader from the bridge study renderer so the gallery and the photo mock-up match."""
    lines=(Path(__file__).resolve().parent/'render-bridge-study.py').read_text().split('\n')
    a=next(i for i,l in enumerate(lines) if l.startswith('def material('))
    b=next(i for i,l in enumerate(lines) if i>a and l and not l.startswith((' ','\t')))
    code='\n'.join(lines[a:b])
    hook="link(tex.outputs['Generated'],sep.inputs[0])"
    assert hook in code
    # upper-arch crowns are mirrored: invert the height ramp so the neck stays warm and the edge stays translucent
    code=code.replace("sep.outputs['Y']","YSRC").replace(hook,hook+"\n YSRC=sep.outputs['Y']\n if UPPER:\n  flip=nodes.new('ShaderNodeMath');flip.operation='SUBTRACT';flip.inputs[0].default_value=1;link(sep.outputs['Y'],flip.inputs[1]);YSRC=flip.outputs[0]",1)
    code=code.replace("link(YSRC,flip.inputs[1])","link(sep.outputs['Y'],flip.inputs[1])")
    # sprite-scale tuning: finer, more irregular growth lines and a gentler bump so photos do not show venetian-blind stripes
    code=code.replace("wave.inputs['Scale'].default_value=34","wave.inputs['Scale'].default_value=58").replace("wave.inputs['Distortion'].default_value=3.2","wave.inputs['Distortion'].default_value=6.5").replace("bstr,bdist=.26,.02","bstr,bdist=.12,.02").replace("hm.inputs['Factor'].default_value=.55","hm.inputs['Factor'].default_value=.78")
    code=code.replace("def material(name,kind,shade='A2'):","def bridge_material(name,kind,UPPER=False,shade='A2'):",1)
    ns={'bpy':bpy,'math':__import__('math'),'Vector':Vector,'Matrix':Matrix}
    exec(code,ns);return ns['bridge_material']
bridge_material=load_bridge_material()
out = Path(dest); out.mkdir(parents=True, exist_ok=True)
models=json.loads(Path(source).read_text()); project=out/'projected.json';metas=json.loads(project.read_text()) if only and project.exists() else {}
size = 512

def material(name, tone, rough, metal, coat, sss=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes.get('Principled BSDF')
    for k,v in {'Base Color':(*tone,1),'Metallic':metal,'Roughness':rough,'Coat Weight':coat,'Coat Roughness':.17,'Subsurface Weight':sss,'Subsurface Scale':.09}.items(): n.inputs[k].default_value=v
    return m

def lamp(position,target,power,size,color,height=None):
    data=bpy.data.lights.new('Softbox','AREA');data.energy=power;data.shape='RECTANGLE' if height else 'DISK';data.size=size;data.color=color
    if height: data.size_y=height
    ob=bpy.data.objects.new('Softbox',data);bpy.context.collection.objects.link(ob);ob.location=position;ob.rotation_euler=(target-ob.location).to_track_quat('-Z','Y').to_euler()

def ceramic(arch):
    return bridge_material('Layered enamel','tooth',arch=='upper')

def ceramic_old(arch):
    m=material('Layered enamel',(.75,.56,.34),.24,0,.64,.19)
    nt=m.node_tree;n=nt.nodes.get('Principled BSDF');nodes=nt.nodes;link=nt.links.new
    tex=nodes.new('ShaderNodeTexCoord');axis=nodes.new('ShaderNodeSeparateXYZ');link(tex.outputs['Generated'],axis.inputs[0])
    y=axis.outputs['Y']
    if arch=='upper':
        flip=nodes.new('ShaderNodeMath');flip.operation='SUBTRACT';flip.inputs[0].default_value=1;link(y,flip.inputs[1]);y=flip.outputs[0]
    tint=nodes.new('ShaderNodeValToRGB');r=tint.color_ramp;r.interpolation='EASE'
    r.elements.remove(r.elements[1]);r.elements[0].position=0;r.elements[0].color=(.48,.265,.128,1)
    for pos,tone in [(.25,(.65,.43,.245,1)),(.61,(.79,.64,.43,1)),(.86,(.71,.64,.50,1)),(1,(.47,.495,.46,1))]: r.elements.new(pos).color=tone
    link(y,tint.inputs[0]);dent=nodes.new('ShaderNodeTexNoise');dent.inputs['Scale'].default_value=1.12;dent.inputs['Detail'].default_value=3.1;link(tex.outputs['Object'],dent.inputs['Vector'])
    clouds=nodes.new('ShaderNodeMapRange');clouds.inputs['To Min'].default_value=.81;clouds.inputs['To Max'].default_value=1.12;link(dent.outputs['Fac'],clouds.inputs['Value'])
    multiply=nodes.new('ShaderNodeMixRGB');multiply.blend_type='MULTIPLY';multiply.inputs[0].default_value=1;link(tint.outputs[0],multiply.inputs[1]);link(clouds.outputs[0],multiply.inputs[2]);link(multiply.outputs[0],n.inputs['Base Color'])
    shine=nodes.new('ShaderNodeMapRange');shine.inputs['To Min'].default_value=.16;shine.inputs['To Max'].default_value=.31;link(dent.outputs['Fac'],shine.inputs['Value']);link(shine.outputs[0],n.inputs['Roughness'])
    micro=nodes.new('ShaderNodeTexNoise');micro.inputs['Scale'].default_value=7.3;micro.inputs['Detail'].default_value=2;link(tex.outputs['Object'],micro.inputs['Vector'])
    bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.16;bump.inputs['Distance'].default_value=.035;link(micro.outputs['Fac'],bump.inputs['Height']);link(bump.outputs[0],n.inputs['Normal']);link(bump.outputs[0],n.inputs['Coat Normal'])
    translucent=nodes.new('ShaderNodeMapRange');translucent.inputs['From Min'].default_value=.59;translucent.inputs['From Max'].default_value=1;translucent.inputs['To Min'].default_value=.018;translucent.inputs['To Max'].default_value=.15;link(y,translucent.inputs['Value']);link(translucent.outputs[0],n.inputs['Transmission Weight'])
    n.inputs['Coat Roughness'].default_value=.11;n.inputs['IOR'].default_value=1.52;n.inputs['Subsurface Scale'].default_value=.28
    return m

for key, model in models.items():
    if only and key not in only: continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene; scene.render.engine='CYCLES'; scene.cycles.samples=int(__import__('os').environ.get('SAMPLES','72')); scene.cycles.use_denoising=True; scene.cycles.denoiser='OPENIMAGEDENOISE'; scene.cycles.max_bounces=6
    scene.render.resolution_x=size;scene.render.resolution_y=size;scene.render.resolution_percentage=100
    scene.render.film_transparent=True;scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
    scene.view_settings.view_transform='AgX';scene.world=bpy.data.worlds.new('Studio');scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.48,.46,.43,1);scene.world.node_tree.nodes['Background'].inputs[1].default_value=.24
    enamel=ceramic(model['arch'])
    gum=material('Acrylic',(.47,.155,.19),.30,0,.32,.05)
    flexible=material('Flexible',(.52,.20,.25),.27,0,.37,.10)
    metal=material('Metal',(.62,.67,.72),.22,.86,.20)
    tissue=bridge_material('Gingiva','tissue')
    colors={'tissue':tissue,'tooth':enamel,'retainer':enamel,'connector':bridge_material('Connector body','dentin',False),'metal':metal,'base':gum,'flexible':flexible}
    pts=[]; marks=[{role:Vector(p) for role,p in m.items()} for m in model['marks']]
    for i,p in enumerate(model['parts']):
        v=[Vector(p['positions'][j:j+3]) for j in range(0,len(p['positions']),3)];pts+=v
        polys=[p['indices'][j:j+3] for j in range(0,len(p['indices']),3)]
        data=bpy.data.meshes.new(p['role']);data.from_pydata(v,[],polys);data.update();obj=bpy.data.objects.new(p['role'],data);bpy.context.collection.objects.link(obj);obj.data.materials.append(colors[p['role']]);data.polygons.foreach_set('use_smooth',[True]*len(polys))
        if p['role'] in ('tooth','retainer') and (key.startswith(('crown','bridge'))):
            relax=obj.modifiers.new('Polished ceramic contour','SMOOTH');relax.factor=.66;relax.iterations=6
    camdata=bpy.data.cameras.new('Orthographic');camdata.type='ORTHO';cam=bpy.data.objects.new('Orthographic',camdata);bpy.context.collection.objects.link(cam);scene.camera=cam
    forward=Vector(model['front']).normalized(); up=Vector((0,1,0)); side=up.cross(forward).normalized()
    if model['arch']=='upper': up=-up; side=-side
    center=sum((m['center'] for m in marks),Vector())/len(marks)
    lamp(center+forward*42+up*24-side*24,center,37000,32,(1,.92,.84));lamp(center+forward*45+side*40,center,9500,28,(.85,.93,1));lamp(center-forward*23+up*42,center,26000,25,(1,.97,.92))
    lamp(center+forward*35+up*5-side*8,center,4300,5,(1,.975,.94),18)
    if model.get('detail',{}).get('fill'):
        lamp(center+forward*49-up*19+side*8,center-up*5,18500,32,(.90,.95,1),16)
    for view in (['front'] if model.get('detail') else ['front','top']):
        angle=(.07 if key=='crown-anterior' else .23 if key.startswith(('crown','partial','flexible')) else .13) if view=='front' else 2.4
        if model.get('detail'):angle=model['detail']['pitch']
        d=(forward+up*angle).normalized(); right=side; screen_up=d.cross(right).normalized()
        xs=[p.dot(right) for p in pts];ys=[p.dot(screen_up) for p in pts]
        cx=(min(xs)+max(xs))/2;cy=(min(ys)+max(ys))/2; target=right*cx+screen_up*cy+d*center.dot(d)
        cam.location=target+d*120;cam.rotation_euler=Matrix((right,screen_up,d)).transposed().to_euler();camdata.ortho_scale=max(max(xs)-min(xs),max(ys)-min(ys))*1.14
        if model.get('detail'):
            detail=model['detail'];cam.location=Vector(detail['target'])+d*120;camdata.ortho_scale=detail['width']
            scene.render.resolution_y=400
        bpy.context.view_layer.update()
        def coords(p):
            v=world_to_camera_view(scene,cam,p);return [round(v.x*size,2),round((1-v.y)*size,2)]
        metas[f'{key}-{view}']={'marks':[{role:coords(p) for role,p in m.items()} for m in marks]}
        scene.render.filepath=str(out/f'{key}-{view}.png');bpy.ops.render.render(write_still=True)
    project.write_text(json.dumps(metas))
