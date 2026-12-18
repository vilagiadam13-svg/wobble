import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {EyeVisibilityFrame} from '../src/eye-visibility-frame.ts';

test('paused eyes recull only on exact projection, view, layer or solved-pose changes',()=>{
 const camera=new THREE.PerspectiveCamera(51,1.4,.1,120),stamp=new EyeVisibilityFrame();
 camera.updateMatrixWorld(true);
 assert.equal(stamp.changed(camera,7),true);
 assert.equal(stamp.changed(camera,7),false);
 assert.equal(stamp.changed(camera,8),true);
 assert.equal(stamp.changed(camera,8),false);
 camera.position.x=1e-10;camera.updateMatrixWorld(true);
 assert.equal(stamp.changed(camera,8),true,'no quantization of tiny camera movements');
 assert.equal(stamp.changed(camera,8),false);
 camera.zoom=1.1;camera.updateProjectionMatrix();assert.equal(stamp.changed(camera,8),true);
 camera.layers.enable(2);assert.equal(stamp.changed(camera,8),true);
 stamp.invalidate();assert.equal(stamp.changed(camera,8),true);
 assert.equal(stamp.changed(camera,8),false);
});
