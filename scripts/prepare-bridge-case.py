"""Prepare the licensed Poseidon3D 000099 source subset for the browser.

Usage: python scripts/prepare-bridge-case.py --source-dir <original case folder>
No pickle globals are accepted. Input files remain untouched; source face labels
are preserved one-to-one. Only the separate, explicitly derived pontic is fitted.
"""
import argparse, collections, hashlib, io, json, pickle
from pathlib import Path
import numpy as np

parser=argparse.ArgumentParser();parser.add_argument('--source-dir',type=Path,required=True);parser.add_argument('--output',type=Path,default=Path(__file__).resolve().parents[1]/'dist/assets/bridge-scan.json');args=parser.parse_args()
stl=args.source_dir/'000099_MODEL_mandible.stl'
annotation=args.source_dir/'exported_case_ortho23_000186_REGIONS_FACES_QUADRANT_NUMBERING_before_model_trimming_mandible.pkl'
class NoGlobals(pickle.Unpickler):
 def find_class(self,module,name):raise ValueError('Source annotations must contain no pickle globals')
labels=np.array(NoGlobals(io.BytesIO(annotation.read_bytes())).load(),dtype=np.uint8)
raw=np.array([list(map(float,line.split()[1:])) for line in stl.read_text().splitlines() if line.strip().startswith('vertex ')])
vertices,inverse=np.unique(raw,axis=0,return_inverse=True);faces=inverse.reshape(-1,3)
assert len(faces)==len(labels)==155904
assert 46 not in labels and all(f in labels for f in [45,47,36])
regions={int(f):vertices[np.unique(faces[labels==f])] for f in np.unique(labels)}
means={f:p.mean(0) for f,p in regions.items()}
anterior=(means[31]+means[41])/2;posterior=np.mean([means[f] for f in [36,37,47,48]],0)
left=np.mean([means[f] for f in range(31,38)],0)-np.mean([means[f] for f in [41,42,43,44,45,47,48]],0)
front=anterior-posterior;front/=np.linalg.norm(front);up=np.cross(left,front);up/=np.linalg.norm(up)
if up@(np.mean([means[f] for f in means if f],0)-means[0])<0:up=-up
front-=up*(front@up);front/=np.linalg.norm(front);right=np.cross(up,front);right/=np.linalg.norm(right)
rotation=np.stack([right,up,front]);assert abs(np.linalg.det(rotation)-1)<1e-8
origin=(vertices.min(0)+vertices.max(0))/2;points=(vertices-origin)@rotation.T
landmarks={};order=[48,47,46,45,44,43,42,41,31,32,33,34,35,36,37,38]
centers={f:(points[np.unique(faces[labels==f])].min(0)+points[np.unique(faces[labels==f])].max(0))/2 for f in means if f}
arch_center=np.mean(list(centers.values()),0)
for fdi,center in centers.items():
 p=points[np.unique(faces[labels==fdi])];out=center-arch_center;out[1]=0;out/=np.linalg.norm(out)
 landmarks[str(fdi)]={'center':center.tolist(),'bounds':[p.min(0).tolist(),p.max(0).tolist()],'cervixY':float(np.quantile(p[:,1],.02)),'occlusalDirection':[0,1,0],'buccalDirection':out.tolist(),'faceCount':int((labels==fdi).sum())}

# Contralateral anatomy is distinct from source scan data and is never shown in Before.
donor_ids=np.unique(faces[labels==36]);remap=np.full(len(points),-1,dtype=int);remap[donor_ids]=np.arange(len(donor_ids));template_faces=remap[faces[labels==36]].copy()
template=points[donor_ids].copy();source_center=centers[36];template-=source_center;template[:,0]*=-1;template_faces=template_faces[:,[0,2,1]]
source_out=np.array(landmarks['36']['buccalDirection']);source_out[0]*=-1
target_out=np.array(landmarks['45']['buccalDirection'])+np.array(landmarks['47']['buccalDirection']);target_out[1]=0;target_out/=np.linalg.norm(target_out)
angle=np.arctan2(target_out[0],target_out[2])-np.arctan2(source_out[0],source_out[2]);c,s=np.cos(angle),np.sin(angle)
# Row-vector yaw: transformed outward vector matches the target buccal direction.
yaw=np.array([[c,0,-s],[0,1,0],[s,0,c]]);assert (source_out@yaw)@target_out>.99999;template=template@yaw
target=(centers[45]+centers[47])/2;tangent=centers[45]-centers[47];tangent[1]=0;tangent/=np.linalg.norm(tangent)
tooth45=points[np.unique(faces[labels==45])];tooth47=points[np.unique(faces[labels==47])]
gap_min=(tooth47@tangent).max();gap_max=(tooth45@tangent).min();gap_width=float(gap_max-gap_min)
assert 5<gap_width<14,'The selected scan must contain a visually open single-molar space'
width=np.ptp(template@tangent);fit=float(np.clip((gap_width-.1)/width,.6,1.25))
template+=np.outer(template@tangent,tangent)*(fit-1)
target+=tangent*((gap_min+gap_max)/2-target@tangent)
target_cervix=(landmarks['45']['cervixY']+landmarks['47']['cervixY'])/2
target[1]=target_cervix+(source_center[1]-landmarks['36']['cervixY']);template+=target

