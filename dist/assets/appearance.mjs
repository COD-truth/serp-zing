import * as THREE from './three.module.js';
import {surfaceRelief,enamelOpticalUV,enamelOptics} from './relief.mjs';
export const ENAMEL_FINISH={roughness:.23,clearcoat:.78,clearcoatRoughness:.105,transmission:.065,thickness:.8};
const maps=new Map();
const noise=(x,y,s)=>{const n=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453;return n-Math.floor(n);};
function coherent(x,y,s){const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,f=u*u*(3-2*u),g=v*v*(3-2*v);return THREE.MathUtils.lerp(THREE.MathUtils.lerp(noise(a,b,s),noise(a+1,b,s),f),THREE.MathUtils.lerp(noise(a,b+1,s),noise(a+1,b+1,s),f),g);}
export function surfaceMaps(kind='enamel'){
 if(maps.has(kind))return maps.get(kind);const size=256,bump=new Uint8Array(size*size*4),rough=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,n=coherent(x/9,y/9,3),fine=coherent(x/2,y/2,9),bands=Math.sin(y*.17+coherent(x/35,y/35,2)*2),tissue=kind==='tissue',metal=kind==='metal';
  const h=metal?128+Math.sin(y*1.9+n)*10:tissue?118+n*27+fine*8:124+n*8+bands*2+fine*3,r=metal?205+fine*20:tissue?178+n*45:170+n*35+bands*6;
  for(let k=0;k<3;k++){bump[i+k]=Math.round(h);rough[i+k]=Math.round(r);}bump[i+3]=rough[i+3]=255;
 }
 const texture=data=>{const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;t.userData.shared=true;return t;};
 const result={bump:texture(bump),roughness:texture(rough)};maps.set(kind,result);return result;
}
export function surfaceUV(g){
 if(g.attributes.uv)return g;g.computeBoundingBox();const b=g.boundingBox,p=g.attributes.position,uv=new Float32Array(p.count*2),w=Math.max(1,b.max.x-b.min.x),h=Math.max(1,b.max.y-b.min.y);
 for(let i=0;i<p.count;i++){uv[i*2]=(p.getX(i)-b.min.x)/w;uv[i*2+1]=(p.getY(i)-b.min.y)/h;}g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));return g;
}
export function enamelColorAt(base,t){const c=base.clone();c.lerp(new THREE.Color(0xc29b61),Math.pow(1-t,2)*.23);c.lerp(new THREE.Color(0xc4cdd1),THREE.MathUtils.smoothstep(t,.64,1)*.23);return c;}
export function enamelColors(g,base,cervix,direction){
 g.computeBoundingBox();const p=g.attributes.position,b=g.boundingBox,tip=direction===1?b.max.y:b.min.y,height=Math.max(.1,direction*(tip-cervix)),width=Math.max(.1,b.max.x-b.min.x),depth=Math.max(.1,b.max.z-b.min.z),colors=new Float32Array(p.count*3),relief=surfaceRelief(g);
 for(let i=0;i<p.count;i++){const t=THREE.MathUtils.clamp(direction*(p.getY(i)-cervix)/height,0,1),c=enamelColorAt(base,t),variation=1+(coherent((p.getX(i)-b.min.x)/width*5,(p.getZ(i)-b.min.z)/depth*5,2)-.5)*.018;c.multiplyScalar(variation*(1-relief[i]*.075));colors.set([c.r,c.g,c.b],i*3);}return colors;
}
export function paintEnamel(g,base,cervix,direction){surfaceUV(g);enamelOpticalUV(g,cervix,direction);g.setAttribute('color',new THREE.Float32BufferAttribute(enamelColors(g,base,cervix,direction),3));return g;}
export function paintTissue(g){
 surfaceUV(g);const p=g.attributes.position,c=new Float32Array(p.count*3),relief=surfaceRelief(g);
 for(let i=0;i<p.count;i++){const n=coherent(p.getX(i)*.55,p.getZ(i)*.55,5),m=coherent(p.getZ(i)*2,p.getY(i)*2,12),shade=1-relief[i]*.045;c.set([(.91+n*.085)*shade,(.85+n*.12+m*.018)*shade,(.86+n*.11)*shade],i*3);}
 g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g;
}
export function enamelMaterial(settings={}){const m=surfaceMaps(),optical=enamelOptics();return new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,...ENAMEL_FINISH,envMapIntensity:.85,transmission:.065,transmissionMap:optical,thicknessMap:optical,thickness:.8,attenuationColor:0xffdfb1,attenuationDistance:6,ior:1.52,specularIntensity:.82,metalness:0,bumpMap:m.bump,roughnessMap:m.roughness,bumpScale:.009,side:THREE.DoubleSide,...settings});}
export function tissueMaterial(color,flexible=false){const m=surfaceMaps('tissue');return new THREE.MeshPhysicalMaterial({color,vertexColors:true,roughness:flexible?.3:.4,envMapIntensity:.4,clearcoat:.62,clearcoatRoughness:.2,transmission:flexible?.13:.055,thickness:flexible?1.2:2.2,attenuationColor:0xb75b65,attenuationDistance:3,ior:1.38,bumpMap:m.bump,roughnessMap:m.roughness,bumpScale:.035,side:THREE.DoubleSide});}
export function applianceMaterial(color,flexible=false){const material=tissueMaterial(color,flexible);material.userData.appliance=true;material.userData.flexible=flexible;material.bumpScale=flexible?.014:.008;material.transmission=flexible?.16:.08;material.ior=1.49;material.envMapIntensity=.65;return tissueFinish(material,.35);}
export function tissueFinish(material,gloss){const value=THREE.MathUtils.clamp(Number(gloss)||0,0,1),appliance=material.userData.appliance,flexible=material.userData.flexible;material.roughness=appliance?(flexible?.35:.31)-value*.15:.42-value*.26;material.clearcoat=(appliance?.48:.3)+value*.5;material.clearcoatRoughness=appliance?.13:.2;return material;}
export function metalMaterial(titanium=false){const m=surfaceMaps('metal');return new THREE.MeshPhysicalMaterial({color:titanium?0xa9adb2:0xb2bec8,metalness:titanium?.83:.88,roughness:titanium?.36:.25,roughnessMap:m.roughness,bumpMap:m.bump,bumpScale:.004,envMapIntensity:1.1,clearcoat:.12,side:THREE.DoubleSide});}
export function paintRepair(g,reference,profile,enamel,patch){surfaceUV(g);enamelOpticalUV(g,profile.cervix,profile.direction);const a=enamelColors(reference,enamel,profile.cervix,profile.direction),b=enamelColors(g,patch,profile.cervix,profile.direction),w=g.attributes.repairWeight,c=new Float32Array(a.length);for(let i=0;i<w.count;i++)for(let k=0;k<3;k++)c[i*3+k]=a[i*3+k]+(b[i*3+k]-a[i*3+k])*w.getX(i);g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g;}
