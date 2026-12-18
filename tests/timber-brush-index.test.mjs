import test from 'node:test';
import assert from 'node:assert/strict';
import {TIMBER} from '../src/arena-layout.ts';
import {timberBrushContains} from '../src/timber-brush-index.ts';
const plants=TIMBER.decor.filter(d=>d.shape==='scrub'||d.shape==='rock'&&d.color===0x718747);
const brute=p=>plants.some(d=>Math.abs(d.p.y-p.y)<.6&&Math.hypot(d.p.x-p.x,d.p.z-p.z)<.55+Math.max(d.size.x,d.size.z)*.35);
test('the Timber brush cells preserve foliage sound at actual plant edges',()=>{
 const hasBrush=timberBrushContains(plants);
 let positive=0;
 for(let x=-22;x<22;x+=.19)for(let z=7;z<21;z+=.23)for(const y of [.12,.76]){
  const p={x,y,z},expected=brute(p);
  assert.equal(hasBrush(p),expected);if(expected)positive++;
 }
 assert.ok(positive>500);
 for(const d of plants){
  const radius=.55+Math.max(d.size.x,d.size.z)*.35;
  for(const delta of [-1e-10,0,1e-10])for(const axis of ['x','z'])for(const sign of [-1,1]){
   const p={...d.p,[axis]:d.p[axis]+sign*(radius+delta)};
   assert.equal(hasBrush(p),brute(p));
  }
 }
});
