import * as THREE from 'three';
import type {ArenaId} from './arena-layout.ts';
// Fit the orthographic shadow camera to the whole battlefield rather than
// the previous 20m window, which clipped the fort perimeter and towers.
export function configureArenaSun(light:THREE.DirectionalLight,arena:ArenaId,coarse=false){
 const timber=arena==='timber',extent=timber?32:18;
 light.position.set(timber?-24:-12,timber?38:19,timber?20:10);light.target.position.set(0,0,0);
 light.intensity=2.7;
 const camera=light.shadow.camera;
 Object.assign(camera,{left:-extent,right:extent,top:extent,bottom:-extent,near:.5,far:timber?110:65});
 camera.updateProjectionMatrix();light.target.updateMatrixWorld(true);light.updateMatrixWorld(true);
 light.shadow.mapSize.set(coarse?1024:2048,coarse?1024:2048);
 light.shadow.bias=-.00012;light.shadow.normalBias=.018;
 light.shadow.needsUpdate=true;light.shadow.updateMatrices(light);
}
// One small prefiltered outdoor environment for material reflections.
// No screen-space reflection pass, per-frame probe, or extra shadow lights.
export function createOutdoorEnvironment(renderer:THREE.WebGLRenderer){
 const scene=new THREE.Scene(),geometry=new THREE.SphereGeometry(30,48,24);
 const p=geometry.getAttribute('position'),colors=new Float32Array(p.count*3);
 const horizon=new THREE.Color(0xdce9ed),zenith=new THREE.Color(0x739fcd),ground=new THREE.Color(0x9b8062);
 const sun=new THREE.Vector3(-12,19,10).normalize(),dir=new THREE.Vector3();
 for(let i=0;i<p.count;i++){
  dir.fromBufferAttribute(p,i).normalize();
  const color=dir.y>=0?horizon.clone().lerp(zenith,Math.pow(dir.y,.65)):horizon.clone().lerp(ground,Math.min(1,-dir.y*2));
  color.addScalar(3*Math.pow(Math.max(0,dir.dot(sun)),160));
  colors.set([color.r,color.g,color.b],i*3);
 }
 geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
 const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide,toneMapped:false});
 scene.add(new THREE.Mesh(geometry,material));
 const pmrem=new THREE.PMREMGenerator(renderer),target=pmrem.fromScene(scene,.04,.1,80);
 geometry.dispose();material.dispose();pmrem.dispose();return target;
}