# Close the derived pontic's basal boundary; the source scan is untouched.
counts=collections.Counter(tuple(sorted((int(a),int(b)))) for tri in template_faces for a,b in zip(tri,np.roll(tri,-1)))
boundary=[(int(a),int(b)) for tri in template_faces for a,b in zip(tri,np.roll(tri,-1)) if counts[tuple(sorted((int(a),int(b))))]==1]
cap=template[np.unique(np.array(boundary))].mean(0);cap[1]=min(cap[1],target_cervix)-.2
center_id=len(template);template=np.vstack([template,cap]);template_faces=np.vstack([template_faces,np.array([[b,a,center_id] for a,b in boundary])])
assert all(n==2 for n in collections.Counter(tuple(sorted((int(a),int(b)))) for tri in template_faces for a,b in zip(tri,np.roll(tri,-1))).values())
target_center=(template.min(0)+template.max(0))/2
landmarks['46']={'center':target_center.tolist(),'bounds':[template.min(0).tolist(),template.max(0).tolist()],'cervixY':float(target_cervix),'occlusalDirection':[0,1,0],'buccalDirection':target_out.tolist(),'faceCount':0,'derivedReference':36}
def geometry(p,f):return {'positions':np.round(p,4).reshape(-1).tolist(),'indices':f.reshape(-1).tolist()}
data={**geometry(points,faces),'faceLabels':labels.tolist(),'landmarks':landmarks,'bridgeCase':{'arch':'lower','targets':[46],'supports':[47,45],'sourceMissing':[38,46],'description':'Poseidon3D intraoral scan · 46 is absent, bounded by 45 and 47. The source gap is real; the pontic is fitted from the measured opposite molar 36.','templates':{'46':{'sourceTeeth':[36],'method':'Mirrored contralateral crown, yaw-aligned and scaled into the bounded space, with a generated basal cap. Visual preview only; no contact/occlusal design.','geometry':geometry(template,template_faces)}},'gapWidthMm':round(gap_width,4),'ponticWidthScale':round(fit,5)},'metadata':{'displayName':'Poseidon · missing 46','units':'mm','license':'CC BY 4.0','authors':['Tibor Kubik','Michal Spanel'],'sourceUrl':'https://zenodo.org/records/15608906','licenseUrl':'https://creativecommons.org/licenses/by/4.0/','paper':'https://doi.org/10.3390/bioengineering11101014','case':'000099','sourceSTLSha256':hashlib.sha256(stl.read_bytes()).hexdigest(),'sourceAnnotationSha256':hashlib.sha256(annotation.read_bytes()).hexdigest(),'sourceFaces':len(faces),'sourceVertices':len(vertices),'sourceToDisplayRotation':rotation.tolist(),'sourceOrigin':origin.tolist(),'sourceColor':False,'processing':'Exact-coordinate vertex welding, rigid orientation/translation, 0.0001 mm rounding; unchanged face order and author-provided FDI face regions. Source scan has an existing missing46 and38. A separate fitted36-derived pontic is included only as restoration reference. No tooth removed from the source scan.'}}
digest=hashlib.sha256(json.dumps(data,separators=(',',':')).encode()).hexdigest();data['metadata']['sourceCommit']=digest
args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(data,separators=(',',':')))
print(json.dumps({'output':str(args.output),'sourceFaces':len(faces),'vertices':len(vertices),'gapWidthMm':gap_width,'ponticWidthScale':fit,'templateVertices':len(template),'bytes':args.output.stat().st_size,'sourceCommit':digest}))
