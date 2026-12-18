import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Color,InstancedMesh,Matrix4,MeshBasicMaterial,PerspectiveCamera,Raycaster,Scene,Vector2} from 'three';
import {BodyFrustumBatch} from '../src/body-frustum-batch.ts';

test('close views compact bodies without changing the source matrices, color or ray target',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(42,1,.05,100);
 camera.position.set(0,0,5);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
 const cull=new BodyFrustumBatch(),geometry=new BoxGeometry(1,1,1),material=new MeshBasicMaterial();
 const source={},parts={};
 for(const k of ['box','ball','capsule','cylinder','shoe']){
  source[k]=new InstancedMesh(geometry,material,150);source[k].count=0;
  parts[k]=[];scene.add(source[k]);
 }
 source.box.castShadow=true;source.box.receiveShadow=true;source.box.count=150;const matrix=new Matrix4();
 for(let i=0;i<150;i++){
  const x=i===0?0:i===1?2.16:(i%2===0?8:-8);
  source.box.setMatrixAt(i,matrix.makeTranslation(x,0,0));source.box.setColorAt(i,new Color(i===0?0x44aadd:0x778899));
  parts.box.push({def:{size:{x:1,y:1,z:1}}});
 }
 const before=[...source.box.instanceMatrix.array],colors=[...source.box.instanceColor.array];
 const aim=new Raycaster();aim.setFromCamera(new Vector2(0,0),camera);
 cull.sync(scene,camera,source,parts,1,true,false);
 const packed=scene.getObjectByName('camera-body-box');
 assert.equal(cull.submitted,2,'keep the whole conservative edge bound');
 assert.equal(packed.count,2);assert.equal(source.box.visible,false);assert.equal(source.box.count,150);
 assert.equal(aim.intersectObject(source.box,false)[0].instanceId,0,'hidden render source is still used for precise picking');
 assert.deepEqual([...source.box.instanceMatrix.array],before);
 assert.deepEqual([...source.box.instanceColor.array],colors);
 assert.deepEqual([...packed.instanceColor.array.slice(0,6)],colors.slice(0,6));
 const version=packed.instanceMatrix.version;
 cull.sync(scene,camera,source,parts,1,true,false);
 assert.equal(packed.instanceMatrix.version,version,'unchanged view and poses do not reupload');
 cull.sync(scene,camera,source,parts,1,true,true);
 assert.equal(source.box.visible,true);assert.equal(packed.visible,true);assert.equal(cull.submitted,2);
 assert.equal(packed.castShadow,false);assert.equal(packed.receiveShadow,true);
 assert.equal(source.box.count,150);
 const args=[null,scene,camera,geometry,material,null];
 source.box.onBeforeShadow();assert.equal(source.box.count,150);
 source.box.onBeforeRender(...args);assert.equal(source.box.count,0);
 source.box.onAfterRender(...args);assert.equal(source.box.count,150);
 source.box.onBeforeRender(...args);cull.restoreColorCounts();assert.equal(source.box.count,150);
 assert.equal(aim.intersectObject(source.box,false)[0].instanceId,0);
 cull.sync(scene,camera,source,parts,1,true,false);
 assert.equal(source.box.visible,false);assert.equal(packed.visible,true);
 cull.sync(scene,camera,source,parts,1,false,false);
 assert.equal(source.box.visible,true);assert.equal(packed.visible,false);
});
