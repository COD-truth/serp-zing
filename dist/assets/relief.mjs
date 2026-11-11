import * as THREE from './three.module.js';

// Local concavity, in model space. This is subtle surface shading, not a
// measurement of disease, a contact test, or a change to the scan geometry.
const cache=new WeakMap();
export function surfaceRelief(g){
 const p=g.attributes.position;if(!g.attributes.normal)g.computeVertexNormals();
 const n=g.attributes.normal,index=g.index,previous=cache.get(g);
 if(previous?.position===p&&previous.normal===n&&previous.index===index&&previous.iVersion===index?.version&&previous.pVersion===p.version&&previous.nVersion===n.version)return previous.values;
 // RMS radius is rotation invariant; axis-aligned bounding boxes are not.
 const center=new THREE.Vector3();for(let i=0;i<p.count;i++){center.x+=p.getX(i);center.y+=p.getY(i);center.z+=p.getZ(i);}center.multiplyScalar(1/Math.max(1,p.count));let radiusSq=0;
 for(let i=0;i<p.count;i++)radiusSq+=(p.getX(i)-center.x)**2+(p.getY(i)-center.y)**2+(p.getZ(i)-center.z)**2;
 const scale=Math.max(.001,3*Math.sqrt(radiusSq/Math.max(1,p.count))),sum=new Float64Array(p.count),count=new Uint32Array(p.count),values=new Float32Array(p.count),epsilon=Math.max(1e-12,scale*scale*1e-12);
 const edge=(a,b)=>{const x=p.getX(b)-p.getX(a),y=p.getY(b)-p.getY(a),z=p.getZ(b)-p.getZ(a),d=x*x+y*y+z*z;if(d<epsilon)return;sum[a]+=2*(x*n.getX(a)+y*n.getY(a)+z*n.getZ(a))/d;count[a]++;};
 const length=index?index.count:p.count;
 for(let i=0;i+2<length;i+=3){const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;edge(a,b);edge(a,c);edge(b,a);edge(b,c);edge(c,a);edge(c,b);}
 for(let i=0;i<p.count;i++)values[i]=THREE.MathUtils.smoothstep(count[i]?sum[i]/count[i]*scale:0,.3,3.5);
 cache.set(g,{position:p,normal:n,index,iVersion:index?.version,pVersion:p.version,nVersion:n.version,values});return values;
}

// A separate UV set keeps the optical gradient independent of imported UVs.
// Cervical areas remain denser; the incisal/occlusal edge is thinner.
export function enamelOpticalUV(g,cervix,direction){
 g.computeBoundingBox();const p=g.attributes.position,tip=direction===1?g.boundingBox.max.y:g.boundingBox.min.y,height=Math.max(.1,direction*(tip-cervix)),uv=new Float32Array(p.count*2);
 for(let i=0;i<p.count;i++){uv[i*2]=.5;uv[i*2+1]=THREE.MathUtils.clamp(direction*(p.getY(i)-cervix)/height,0,1);}
 g.setAttribute('uv1',new THREE.Float32BufferAttribute(uv,2));return g;
}

let opticalMap;
export function enamelOptics(){
 if(opticalMap)return opticalMap;const height=128,data=new Uint8Array(height*2*4);
 for(let y=0;y<height;y++){const t=y/(height-1),edge=THREE.MathUtils.smoothstep(t,.64,1);for(let x=0;x<2;x++){const i=(y*2+x)*4;data[i]=Math.round(255*(.18+.82*edge));data[i+1]=Math.round(255*(1-.76*edge));data[i+2]=0;data[i+3]=255;}}
 opticalMap=new THREE.DataTexture(data,2,height,THREE.RGBAFormat);opticalMap.channel=1;opticalMap.magFilter=opticalMap.minFilter=THREE.LinearFilter;opticalMap.needsUpdate=true;opticalMap.userData.shared=true;return opticalMap;
}
