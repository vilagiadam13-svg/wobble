import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {battleFrame} from '../src/editor-camera.ts';

const sphere=(x,y,z,radius)=>({centre:new THREE.Vector3(x,y,z),radius});
test('battle framing fits different-height occupied volumes in desktop and portrait cameras',()=>{
 const points=[sphere(-6,1.3,-4,.56),sphere(-2,.4,3,.4),sphere(3,4.2,2,.63),sphere(5,.2,-1,.3)];
 for(const aspect of [16/9,.8]){
  const offset=new THREE.Vector3(4,.3,-9);
  const a=battleFrame(points,offset,42,aspect,3.2,100);
  assert.ok(a);
  const view=new THREE.PerspectiveCamera(42,aspect,.05,110);
  view.position.copy(a.position);view.lookAt(a.target);view.updateMatrixWorld();
  const axis=a.position.clone().sub(a.target);
  assert.ok(Math.abs(Math.atan2(axis.x,axis.z)-Math.atan2(offset.x,offset.z))<1e-10);
  assert.ok(axis.y>0);
  for(const s of points)for(const x of [-s.radius,s.radius])for(const y of [-s.radius,s.radius])for(const z of [-s.radius,s.radius]){
   const p=s.centre.clone().add(new THREE.Vector3(x,y,z)).project(view);
   assert.ok(Math.abs(p.x)<.95&&Math.abs(p.y)<.95&&Math.abs(p.z)<1,JSON.stringify(p));
  }
 }
});
test('framing handles an empty or impossibly scattered group without changing the existing view',()=>{
 const offset=new THREE.Vector3(0,0,9);
 assert.equal(battleFrame([],offset,42,1,3.2,100),null);
 assert.equal(battleFrame([sphere(-40,0,0,.4),sphere(40,0,0,.4)],offset,42,1,3.2,50),null);
 assert.ok(battleFrame([sphere(9,1,3,.4)],offset,42,1,3.2,100));
 assert.deepEqual(offset.toArray(),[0,0,9]);
});
