"""Render original mesh geometry for lightweight gallery thumbnails (no WebGL)."""
import json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

assets=Path(__file__).resolve().parents[1]/'dist'/'assets'
for name in ('upper','lower','bridge'):
    data=json.loads((assets/f'{name}-scan.json').read_text())
    v=np.array(data['positions']).reshape(-1,3)
    faces=np.array(data['indices']).reshape(-1,3)
    labels=np.array(data['faceLabels'])
    camera=np.array([.12,-.76 if name=='upper' else .78,.63]);camera/=np.linalg.norm(camera)
    right=np.cross([0,1,0],camera);right/=np.linalg.norm(right)
    up=np.cross(camera,right)
    pv=np.column_stack([v@right,-v@up]);depth=v@camera
    lo=pv.min(0);hi=pv.max(0);W,H=900,550
    scale=min((W-125)/(hi[0]-lo[0]),(H-95)/(hi[1]-lo[1]));pv=(pv-(lo+hi)/2)*scale+[W/2,H/2]
    order=np.argsort(depth[faces].mean(1));a,b,c=[v[faces[:,i]] for i in range(3)]
    normal=np.cross(b-a,c-a);normal/=np.maximum(np.linalg.norm(normal,axis=1)[:,None],1e-12)
    normal*=np.where(normal@camera>=0,1,-1)[:,None]
    light=camera*.66+up*.55-right*.39;light/=np.linalg.norm(light)
    intensity=.56+.44*np.maximum(0,normal@light)
    colors=np.where((labels!=0)[:,None],np.array([247,235,212]),np.array([190,120,127]))
    colors=(colors*intensity[:,None]).clip(0,255).astype(int)
    xx,yy=np.meshgrid(np.arange(W),np.arange(H));vignette=np.clip(1-np.hypot((xx-W*.46)/W,(yy-H*.38)/H),0,1)
    bg=np.stack([12+20*vignette,28+32*vignette,41+32*vignette],axis=2).astype(np.uint8)
    image=Image.fromarray(bg);draw=ImageDraw.Draw(image)
    for i in order:
        draw.polygon([tuple(x) for x in pv[faces[i]]],fill=tuple(colors[i]))
    image.save(assets/f'model-{name}.webp',quality=88,method=6)
    print(name,len(faces))
