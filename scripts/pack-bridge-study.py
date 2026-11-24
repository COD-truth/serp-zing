"""Convert the mesh-rendered PNGs to runtime WebP assets. Requires Pillow."""
from pathlib import Path
from PIL import Image
import json,hashlib
root=Path(__file__).resolve().parents[1]
source=root/'tmp/bridge-study-renders'
output=root/'dist/assets/bridge-study'
output.mkdir(exist_ok=True)
digest=hashlib.sha256((output/'model.json.gz').read_bytes()).hexdigest()
marks={}
for path in source.glob('*.png'):
    meta=path.with_suffix('.json')
    if not meta.exists():continue
    info=json.loads(meta.read_text())
    if info['modelSha256']!=digest:continue
    Image.open(path).convert('RGB').save(output/(path.stem+'.webp'),'WEBP',quality=93,method=6)
    marks[path.stem]=info['labels']
(output/'views.json').write_text(json.dumps({'modelSha256':digest,'views':marks},separators=(',',':')))
print(len(marks),'current-model bridge views packaged')
