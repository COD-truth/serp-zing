import * as THREE from './three.module.js';

// Original procedural studio: soft rectangular reflections, no external HDRI
// or patient imagery. Converted once to a filtered environment by PMREM.
export function createStudioEnvironment(){
 const scene=new THREE.Scene();scene.background=new THREE.Color(.065,.085,.11);
 const add=(position,size,color,intensity)=>{const material=new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide,toneMapped:false});material.color.multiplyScalar(intensity);const mesh=new THREE.Mesh(new THREE.PlaneGeometry(...size),material);mesh.position.set(...position);mesh.lookAt(0,0,0);scene.add(mesh);};
 add([8,10,12],[9,14],0xfff2e2,3.4);
 add([-11,4,9],[5,15],0xe1f0ff,2.2);
 add([2,14,-7],[12,7],0xf5fcff,3);
 add([0,-12,3],[16,10],0xc5d4de,.24);
 scene.userData.dispose=()=>{scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});};return scene;
}
