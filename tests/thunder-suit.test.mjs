import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {thunderSuitColor} from '../src/thunder-suit.ts';
import {createNeoNinjaWardrobe} from '../src/neo-ninja-wardrobe.ts';
import {SpringWardrobe} from '../src/spring-wardrobe.ts';
test('the reference Neo Ninja garment fits around the full torso and uses a single skinned draw',()=>{
 const layers=createNeoNinjaWardrobe('red'),torso=layers.get('torso');
 const ray=new THREE.Raycaster(),front=new THREE.Vector3(0,0,-1),back=new THREE.Vector3(0,0,1),side=new THREE.Vector3(-1,0,0);
 for(const y of [-.25,-.12,.02,.17,.24])for(const x of [-.25,-.12,0,.12,.25]){
  ray.set(new THREE.Vector3(x,y,1),front);
  assert.ok(ray.intersectObject(torso,true)[0]?.point.z>.151,`front ${x} ${y}`);
  ray.set(new THREE.Vector3(x,y,-1),back);
  assert.ok(ray.intersectObject(torso,true)[0]?.point.z<-.151,`back ${x} ${y}`);
 }
 for(const y of [-.24,0,.24])for(const z of [-.135,0,.135]){
  ray.set(new THREE.Vector3(1,y,z),side);assert.ok(ray.intersectObject(torso,true)[0]?.point.x>.285);
 }
 assert.equal(thunderSuitColor('head','red'),undefined);
 assert.notEqual(thunderSuitColor('torso','red'),thunderSuitColor('torso','blue'));
 const outfit=new SpringWardrobe(8,{prefix:'thunder-neo-ninja',bone:'ninja',create:createNeoNinjaWardrobe});
 const p=new THREE.Vector3(1,2,3),q=new THREE.Quaternion();
 outfit.begin();for(const name of layers.keys())outfit.push('red',1,name,p,q);
 outfit.finish();assert.equal(outfit.root.children.length,1);
 const mesh=outfit.root.children[0];assert.ok(mesh.isSkinnedMesh&&!mesh.castShadow);
 assert.ok(mesh.geometry.getAttribute('position').count/3<=1200);
 assert.deepEqual(mesh.skeleton.getBoneByName('ninja-torso').position,p);
 outfit.begin();outfit.finish();assert.equal(outfit.root.children.length,0);
});
test('original Wobbler eyes have an open sightline over the face wrap',()=>{
 const head=createNeoNinjaWardrobe('blue').get('head');
 const r=new THREE.Raycaster(),ahead=new THREE.Vector3(0,0,-1);
 for(const x of [-.098,.098]){
  r.set(new THREE.Vector3(x,.045,1),ahead);
  assert.ok(r.intersectObject(head,true).every(hit=>hit.point.z<.18));
 }
 r.set(new THREE.Vector3(0,-.12,1),ahead);
 assert.ok(r.intersectObject(head,true).some(hit=>hit.point.z>.24));
});

test('the charcoal hood covers the skin at side and rear angles',()=>{
 const head=createNeoNinjaWardrobe('blue').get('head'),ray=new THREE.Raycaster();
 for(const flank of [-1,1])for(const y of [-.14,-.07,0,.03,.075,.16])for(const z of [-.12,-.06,0,.06,.12]){
  ray.set(new THREE.Vector3(flank,y,z),new THREE.Vector3(-flank,0,0));
  const nearest=ray.intersectObject(head,true)[0]?.point.x;
  assert.ok(flank*nearest>Math.sqrt(.25**2-y*y-z*z),`skin patch at ${flank} ${y} ${z}`);
 }
 const backwards=new THREE.Vector3(0,0,1);
 for(const x of [-.13,0,.13])for(const y of [-.07,0,.075,.16]){
  ray.set(new THREE.Vector3(x,y,-1),backwards);
  const nearest=ray.intersectObject(head,true)[0]?.point.z;
  assert.ok(-nearest>Math.sqrt(.25**2-x*x-y*y),`bare back cap at ${x} ${y}`);
 }
});
