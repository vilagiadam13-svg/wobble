import test from 'node:test';
import assert from 'node:assert/strict';
import {makePunchFlash} from '../src/punch-flash.ts';

test('directional punch flash fits in the generic ring budget, with an open center',()=>{
 const geometry=makePunchFlash(),p=geometry.getAttribute('position');
 assert.equal(p.count,30); // 10 triangles; generic ring uses 20.
 let furthestX=-Infinity,leastX=Infinity;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i);
  assert.ok(Math.hypot(x,y)>.04);
  assert.equal(p.getZ(i),0);
  furthestX=Math.max(x,furthestX);leastX=Math.min(x,leastX);
 }
 assert.ok(furthestX>.34&&-leastX<.19,'a biased accent points along +x before camera rotation');
});
