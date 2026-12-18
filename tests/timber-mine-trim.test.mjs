import test from 'node:test';
import assert from 'node:assert/strict';
import {MINE_YAW,minePoint,TIMBER} from '../src/arena-layout.ts';
import {timberMineTrim} from '../src/timber-mine-trim.ts';

test('mine trim follows the existing entrance yaw and leaves the middle clear',()=>{
 const local=timberMineTrim((x,y,z)=>({x,y,z}),0);
 const world=timberMineTrim(minePoint,MINE_YAW);
 assert.equal(world.length,40);
 for(const [i,d] of local.entries()){
  assert.ok(d.shape==='box'&&!d.solid&&Math.abs(d.p.x)-d.size.x/2>=1.06);
  assert.deepEqual(world[i].p,minePoint(d.p.x,d.p.y,d.p.z));
  const q=world[i].q;assert.ok(Math.abs(Math.hypot(q.x,q.y,q.z,q.w)-1)<1e-10);
 }
 assert.equal(local.filter(d=>d.color===0xf5c876).length,2);
 assert.equal(TIMBER.decor.filter(d=>d.color===0xf5c876).length,2);
 assert.ok(TIMBER.blocks.some(b=>b.tag==='mine-roof-rock'&&!b.walkable));
});
