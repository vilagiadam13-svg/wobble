import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {looseBowGripPick} from '../src/bowman-visual.ts';
test('loose bow offers a small grabbable handle but never an invisible whole-bow box',()=>{
 const group=new THREE.Group(),pos=new THREE.Vector3(2,.1,-3),unit=new THREE.Vector3(0,0,-1);
 group.position.copy(pos);group.rotation.y=.6;group.updateMatrixWorld(true);
 const at=(x,y)=>new THREE.Raycaster(new THREE.Vector3(x,y,1).applyMatrix4(group.matrixWorld),unit.clone().applyQuaternion(group.quaternion),0,10);
 assert.ok(looseBowGripPick(group,at(0,.026)),'the small space beside the offset riser is within the grip');
 assert.ok(looseBowGripPick(group,at(.11,-.06)),'a close miss may grab the handle');
 assert.equal(looseBowGripPick(group,at(-.11,0)),null);
 assert.equal(looseBowGripPick(group,at(.058,.43)),null,'no reach toward an empty limb region');
});
