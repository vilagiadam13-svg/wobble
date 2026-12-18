import test from 'node:test';
import assert from 'node:assert/strict';
import {makeReferenceGrass} from '../src/reference-grass.ts';
import {pathDistance} from '../src/reference-paths.ts';
import {terrainHeight,WATER_Y,CROSSINGS,BRIDGE_WIDTH} from '../src/timber-terrain.ts';
test('reeds root on existing bank soil, avoid crossing approaches, and reuse the grass budget',()=>{
 const grass=makeReferenceGrass(pathDistance),roots=grass.userData.reedRoots;
 assert.ok(roots.length>=48&&roots.length<300);
 for(let i=0;i<roots.length;i+=3){
  const [x,y,z]=roots.slice(i,i+3),h=terrainHeight(x,z);
  assert.ok(Math.abs(y+.025-h)<.00001);
  assert.ok(h>WATER_Y&&h<WATER_Y+.23&&pathDistance(x,z)>1.65);
  assert.ok(CROSSINGS.every(c=>Math.abs(x-c)>BRIDGE_WIDTH/2+.56));
 }
 assert.ok(grass.geometry.getAttribute('position').count/3<=4500);
 assert.equal(grass.userData.reedVertices,roots.length*13);
 assert.equal(grass.castShadow,false);
 assert.equal(grass.geometry.getAttribute('color').count,grass.geometry.getAttribute('position').count);
});
