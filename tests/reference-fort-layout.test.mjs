import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {TIMBER} from '../src/arena-layout.ts';
await RAPIER.init();
test('reference fort has asymmetric galleries and real sloping access routes',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const check=(a,b)=>{for(const t of [.22,.50,.78]){
  const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=a[2]+(b[2]-a[2])*t;
  assert.ok(Math.abs(l.supportHeight(x,z,y+.04)-y)<.035,JSON.stringify({x,y,z,actual:l.supportHeight(x,z,y+.04)}));
 }};
 check([-7.3,3.25,-12.1],[-11,3.25,-9.6]);
 check([-11,3.25,-9.6],[-8.1,0,-3.4]);
 check([-14.65,3.25,-10.6],[-15.5,4.35,-12.8]);
 check([7.3,3.25,-12.1],[11.9,3.25,-9.3]);
 check([15.7,3.25,-5.7],[16.1,3.25,-3.9]);
 check([15.7,3.25,-5.7],[13.2,0,1.1]);
 check([-16.1,2.7,5.6],[-13.1,2.7,5.6]);
 assert.equal(l.staticColliders.length,TIMBER.blocks.length);
 assert.ok(TIMBER.blocks.some(b=>b.p.x===0&&b.p.z===-13.55&&b.size.x===5.3));
 assert.ok(!TIMBER.blocks.some(b=>Math.abs(b.p.x)<.001&&b.p.z===-14&&b.size.y>3));
 }finally{l.dispose();}
});
