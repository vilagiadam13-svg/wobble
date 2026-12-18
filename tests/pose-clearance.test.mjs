import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {meshEnvelopeClips,sphereEnvelopeClip} from '../prototypes/equipment/pose-clearance.mjs';
test('clothing gate distinguishes rotated penetrating meshes from a deliberate seam',()=>{
 const frame=new THREE.Group(),joint=new THREE.Group();
 frame.position.set(1,1.3,-1);frame.rotation.y=Math.PI/3;frame.add(joint);
 // Rigid low-poly sheets sometimes intersect only between their corners.
 const cut=new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([-1,0,0,1,0,0,0,1,0],3)));
 joint.add(cut);
 const fit={label:'cuff through jerkin',center:[0,0,0],half:[.25,.25,.16],margin:.022};
 const hit=meshEnvelopeClips(joint,frame,fit);
 assert.ok(hit.inside>0&&hit.depth>.15,JSON.stringify(hit));
 joint.position.z=.15;
 assert.equal(meshEnvelopeClips(joint,frame,fit).inside,0,'allow boundary contact');
 joint.position.z=.4;
 assert.equal(meshEnvelopeClips(joint,frame,fit).inside,0);
 const point=frame.localToWorld(new THREE.Vector3(0,0,.19));
 assert.ok(sphereEnvelopeClip(point,frame,{...fit,radius:.09}).depth>.05);
 assert.equal(sphereEnvelopeClip(point,frame,{...fit,radius:.045}).inside,0);
 cut.geometry.dispose();cut.material.dispose();
});
