import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {BowArmTransition,BowTurnTransition} from '../src/bow-pose-transition.ts';

test('arm fitting and release progress with simulation time in the moving torso frame',()=>{
 const transition=new BowArmTransition(),torso=new THREE.Object3D();
 const nodes=Array.from({length:3},()=>new THREE.Object3D());
 const set=(x,rotation=0)=>{
  for(let i=0;i<3;i++){
   nodes[i].position.set(x,i*.15,0).applyQuaternion(torso.quaternion).add(torso.position);
   nodes[i].quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),rotation).premultiply(torso.quaternion);
  }
 };
 const x=()=>nodes[0].position.clone().sub(torso.position).applyQuaternion(torso.quaternion.clone().invert()).x;
 set(0);assert.equal(transition.apply(0,torso,nodes,false),false);
 set(1,1.4);assert.equal(transition.apply(0,torso,nodes,true),true);assert.ok(Math.abs(x())<1e-8);
 set(1,1.4);transition.apply(.5,torso,nodes,true);assert.ok(x()>.04&&x()<.06);
 torso.position.set(17,2,6);torso.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0),1.2);
 set(1,1.4);transition.apply(1,torso,nodes,true);assert.ok(x()>.10&&x()<.12,'global torso movement adds no local snap');
 for(let t=2;t<=13;t++){set(1,1.4);transition.apply(t,torso,nodes,true);}
 assert.ok(Math.abs(x()-1)<1e-8);
 set(0);transition.apply(13,torso,nodes,false);assert.ok(Math.abs(x()-1)<1e-8,'cancellation does not teleport the draw hand');
 set(0);transition.apply(14,torso,nodes,false);assert.ok(x()>.88&&x()<.91);
 let active=true;for(let t=15;t<=25;t++){set(0);active=transition.apply(t,torso,nodes,false);}
 assert.equal(active,false);assert.ok(Math.abs(x())<1e-8);
 transition.clear();set(.7);assert.equal(transition.apply(0,torso,nodes,false),false);assert.ok(Math.abs(x()-.7)<1e-8);
});

test('bow orientation uses shortest bounded turn and repeated render time does no work',()=>{
 const t=new BowTurnTransition(),torso=new THREE.Quaternion(),world=new THREE.Quaternion();
 const yaw=a=>world.setFromAxisAngle(new THREE.Vector3(0,1,0),a);
 t.apply(10,torso,yaw(0));
 t.apply(10,torso,yaw(Math.PI));assert.ok(world.angleTo(torso)<1e-8);
 t.apply(11,torso,yaw(Math.PI));assert.ok(Math.abs(world.angleTo(torso)-.39)<1e-8);
});
