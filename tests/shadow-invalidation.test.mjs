import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {ShadowInvalidation} from '../src/shadow-invalidation.ts';

function fixture(){
 const cache=new ShadowInvalidation(),scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera();
 const sun=new THREE.DirectionalLight();sun.castShadow=true;scene.add(sun,sun.target);
 const mat=new THREE.MeshStandardMaterial(),g=new THREE.BoxGeometry(),group=new THREE.Group(),mesh=new THREE.Mesh(g,mat);
 mesh.castShadow=true;group.add(mesh);scene.add(group);
 const check=()=>{scene.updateMatrixWorld(true);return cache.changed(scene,camera);};
 const transition=()=>{assert.equal(check(),true);assert.equal(check(),false);};
 return {cache,scene,camera,mat,g,group,mesh,check,transition};
}
test('exact world transforms, visibility, registration and layers invalidate fixed directional cache',()=>{
 const {cache,scene,camera,group,mesh,check,transition}=fixture();
 transition();camera.position.x=12;assert.equal(check(),false,'camera position alone does not move a fixed sun');
 mesh.position.x=1e-8;transition();group.rotation.y=.001;transition();
 group.visible=false;transition();mesh.position.y=2;assert.equal(check(),false,'hidden caster cannot alter shadow');
 group.visible=true;transition();mesh.castShadow=false;transition();mesh.castShadow=true;transition();
 scene.remove(group);transition();scene.add(group);transition();camera.layers.set(1);transition();camera.layers.set(0);transition();
 cache.invalidate();transition();
});
test('active instanced transform prefix and counts are compared, not upload versions or unused capacity',()=>{
 const {scene,mat,g,check,transition}=fixture();const batch=new THREE.InstancedMesh(g,mat,6);batch.castShadow=true;batch.count=1;scene.add(batch);
 const m=new THREE.Matrix4();batch.setMatrixAt(0,m);transition();
 batch.instanceMatrix.needsUpdate=true;assert.equal(check(),false,'sync writes identical matrices every frame');
 batch.setMatrixAt(4,m.makeTranslation(4,5,6));assert.equal(check(),false,'unused capacity is not rendered');
 batch.setMatrixAt(0,m.makeTranslation(.001,0,0));transition();
 batch.count=2;transition();batch.count=0;transition();batch.count=1;transition();
});
test('geometry and depth-material changes refresh; unsupported alpha, deform or custom depth fails open',()=>{
 const {g,mesh,mat,check,transition}=fixture();transition();
 g.attributes.position.needsUpdate=true;transition();g.index.needsUpdate=true;transition();
 g.setDrawRange(0,12);transition();mat.side=THREE.DoubleSide;transition();mat.shadowSide=THREE.FrontSide;transition();
 mat.color.setHex(0xff0000);assert.equal(check(),false,'opaque surface color cannot change shadow depth');
 mat.visible=false;transition();mat.visible=true;transition();
 mat.transparent=true;assert.equal(check(),true);assert.equal(check(),true);mat.transparent=false;transition();
 mat.alphaTest=.2;assert.equal(check(),true);assert.equal(check(),true);mat.alphaTest=0;transition();
 mesh.customDepthMaterial=new THREE.MeshDepthMaterial();assert.equal(check(),true);assert.equal(check(),true);mesh.customDepthMaterial=undefined;transition();
});
