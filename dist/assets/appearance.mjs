import * as THREE from './three.module.js';
import {surfaceRelief,enamelOpticalUV,enamelOptics} from './relief.mjs';
export const ENAMEL_FINISH={roughness:.23,clearcoat:.78,clearcoatRoughness:.105,transmission:.065,thickness:.8};
const maps=new Map();
const noise=(x,y,s)=>{const n=Math.sin(x*127.1+y*311.7+s*74.7)*43758.5453;return n-Math.floor(n);};
function coherent(x,y,s){const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b,f=u*u*(3-2*u),g=v*v*(3-2*v);return THREE.MathUtils.lerp(THREE.MathUtils.lerp(noise(a,b,s),noise(a+1,b,s),f),THREE.MathUtils.lerp(noise(a,b+1,s),noise(a+1,b+1,s),f),g);}
export function surfaceMaps(kind='enamel'){
 if(maps.has(kind))return maps.get(kind);const size=256,bump=new Uint8Array(size*size*4),rough=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,n=coherent(x/9,y/9,3),fine=coherent(x/2,y/2,9),tissue=kind==='tissue',metal=kind==='metal';
  // Enamel: perikymata (fine horizontal growth lines that break up), slow vertical developmental grooves and a stippled micro-surface.
  const wob=coherent(x/28,y/28,2),lines=Math.sin(y*.36+wob*3.2),breakup=.35+.65*coherent(x/22,y/5,4),perikymata=lines*breakup,groove=Math.sin(x*.0736+wob*2.4),stipple=coherent(x/1.4,y/1.4,17);
  const h=metal?128+Math.sin(y*1.9+n)*10:tissue?118+n*27+fine*8:121+n*7+perikymata*7.5+groove*2.6+fine*3+stipple*2.5,
        r=metal?205+fine*20:tissue?178+n*45:158+n*42+(1-breakup)*10-perikymata*14+stipple*10;
  for(let k=0;k<3;k++){bump[i+k]=Math.max(0,Math.min(255,Math.round(h)));rough[i+k]=Math.max(0,Math.min(255,Math.round(r)));}bump[i+3]=rough[i+3]=255;
 }
 const texture=data=>{const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;t.userData.shared=true;return t;};
 const result={bump:texture(bump),roughness:texture(rough)};maps.set(kind,result);return result;
}
export function surfaceUV(g){
 if(g.attributes.uv)return g;g.computeBoundingBox();const b=g.boundingBox,p=g.attributes.position,uv=new Float32Array(p.count*2),w=Math.max(1,b.max.x-b.min.x),h=Math.max(1,b.max.y-b.min.y);
 for(let i=0;i<p.count;i++){uv[i*2]=(p.getX(i)-b.min.x)/w;uv[i*2+1]=(p.getY(i)-b.min.y)/h;}g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));return g;
}
export function enamelColorAt(base,t){const c=base.clone();c.lerp(new THREE.Color(0xc29b61),Math.pow(1-t,2)*.23);c.lerp(new THREE.Color(0xc4cdd1),THREE.MathUtils.smoothstep(t,.64,1)*.23);return c;}
// Translation-invariant 3D value noise (positions are taken relative to the crown's own bounding box).
const hash3=(x,y,z,s)=>{const n=Math.sin(x*127.1+y*311.7+z*191.3+s*74.7)*43758.5453;return n-Math.floor(n);};
function noise3(x,y,z,s){const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z),u=x-a,v=y-b,w=z-c,f=u*u*(3-2*u),g=v*v*(3-2*v),h=w*w*(3-2*w),L=THREE.MathUtils.lerp;
 return L(L(L(hash3(a,b,c,s),hash3(a+1,b,c,s),f),L(hash3(a,b+1,c,s),hash3(a+1,b+1,c,s),f),g),L(L(hash3(a,b,c+1,s),hash3(a+1,b,c+1,s),f),L(hash3(a,b+1,c+1,s),hash3(a+1,b+1,c+1,s),f),g),h);}
