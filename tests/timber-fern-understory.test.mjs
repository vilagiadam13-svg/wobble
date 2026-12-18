import test from 'node:test';
import assert from 'node:assert/strict';
import {makeReferenceGrass} from '../src/reference-grass.ts';
import {pathDistance} from '../src/reference-paths.ts';
import {terrainHeight,WATER_Y,CROSSINGS,BRIDGE_WIDTH} from '../src/timber-terrain.ts';
test('the forest understory stays rooted off paths and water without adding to the grass mesh budget',()=>{
 const grass=makeReferenceGrass(pathDistance),{fernRoots,fernStart}=grass.userData;
 const p=grass.geometry.getAttribute('position'),colors=grass.geometry.getAttribute('color');
 assert.ok(fernRoots.length>=24&&fernRoots.length<=48);
 assert.equal(p.count,13500);
 assert.equal(colors.count,p.count);assert.equal(grass.castShadow,false);
 assert.equal(p.count-fernStart,fernRoots.length/3*5*6*3);
 for(let i=0;i<fernRoots.length/3;i++){
  const [x,y,z]=fernRoots.slice(i*3,i*3+3),h=terrainHeight(x,z);
  assert.ok(pathDistance(x,z)>2.05&&h>WATER_Y+.23&&Math.abs(h-y-.025)<1e-8);
  assert.ok(z<=10.9||CROSSINGS.every(c=>Math.abs(x-c)>BRIDGE_WIDTH/2+.92));
  let highest=y;
  for(let f=0;f<5;f++){
   const r=fernStart+i*90+f*18;
   assert.ok(Math.hypot(p.getX(r)-x,p.getY(r)-y,p.getZ(r)-z)<.00001,'actual frond triangle touches the buried root');
  }
  for(let n=fernStart+i*90;n<fernStart+(i+1)*90;n++){
   const X=p.getX(n),Y=p.getY(n),Z=p.getZ(n);highest=Math.max(highest,Y);
   assert.ok(Math.hypot(X-x,Z-z)<.55&&pathDistance(X,Z)>1.49);
   assert.ok(Y>WATER_Y&&Y>=y-1e-6&&Y<y+.5);
  }
  assert.ok(highest>y+.17,'fern still distinct from a single short blade');
 }
 const repeat=makeReferenceGrass(pathDistance);
 assert.deepEqual(repeat.geometry.getAttribute('position').array,p.array,'fixed art placement reproducible');
});
