import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {setPooledMatrixGuard} from '../src/pooled-matrix.ts';
test('hidden pooled subtree skips automatic updates, reactivation restores exact native transforms and order',()=>{
 const scene=new THREE.Scene(),pool=new THREE.Group(),parent=new THREE.Group(),child=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial()),marker=new THREE.Group();
 scene.add(pool,marker);pool.add(parent);parent.add(child);
 parent.position.set(1,2,3);child.position.set(0,0,.4);scene.updateMatrixWorld(true);
 const initial=child.matrixWorld.clone();let visits=0;const native=child.updateMatrixWorld;child.updateMatrixWorld=function(force){visits++;native.call(this,force);};
 setPooledMatrixGuard(pool);setPooledMatrixGuard(pool);pool.visible=false;parent.position.x=5;scene.position.y=4;
 scene.updateMatrixWorld(true);assert.equal(visits,0);assert.deepEqual(child.matrixWorld.elements,initial.elements);
 assert.deepEqual(scene.children,[pool,marker]);
 pool.visible=true;scene.updateMatrixWorld(true);assert.equal(visits,1);
 const resumed=child.matrixWorld.clone();setPooledMatrixGuard(pool,false);scene.updateMatrixWorld(true);assert.deepEqual(child.matrixWorld.elements,resumed.elements);
 assert.equal(visits,2);pool.visible=false;scene.updateMatrixWorld(true);assert.equal(visits,3);
});
test('explicit world queries still update a dormant object and do not alter visibility',()=>{
 const scene=new THREE.Scene(),root=new THREE.Group(),child=new THREE.Group();scene.add(root);root.add(child);
 setPooledMatrixGuard(root);root.visible=false;scene.position.set(4,0,0);root.position.set(0,3,0);child.position.set(0,0,2);
 assert.deepEqual(child.getWorldPosition(new THREE.Vector3()).toArray(),[4,3,2]);assert.equal(root.visible,false);
 setPooledMatrixGuard(root,false);assert.equal(root.updateMatrixWorld,THREE.Object3D.prototype.updateMatrixWorld);
});
