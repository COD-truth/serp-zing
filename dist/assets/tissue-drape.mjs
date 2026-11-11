// Bounded refinement of known sample tissue. This does not calculate a clinical fit.
export function drapeBase(parts,gum,direction){
 if(!gum?.attributes?.position)return parts;const grid=new Map(),p=gum.attributes.position;
 for(let i=0;i<p.count;i++){const key=Math.round(p.getX(i))+','+Math.round(p.getZ(i)),y=p.getY(i),old=grid.get(key);if(old===undefined||y*direction>old*direction)grid.set(key,y);}
 for(const part of parts){if(!['base','flexible'].includes(part.role)||part.fdi)continue;const q=part.geometry.attributes.position;
  for(let i=0;i<q.count;i++){const x=Math.round(q.getX(i)),z=Math.round(q.getZ(i));let total=0,weight=0;
   for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){const y=grid.get((x+dx)+','+(z+dz));if(y===undefined)continue;const w=1/(1+dx*dx+dz*dz);total+=y*w;weight+=w;}
   if(!weight)continue;const delta=total/weight-q.getY(i);if(Math.abs(delta)>4)continue;q.setY(i,q.getY(i)+Math.max(-1.4,Math.min(1.4,delta))*.55);
  }q.needsUpdate=true;part.geometry.computeVertexNormals();part.geometry.computeBoundingBox();
 }return parts;
}
