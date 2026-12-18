import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {springTricksterColor} from '../src/spring-trickster.ts';
import {SpringWardrobe} from '../src/spring-wardrobe.ts';
import {createTricksterWardrobe} from '../prototypes/equipment/trickster-bruiser-geometry.mjs';

test('Spring uses the historical two-tone Jester with real cap and folded collar',()=>{
 for(const team of ['red','blue']){
  assert.notEqual(springTricksterColor('left upper arm',team),springTricksterColor('right upper arm',team));
  assert.notEqual(springTricksterColor('left thigh',team),springTricksterColor('right thigh',team));
  assert.equal(springTricksterColor('head',team),undefined);
  assert.equal(springTricksterColor('right hand',team),undefined);
 }
 assert.notEqual(springTricksterColor('torso','red'),springTricksterColor('torso','blue'));
 const source=createTricksterWardrobe('red'),head=source.get('head'),torso=source.get('torso');
 for(const id of ['left-floppy-cap','right-floppy-cap','left-floppy-cap-bell','right-floppy-cap-bell'])assert.ok(head.getObjectByName(id));
 assert.ok(torso.getObjectByName('sculpted-tunic'));
 assert.equal(head.getObjectByName('crooked-smile'),undefined);
 const cap=head.getObjectByName('jester-cap');cap.geometry.computeBoundingBox();
 const bounds=cap.geometry.boundingBox;
 assert.ok(bounds.max.z-bounds.min.z>.53&&bounds.max.y-bounds.min.y>.50);
 const ray=new THREE.Raycaster(),forward=new THREE.Vector3(0,0,-1);
 head.updateMatrixWorld(true);
 for(const x of [-.098,.098]){
  ray.set(new THREE.Vector3(x,.045,2),forward);
  assert.ok(ray.intersectObject(head,true).every(hit=>hit.point.z<.14));
 }
 const detail=new SpringWardrobe(32);
 const q=new THREE.Quaternion(),p=new THREE.Vector3(-3,2,4);
 assert.equal(detail.root.children.length,0);
 detail.begin();detail.push('red',0,'head',p,q);detail.push('red',0,'torso',p,q);detail.finish();
 const outfit=detail.root.getObjectByName('spring-jester-red');
 assert.ok(outfit?.isSkinnedMesh&&outfit.visible);
 assert.equal(outfit.castShadow,false);
 assert.deepEqual(outfit.skeleton.getBoneByName('jester-head').position.toArray(),p.toArray());
 const indices=outfit.geometry.getAttribute('skinIndex'),weights=outfit.geometry.getAttribute('skinWeight');
 assert.ok(indices.count>600&&weights.count===indices.count);
 for(let i=0;i<weights.count;i++)assert.equal(weights.getX(i),1);
 detail.begin();detail.finish();assert.equal(detail.root.children.length,0);
});
