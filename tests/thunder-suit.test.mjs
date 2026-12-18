import test from 'node:test';
import assert from 'node:assert/strict';
import {makeThunderSuitDetail,thunderSuitColor} from '../src/thunder-suit.ts';

test('Thunder tailoring has team cloth accents, bare hands and head, and one lightweight batch',()=>{
 for(const team of ['red','blue']){
  assert.equal(thunderSuitColor('head',team),undefined);
  assert.equal(thunderSuitColor('left hand',team),undefined);
  assert.notEqual(thunderSuitColor('torso',team),thunderSuitColor('right foot',team));
 }
 assert.notEqual(thunderSuitColor('torso','red'),thunderSuitColor('torso','blue'));
 const detail=makeThunderSuitDetail(32);
 assert.ok(detail.isInstancedMesh);
 assert.equal(detail.count,0);assert.equal(detail.visible,false);assert.equal(detail.castShadow,false);
 assert.equal(detail.instanceMatrix.count,32);
 const g=detail.geometry,p=g.getAttribute('position');
 assert.ok(p.count/3<=18);assert.ok([...p.array].every(Number.isFinite));
 assert.equal(p.count,g.getAttribute('normal').count);
 assert.equal(p.count,g.getAttribute('color').count);
});