const TONE={dentin:new THREE.Color(0xd2a460),dentinLight:new THREE.Color(0xe6cb91),cervix:new THREE.Color(0xa9793f),translucent:new THREE.Color(0x9fb0ba),stain:new THREE.Color(0x76502c),white:new THREE.Color(0xf4f1e8),yellow:new THREE.Color(0xd9bd80),grey:new THREE.Color(0xbfc2bd)};
export function enamelColors(g,base,cervix,direction){
 g.computeBoundingBox();const p=g.attributes.position,b=g.boundingBox,tip=direction===1?b.max.y:b.min.y,height=Math.max(.1,direction*(tip-cervix)),width=Math.max(.1,b.max.x-b.min.x),depth=Math.max(.1,b.max.z-b.min.z),size=Math.max(width,depth,height),colors=new Float32Array(p.count*3),relief=surfaceRelief(g),cx=(b.max.x+b.min.x)/2,cz=(b.max.z+b.min.z)/2,sm=THREE.MathUtils.smoothstep,cl=THREE.MathUtils.clamp,c=new THREE.Color();
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),t=cl(direction*(y-cervix)/height,0,1),
   r=cl(Math.hypot((x-cx)/(width/2),(z-cz)/(depth/2))/1.15,0,1),          // 0 = thick core, 1 = thin periphery
   x01=(x-b.min.x)/width,ox=(x-b.min.x)/size*6,oy=(y-b.min.y)/size*6,oz=(z-b.min.z)/size*6,
   n1=noise3(ox*.55,oy*.55,oz*.55,5),n2=noise3(ox*2.1,oy*2.1,oz*2.1,8),n3=noise3(ox*1.3,oy*1.3,oz*1.3,13);
  c.copy(enamelColorAt(base,t));
  // Dentin showing through the enamel: strongest in the body toward the neck, weakest at the thin edge and periphery.
  const core=1-sm(r,.3,1),body=sm(t,.02,.2)*(1-sm(t,.5,.92));
  c.lerp(TONE.dentin,(body*.34+.05)*(.4+.6*core));
  c.lerp(TONE.cervix,Math.pow(1-t,3.2)*.3);
  // Mamelon-like developmental lobes in the incisal third.
  const lobeBand=sm(t,.4,.78)*(1-sm(t,.9,1)),lobe=.5+.5*Math.cos(x01*Math.PI*6+n1*1.6);c.lerp(TONE.dentinLight,lobe*lobeBand*.16*(.5+.5*core));
  // Thin, translucent enamel: grey-blue incisal edge and proximal rim, slightly darker (the dark oral cavity shows through).
  const edge=sm(t,.6,1),thin=cl(edge*.4+sm(r,.58,1)*.2*(.35+edge),0,.5);c.lerp(TONE.translucent,thin);c.multiplyScalar(1-edge*.075);
  // Fissures, pits and contact areas: dark warm stain, not just shadow.
  const rv=sm(relief[i],.42,.95);c.lerp(TONE.stain,rv*.15);c.multiplyScalar(1-rv*.09);
  // Micro variation: hue drift, faint white-spot opacities, value jitter.
  c.lerp(n1>.5?TONE.yellow:TONE.grey,Math.abs(n1-.5)*.2);c.lerp(TONE.white,sm(n3,.74,.94)*.1*(1-edge*.5));c.multiplyScalar(1+(n2-.5)*.07);
  colors[i*3]=cl(c.r,0,1);colors[i*3+1]=cl(c.g,0,1);colors[i*3+2]=cl(c.b,0,1);
 }return colors;
}
export function paintEnamel(g,base,cervix,direction){surfaceUV(g);enamelOpticalUV(g,cervix,direction);g.setAttribute('color',new THREE.Float32BufferAttribute(enamelColors(g,base,cervix,direction),3));return g;}
export function paintTissue(g){
 surfaceUV(g);const p=g.attributes.position,c=new Float32Array(p.count*3),relief=surfaceRelief(g);
 for(let i=0;i<p.count;i++){const n=coherent(p.getX(i)*.55,p.getZ(i)*.55,5),m=coherent(p.getZ(i)*2,p.getY(i)*2,12),shade=1-relief[i]*.045;c.set([(.91+n*.085)*shade,(.85+n*.12+m*.018)*shade,(.86+n*.11)*shade],i*3);}
 g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g;
}
export function enamelMaterial(settings={}){const m=surfaceMaps(),optical=enamelOptics();return new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,...ENAMEL_FINISH,envMapIntensity:.95,transmission:.085,transmissionMap:optical,thicknessMap:optical,thickness:.8,attenuationColor:0xffd7a3,attenuationDistance:5,ior:1.52,specularIntensity:.9,metalness:0,sheen:.28,sheenRoughness:.55,sheenColor:new THREE.Color(0xdde9ff),bumpMap:m.bump,roughnessMap:m.roughness,bumpScale:.016,side:THREE.DoubleSide,...settings});}
export function tissueMaterial(color,flexible=false){const m=surfaceMaps('tissue');return new THREE.MeshPhysicalMaterial({color,vertexColors:true,roughness:flexible?.3:.4,envMapIntensity:.4,clearcoat:.62,clearcoatRoughness:.2,transmission:flexible?.13:.055,thickness:flexible?1.2:2.2,attenuationColor:0xb75b65,attenuationDistance:3,ior:1.38,bumpMap:m.bump,roughnessMap:m.roughness,bumpScale:.035,side:THREE.DoubleSide});}
export function applianceMaterial(color,flexible=false){const material=tissueMaterial(color,flexible);material.userData.appliance=true;material.userData.flexible=flexible;material.bumpScale=flexible?.014:.008;material.transmission=flexible?.16:.08;material.ior=1.49;material.envMapIntensity=.65;return tissueFinish(material,.35);}
export function tissueFinish(material,gloss){const value=THREE.MathUtils.clamp(Number(gloss)||0,0,1),appliance=material.userData.appliance,flexible=material.userData.flexible;material.roughness=appliance?(flexible?.35:.31)-value*.15:.42-value*.26;material.clearcoat=(appliance?.48:.3)+value*.5;material.clearcoatRoughness=appliance?.13:.2;return material;}
export function metalMaterial(titanium=false){const m=surfaceMaps('metal');return new THREE.MeshPhysicalMaterial({color:titanium?0xa9adb2:0xb2bec8,metalness:titanium?.83:.88,roughness:titanium?.36:.25,roughnessMap:m.roughness,bumpMap:m.bump,bumpScale:.004,envMapIntensity:1.1,clearcoat:.12,side:THREE.DoubleSide});}
export function paintRepair(g,reference,profile,enamel,patch){surfaceUV(g);enamelOpticalUV(g,profile.cervix,profile.direction);const a=enamelColors(reference,enamel,profile.cervix,profile.direction),b=enamelColors(g,patch,profile.cervix,profile.direction),w=g.attributes.repairWeight,c=new Float32Array(a.length);for(let i=0;i<w.count;i++)for(let k=0;k<3;k++)c[i*3+k]=a[i*3+k]+(b[i*3+k]-a[i*3+k])*w.getX(i);g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g;}
