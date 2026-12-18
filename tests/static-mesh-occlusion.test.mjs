import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {StaticMeshOcclusion} from '../src/static-mesh-occlusion.ts';

test('occlusion matches visible transformed mesh triangles, through actual gaps and before the grab point only',()=>{
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute([
  -3,-2,0,-1,-2,0,-1,2,0,-3,2,0,
  1,-2,0,3,-2,0,3,2,0,1,2,0,
 ],3));g.setIndex([0,1,2,0,2,3,4,5,6,4,6,7]);
 const mat=new THREE.MeshBasicMaterial({side:THREE.FrontSide}),m=new THREE.Mesh(g,mat);
 m.position.set(1,3,-2);m.rotation.set(.19,.42,-.34);m.scale.set(1.3,1,.75);m.updateMatrixWorld(true);
 const blocker=new StaticMeshOcclusion(m,1.1),rayCaster=new THREE.Raycaster();
 const transform=(x,y,z)=>new THREE.Vector3(x,y,z).applyMatrix4(m.matrixWorld);
 const ray=(x,y,z=4)=>new THREE.Ray(transform(x,y,z),transform(x,y,0).sub(transform(x,y,z)).normalize());
 assert.ok(blocker.before(ray(-2,0),4));
 assert.equal(blocker.before(ray(-2,0),1),false);
 assert.equal(blocker.before(ray(-2,0,-4),4),false);
 assert.equal(blocker.before(ray(0,0),6),false,'no invisible blocker across the opening');
 let state=31337;
 const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<420;i++){
  const origin=transform((rand()-.5)*8,(rand()-.5)*6,rand()<.5?4:-4);
  const target=transform((rand()-.5)*7,(rand()-.5)*6,0);
  rayCaster.set(origin,target.clone().sub(origin).normalize());
  rayCaster.far=rand()*7+.08;
  assert.equal(blocker.before(rayCaster.ray,rayCaster.far),rayCaster.intersectObject(m,false).some(h=>h.distance<rayCaster.far));
 }
 m.visible=false;assert.equal(blocker.before(ray(-2,0),4),false);
});
