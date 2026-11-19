"""Crop baked PNGs and transfer their projection anchors into cropped image coordinates."""
from pathlib import Path
import json, sys
from PIL import Image
src,dest=map(Path,sys.argv[1:3]);dest.mkdir(parents=True,exist_ok=True)
meta=json.loads((src/'projected.json').read_text())
for key,m in meta.items():
    img=Image.open(src/f'{key}.png').convert('RGBA'); b=img.getchannel('A').point(lambda x: 255 if x>7 else 0).getbbox()
    if b is None: raise RuntimeError(f'empty render: {key}')
    x0,y0,x1,y1=(max(0,b[0]-4),max(0,b[1]-4),min(img.width,b[2]+4),min(img.height,b[3]+4))
    img=img.crop((x0,y0,x1,y1));img.save(dest/f'{key}.webp',quality=90,method=6)
    m.update(w=img.width,h=img.height)
    for mark in m['marks']:
        for k,(x,y) in mark.items(): mark[k]=[round(x-x0,2),round(y-y0,2)]
    if key.endswith('-front') and key.startswith(('crown','veneer')):
        # A scan landmark can be beyond the segmented tooth surface. A photo
        # needs the visible cervical edge, not the invisible landmark plane.
        mark=m['marks'][0];alpha=img.getchannel('A');x=int(max(0,min(img.width-1,mark['neck'][0])))
        columns=range(max(0,x-5),min(img.width,x+6));edge=[]
        for xx in columns:
            ys=[yy for yy in range(img.height-1,-1,-1) if alpha.getpixel((xx,yy))>=180]
            if ys: edge.append(ys[0])
        mark['neck']=[x,max(0,(sorted(edge)[len(edge)//2] if edge else img.height-5)-2)]
(dest/'meta.mjs').write_text('// Generated from the attributed photo preview meshes.\nexport const PHOTO_MESH_META='+json.dumps(meta,separators=(',',':'))+';\n')
