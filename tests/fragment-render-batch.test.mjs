import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Matrix4,Mesh,MeshStandardMaterial,Raycaster,Scene,Vector3} from 'three';
import {FragmentRenderBatch} from '../src/fragment-render-batch.ts';

test('different physical fragment meshes can share one supported draw without replacing their raycast proxies',()=>{
 const scene=new Scene(),material=new MeshStandardMaterial(),fragments=[];
 for(let i=0;i<5;i++){
  const mesh=new Mesh(new BoxGeometry(1,i*.2+.2,.5).toNonIndexed(),material);
  mesh.position.x=i*2;mesh.updateMatrixWorld(true);scene.add(mesh);fragments.push(mesh);
 }
 const batch=new FragmentRenderBatch(),key='arena-fragment-multidraw';
 batch.configure(scene,fragments,false);batch.show(true);
 assert.equal(scene.getObjectByName(key),undefined);
 assert.ok(fragments.every(m=>m.visible));
 batch.configure(scene,[],false);
 batch.configure(scene,fragments,true);batch.show(true);
 const packed=scene.getObjectByName(key),matrix=new Matrix4();
 assert.ok(packed?.isBatchedMesh&&packed.visible);
 assert.ok(fragments.every(m=>!m.visible));
 const ray=new Raycaster(new Vector3(0,0,3),new Vector3(0,0,-1));
 assert.equal(ray.intersectObject(fragments[0],false)[0].object,fragments[0]);
 assert.deepEqual(packed.getMatrixAt(3,matrix).toArray(),fragments[3].matrixWorld.toArray());
 fragments[3].position.y=2;fragments[3].updateMatrixWorld(true);batch.moved(fragments[3]);
 assert.deepEqual(packed.getMatrixAt(3,matrix).toArray(),fragments[3].matrixWorld.toArray());
 batch.show(false);assert.ok(fragments.every(m=>m.visible));assert.equal(packed.visible,false);
 let disposed=0;packed.geometry.addEventListener('dispose',()=>disposed++);
 batch.configure(scene,[],true);
 assert.equal(scene.getObjectByName(key),undefined);
 assert.equal(disposed,1);
});
