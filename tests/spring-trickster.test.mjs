import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSpringTricksterDetail,springTricksterColor} from '../src/spring-trickster.ts';

test('Spring has asymmetric team cloth with no rigid visual shells, hidden empty batch',()=>{
 for(const team of ['red','blue']){
  assert.notEqual(springTricksterColor('left upper arm',team),springTricksterColor('right upper arm',team));
  assert.notEqual(springTricksterColor('left thigh',team),springTricksterColor('right thigh',team));
  assert.equal(springTricksterColor('head',team),undefined);
  assert.equal(springTricksterColor('right hand',team),undefined);
 }
 assert.notEqual(springTricksterColor('torso','red'),springTricksterColor('torso','blue'));
 const detail=makeSpringTricksterDetail(32);
 assert.ok(detail.isInstancedMesh);
 assert.equal(detail.count,0);assert.equal(detail.visible,false);assert.equal(detail.castShadow,false);
 assert.equal(detail.instanceMatrix.count,32);
 assert.equal(detail.geometry.getAttribute('position').count/3,14);
});
