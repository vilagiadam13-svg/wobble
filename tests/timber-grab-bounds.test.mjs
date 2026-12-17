import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {MouseGrab,limitTarget} from '../src/grab.ts';
import {makeReferenceGround} from '../src/reference-ground.ts';
await RAPIER.init();
test('Timber grab target covers all four quadrants, Grid remains bounded',()=>{
 for(const x of [-18,18])for(const z of [-18,18]){
  assert.deepEqual(limitTarget(v(x,2,z),'timber'),v(x,2,z));
  assert.deepEqual(limitTarget(v(x,2,z),'grid'),v(Math.sign(x)*10.5,2,Math.sign(z)*10.5));
 }
 assert.equal(limitTarget(v(50,2,0),'timber').x,19.85);
 assert.equal(limitTarget(v(0,-.7,0),'timber').y,-.7);
});
test('real grabbed bodies and limbs retain target beyond the old Grid barrier',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');l.setGravity(0);
 const p=l.spawnProp('crate',v(12,6,9)),g=new MouseGrab();
 g.begin(p,p.body.translation(),'timber');assert.ok(g.points[1].x>11.5);
 g.move(v(17,6,12));assert.deepEqual(g.points[1],v(17,6,12));
 for(let i=0;i<180;i++){g.step();l.step();}
 assert.ok(p.body.translation().x>15);
 g.release();const id=l.addDummyAt(v(13,0,8),0,42);
 const limb=l.get('torso',id);g.begin(limb,limb.body.translation(),'timber');
 g.move(v(16,4,9));assert.deepEqual(g.points[1],v(16,4,9));
 for(let i=0;i<180;i++){g.step();l.step();}
 assert.ok(limb.body.translation().x>14);
 }finally{l.dispose();}
});
test('yard receives real object shadows but never self-shadows',()=>{
 const yard=makeReferenceGround().getObjectByName('physical-yard-surface');
 assert.equal(yard.castShadow,false);assert.equal(yard.receiveShadow,true);
});
