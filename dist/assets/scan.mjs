import * as THREE from './three.module.js';
import {STLLoader} from './vendor/loaders/STLLoader.js';
import {PLYLoader} from './vendor/loaders/PLYLoader.js';
import {OBJLoader} from './vendor/loaders/OBJLoader.js';
import {MTLLoader} from './vendor/loaders/MTLLoader.js';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js';
import {mergeVertices} from './vendor/utils/BufferGeometryUtils.js';
export const MAX_BYTES=75*1024*1024;
export function validateFiles(files){
  if(!files.length)throw new Error('Select a scan file.');
  if(files.reduce((n,f)=>n+f.size,0)>MAX_BYTES)throw new Error('Choose files totaling less than 75 MB.');
  const scans=files.filter(f=>/\.(stl|ply|obj|glb)$/i.test(f.name));
  if(scans.length!==1)throw new Error('Select one scan, plus optional MTL and texture images.');
  return scans[0];
}
function cleanGeometry(g){
  const p=g.attributes.position;
  if(!p||p.count<3||p.count>1800000)throw new Error('Empty scan or too many vertices. Export a lighter mesh (under 1.8M vertices).');
  for(let i=0;i<p.array.length;i++)if(!Number.isFinite(p.array[i]))throw new Error('The scan has invalid coordinates.');
  const count=g.index?g.index.count:p.count;
  if(count<3||count%3)throw new Error('This file is a point cloud. Export a triangulated surface mesh.');
  if(g.index)for(const value of g.index.array)if(value<0||value>=p.count)throw new Error('The scan has invalid face indices.');
  if(!g.attributes.normal)g.computeVertexNormals();
  g.computeBoundingBox();if(g.boundingBox.getSize(new THREE.Vector3()).length()<1e-6)throw new Error('The scan has no usable surface extent.');
  return g;
}
export async function parseLocalScan(files){
  const primary=validateFiles(files),urls=new Map(),fileMap=new Map(files.map(f=>[f.name.toLowerCase(),f])),manager=new THREE.LoadingManager();
  manager.setURLModifier(url=>{
    if(url.startsWith('data:')||url.startsWith('blob:'))return url;
    const name=decodeURIComponent(url.split(/[\\/]/).pop()).toLowerCase(),file=fileMap.get(name);
    if(!file)throw new Error('Missing local texture '+name+'. Select the scan, MTL and all texture images together.');
    if(!urls.has(name))urls.set(name,URL.createObjectURL(file));return urls.get(name);
  });
  let root,pending=0,textureError=null,resolveTextures;
  const textureCompletion=new Promise(resolve=>{resolveTextures=resolve;});
  const start=manager.itemStart.bind(manager),end=manager.itemEnd.bind(manager);
  manager.itemStart=url=>{pending++;start(url);};
  manager.itemEnd=url=>{pending--;end(url);};
  manager.onLoad=()=>resolveTextures();
  manager.onError=()=>{textureError=new Error('A local texture could not be loaded.');resolveTextures();};
  try{
    if(/\.glb$/i.test(primary.name)){
      const loader=new GLTFLoader(manager);const gltf=await loader.parseAsync(await primary.arrayBuffer(),'');root=gltf.scene;
    }else if(/\.obj$/i.test(primary.name)){
      const loader=new OBJLoader(manager),mtl=files.find(f=>/\.mtl$/i.test(f.name));
      if(mtl){const materials=new MTLLoader(manager).parse(await mtl.text(),'');loader.setMaterials(materials);}
      root=loader.parse(await primary.text());
    }else{
      const buffer=await primary.arrayBuffer();
      if(/\.ply$/i.test(primary.name)){const header=new TextDecoder().decode(new Uint8Array(buffer,0,Math.min(buffer.byteLength,65536))).split('end_header')[0];if(!/element\s+face\s+[1-9]\d*/i.test(header))throw new Error('This file is a point cloud. Export a triangulated surface mesh.');}
      let g=/\.ply$/i.test(primary.name)?new PLYLoader().parse(buffer):new STLLoader().parse(buffer);
      if(!g.index&&!g.attributes.color){g=mergeVertices(g,1e-5);g.computeVertexNormals();}
      root=new THREE.Group();root.add(new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:g.attributes.color?0xffffff:0xc5cbd0,vertexColors:!!g.attributes.color,roughness:.53,side:THREE.DoubleSide})));
    }
    const meshes=[];let vertices=0,faces=0,hasColor=false,hasTexture=false;
    root.traverse(o=>{
      if(!o.isMesh)return;
      cleanGeometry(o.geometry);vertices+=o.geometry.attributes.position.count;faces+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
      if(vertices>1800000||faces>2000000)throw new Error('The combined mesh is too large. Export a lighter scan.');
      hasColor ||= !!o.geometry.attributes.color;
      const mats=Array.isArray(o.material)?o.material:[o.material];hasTexture ||= mats.some(m=>!!m.map);
      for(const mat of mats){mat.side=THREE.DoubleSide;if(!mat.map&&!o.geometry.attributes.color){mat.color.set(0xc5cbd0);mat.roughness=.53;}else if(o.geometry.attributes.color)mat.vertexColors=true;}
      o.userData.fdi=0;meshes.push(o);
    });
    if(!meshes.length)throw new Error('No triangulated surface found in the scan.');
    if(pending>0){let timeout;try{await Promise.race([textureCompletion,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(new Error('Texture loading timed out. Check the selected image files.')),20000);})]);}finally{clearTimeout(timeout);}}
    if(textureError)throw textureError;
    root.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(root),size=box.getSize(new THREE.Vector3());
    return {root,meshes,vertices,faces,hasColor,hasTexture,primary,center:box.getCenter(new THREE.Vector3()),maxDimension:Math.max(size.x,size.y,size.z),disposeUrls:()=>{for(const u of urls.values())URL.revokeObjectURL(u);}};
  }catch(err){for(const u of urls.values())URL.revokeObjectURL(u);throw err;}
}
export async function scanKey(files){
  // Hash all companion file bytes so a saved plan cannot silently target a different texture/scan bundle.
  const sorted=[...files].sort((a,b)=>a.name.localeCompare(b.name)),hashes=[];
  for(const f of sorted){const hash=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());hashes.push(f.name+':'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join(''));}
  return 'local:'+hashes.join('|');
}
