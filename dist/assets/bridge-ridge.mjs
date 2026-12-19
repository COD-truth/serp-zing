// Visual ridge adaptation for the labelled, measured demonstration scan only.
// A projected lookup intersects the actual triangles, rather than a vertex
// average (which can snap the underside to the wrong side of a curved ridge).
export function ridgeSurface(geometry,direction,bounds){
 const p=geometry.attributes.position,index=geometry.index,grid=new Map(),step=1.5;
 const cell=n=>Math.floor(n/step),limit=bounds&&bounds.map(cell);
 for(let i=0;i<(index?.count??p.count);i+=3){
  const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
  const x=p.getX(a),z=p.getZ(a),y=p.getY(a),dx=p.getX(b)-x,dz=p.getZ(b)-z,ex=p.getX(c)-x,ez=p.getZ(c)-z;
  const area=dx*ez-dz*ex;if(Math.abs(area)<1e-9)continue;
  const fromX=cell(x+Math.min(0,dx,ex)),toX=cell(x+Math.max(0,dx,ex)),fromZ=cell(z+Math.min(0,dz,ez)),toZ=cell(z+Math.max(0,dz,ez));
  if(limit&&(toX<limit[0]||fromX>limit[1]||toZ<limit[2]||fromZ>limit[3]))continue;
  const t=[x,z,y,dx,dz,ex,ez,p.getY(b)-y,p.getY(c)-y,1/area];
  for(let u=fromX;u<=toX;u++)for(let v=fromZ;v<=toZ;v++){
   const key=u+','+v;let list=grid.get(key);if(!list){list=[];grid.set(key,list);}list.push(t);
  }
 }
 return (u,v)=>{
  let top;
  for(const [x,z,y,dx,dz,ex,ez,dy,ey,a] of grid.get(cell(u)+','+cell(v))??[]){
   const rx=u-x,rz=v-z,f=(rx*ez-rz*ex)*a,g=(dx*rz-dz*rx)*a;
   if(f<-1e-6||g<-1e-6||f+g>1.000001)continue;
   const h=y+f*dy+g*ey;if(top===undefined||direction*h>direction*top)top=h;
  }
  return top;
 };
}
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
// Presentation clearance on the known demonstration scan. This is not a
// clinical prescription or a clearance check for an imported patient scan.
// 'hygienic' keeps a cleansable sanitary-pontic gap; 'ridge' (default) is a modified ridge-lap that sits on the tissue.
const CLEARANCE={hygienic:.72,ridge:.06};

function refineBasalMesh(geometry,cervix,direction){
 const p=geometry.attributes.position,idx=geometry.index,positions=Array.from(p.array),tris=[],edges=new Map();
 if(!idx)return;
 const half=(a,b)=>{
  const ai=a*3,bi=b*3,dy1=direction*(positions[ai+1]-cervix),dy2=direction*(positions[bi+1]-cervix);
  if(Math.max(dy1,dy2)>3.15||Math.hypot(positions[ai]-positions[bi],positions[ai+1]-positions[bi+1],positions[ai+2]-positions[bi+2])<.5)return -1;
  const id=Math.min(a,b)+','+Math.max(a,b);if(edges.has(id))return edges.get(id);
  const k=positions.length/3;edges.set(id,k);positions.push(...[0,1,2].map(j=>(positions[ai+j]+positions[bi+j])/2));return k;
 };
 for(let i=0;i<idx.count;i+=3){
  let a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2),ab=half(a,b),bc=half(b,c),ca=half(c,a);
  const n=(ab>=0)+(bc>=0)+(ca>=0);
  if(n===0){tris.push(a,b,c);continue;}
  if(n===3){tris.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca);continue;}
  const rotate=()=>{[a,b,c]=[b,c,a];[ab,bc,ca]=[bc,ca,ab];};
  if(n===1){while(ab<0)rotate();tris.push(a,ab,c,ab,b,c);}
  else {while(ca>=0)rotate();tris.push(ab,b,bc,a,ab,c,ab,bc,c);}
 }
 geometry.setAttribute('position',new p.constructor(positions,3));geometry.setIndex(tris);
}

export function shapePonticRidge(geometry,gum,center,buccal,cervix,direction,fit='ridge'){
 const visualClearance=CLEARANCE[fit]??CLEARANCE.ridge,faceStart=fit==='hygienic'?-1.0:-2.6,faceEnd=fit==='hygienic'?1.1:-.4,buccalEdge=fit==='hygienic'?[4.45,5.55]:[5.5,6.6],neckReach=fit==='hygienic'?[.8,3.1]:[1.6,3.8];
 refineBasalMesh(geometry,cervix,direction);refineBasalMesh(geometry,cervix,direction);
 geometry.computeBoundingBox();const box=geometry.boundingBox,bounds=[box.min.x,box.max.x,box.min.z,box.max.z];
 const tissue=ridgeSurface(gum,direction,bounds),underside=ridgeSurface(geometry,-direction,bounds),p=geometry.attributes.position;
 // Project into the tooth's local arch frame; leave the lingual and proximal
 // embrasures clear. Never move the biting surface or the supporting caps.
 const horizontal=Math.hypot(buccal.x,buccal.z),bx=buccal.x/horizontal,bz=buccal.z/horizontal;
 if(!Number.isFinite(bx)||!Number.isFinite(bz))return geometry;
 const displace=new Float32Array(p.count),safe=new Float32Array(p.count),locked=new Uint8Array(p.count);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),dx=x-center.x,dz=z-center.z,face=dx*bx+dz*bz,across=Math.abs(-dx*bz+dz*bx);
  const contact=smooth(faceStart,faceEnd,face)*(1-smooth(buccalEdge[0],buccalEdge[1],face))*(1-smooth(2.5,4.65,across));
  const cervical=1-smooth(neckReach[0],neckReach[1],direction*(y-cervix));if(contact*cervical<1e-5)continue;
  const ridge=tissue(x,z),base=underside(x,z);if(ridge===undefined||base===undefined)continue;
  const gap=direction*(base-ridge),height=direction*(y-base),relief=visualClearance+.72*(1-contact);
  // Cap each vertex against the actual ridge, independently of smoothing.
  safe[i]=Math.max(0,direction*(y-ridge)-visualClearance);
  displace[i]=Math.max(0,Math.min(3.45,gap-relief))*contact*cervical*(1-smooth(.16,3.1,height));
  locked[i]=1;
 }
 // Relax the displacement over a small surface neighborhood. Scan segmentation
 // can put steep triangles next to a low ridge sample; avoid a serrated edge.
 const neighbors=Array.from({length:p.count},()=>new Set()),idx=geometry.index;
 for(let i=0;i<idx.count;i+=3){const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);neighbors[a].add(b).add(c);neighbors[b].add(a).add(c);neighbors[c].add(a).add(b);}
 let moves=displace,next=new Float32Array(p.count);
 for(let pass=0;pass<8;pass++){
  for(let i=0;i<moves.length;i++){
   if(!locked[i])continue;
   let sum=0,w=0;for(const n of neighbors[i]){const d=Math.hypot(p.getX(i)-p.getX(n),p.getY(i)-p.getY(n),p.getZ(i)-p.getZ(n)),f=1/(.32+d);sum+=moves[n]*f;w+=f;}
   if(w)next[i]=Math.min(safe[i],moves[i]*.38+sum/w*.62);
  }
  [moves,next]=[next,moves===displace?new Float32Array(p.count):moves];
 }
 for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)-direction*moves[i]);
 p.needsUpdate=true;geometry.deleteAttribute('normal');geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();return geometry;
}
