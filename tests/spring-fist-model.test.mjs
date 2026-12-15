import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSpringFist} from '../src/spring-fist-model.ts';

test('Spring Fist bandage X is centred and lies on the glove front',()=>{
 const {glove}=makeSpringFist();
 const patch=glove.getObjectByName('glove-bandage-x');
 assert.ok(patch,'visible bandage group exists');
 assert.equal(patch.children.length,2);
 assert.ok(Math.abs(patch.position.x)<1e-8,'X is centred left-to-right');
 assert.ok(Math.abs(patch.position.y-.018)<1e-8,'X is centred vertically');
 assert.ok(Math.abs(patch.position.z-.205)<1e-8,'X sits on the front face');
 for(const strip of patch.children){
  assert.ok(Math.abs(strip.position.x)<1e-8&&Math.abs(strip.position.y)<1e-8);
  assert.ok(Math.abs(Math.abs(strip.rotation.z)-Math.PI/4)<1e-8);
  assert.ok(Math.abs(strip.scale.z-.009)<1e-8,'bandage is a thin surface detail');
 }
});
