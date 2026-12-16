import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {GALLERY_GRADES,gradePoint} from '../src/reference-galleries.ts';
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


 check([7.3,3.25,-12.1],[11.9,3.25,-9.3]);
 check([15.7,3.25,-5.7],[16.1,3.25,-3.9]);

 check([-17.0,2.7,2.1],[-14.0,2.7,3.8]);
 for(const g of GALLERY_GRADES)for(const t of [.22,.50,.78]){const p=gradePoint(g,t);assert.ok(Math.abs(l.supportHeight(p.x,p.z,g.high.y+.1)-p.y)<.035);}
 assert.equal(l.staticColliders.length,TIMBER.blocks.length);
 assert.ok(TIMBER.blocks.some(b=>b.p.x===0&&b.p.z===-13.55&&b.size.x===5.3));
 assert.ok(!TIMBER.blocks.some(b=>Math.abs(b.p.x)<.001&&b.p.z===-14&&b.size.y>3));
 }finally{l.dispose();}
});
