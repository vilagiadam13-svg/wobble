import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {timberCrossingFinish} from '../src/timber-bridge-finish.ts';
import {TIMBER} from '../src/arena-layout.ts';
import {BRIDGE_WIDTH,CROSSINGS} from '../src/timber-terrain.ts';

test('approach boards align to bridge ramps and decorative hardware stays near exterior',()=>{
 for(const [i,x] of CROSSINGS.entries()){
  const trim=timberCrossingFinish(x,BRIDGE_WIDTH,i),boards=trim.filter(b=>b.piece==='approach-board');
  assert.equal(boards.length,8);assert.ok(trim.length<=50&&trim.every(d=>!d.solid&&d.shape==='box'));
  for(const b of boards){
   const z=b.p.z<15?12.025:17.975;
   const a=Math.sign(z-15)*Math.atan2(.08,.75),s=Math.sin(a),c=Math.cos(a);
   const p={y:b.p.y+.06,z:b.p.z-z};
   const normal=p.y*c+p.z*s;
   assert.ok(Math.abs(normal-.103)<1e-8);
   assert.ok(Math.abs(p.y*(-s)+p.z*c)+b.size.z/2<Math.hypot(.08,.75)/2);
  }
  for(const d of trim.filter(d=>d.piece==='pin'||d.piece==='landing-strap')){
   assert.ok(Math.abs(d.p.x-x)>BRIDGE_WIDTH*.5-.34,'never place metal across the travel lane');
  }
 }
});
test('new bridge trim leaves the exact approved physics and navigation layout unchanged',()=>{
 const physics=createHash('sha256').update(JSON.stringify(TIMBER.blocks)).digest('hex');
 assert.equal(physics,'7a9a641b4fe4c86e7f44b54f4e3e0cc50b2afd070e253c39e4259117c598bf92');
});
