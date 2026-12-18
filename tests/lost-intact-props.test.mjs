import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,MAX_PROPS} from '../src/ragdoll.ts';
import {capacity} from '../src/sandbox-catalog.ts';
import {arenaHalf} from '../src/arena-layout.ts';
await RAPIER.init();

for(const arena of ['grid','timber'])test(arena+' reclaims physically escaped intact cargo without breaking it',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,arena);
  const half=arenaHalf(arena),safe=l.spawnProp('crate',v(0,l.groundHeight(0,-4)+.43,-4));
  const types=['crate','barrel','block'];
  const lost=types.map((kind,i)=>l.spawnProp(kind,v(arena==='timber'?half+4:half-.65,2.4,-5+i*4)));
  assert.ok(safe&&lost.every(Boolean));
  const handles=lost.map(p=>[p.body.handle,...(p.colliders??[p.collider]).map(c=>c.handle)]);
  for(const p of lost)p.body.setLinvel(v(12,0,0),true);
  let minTicks=null;
  for(let i=0;i<240;i++){
   l.step();l.resolveDestruction();
   if(minTicks===null&&lost.every(p=>!l.props.includes(p)))minTicks=i+1;
  }
  assert.ok(minTicks>=100&&minTicks<240,'real outward motion, then a fall well below the surface');
  for(const [h,...cols] of handles){
   assert.ok(!l.world.getRigidBody(h));
   for(const c of cols)assert.ok(!l.world.getCollider(c));
  }
  assert.ok(l.props.includes(safe)&&safe.body.isValid());
  assert.equal(l.destruction.cratesBroken,0);assert.equal(l.destruction.barrelsBroken,0);
  assert.equal(l.props.filter(p=>p.def.name==='Log').length,arena==='timber'?5:0);
 }finally{l.dispose();}
});

test('out-of-bounds intact props remain while held, rising, fixed or under nonpositive gravity',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');
  const held=l.spawnProp('crate',v(24,-24,0)),rising=l.spawnProp('barrel',v(25,-24,3)),fixed=l.spawnProp('block',v(27,-24,-4));
  assert.ok(held&&rising&&fixed);
  rising.body.setLinvel(v(0,5,0),true);fixed.body.setBodyType(RAPIER.RigidBodyType.Fixed,false);
  l.resolveDestruction({...held});
  assert.equal(l.props.length,3,'same held Rapier body protects a proxy too');
  l.setGravity(0);rising.body.setLinvel(v(0,-2,0),false);
  l.resolveDestruction();assert.equal(l.props.length,3);
  l.setGravity(9.81);l.resolveDestruction();
  assert.equal(l.props.length,1);assert.equal(l.props[0]?.body.handle,fixed.body.handle);
 }finally{l.dispose();}
});

test('an intact prop that left the arena frees its real catalog slot',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');
  for(let i=0;i<MAX_PROPS;i++)assert.ok(l.spawnProp('block',v(0,3+i*2,0)));
  const p=l.props[0];assert.equal(capacity(l,'crate'),false);
  p.body.setTranslation(v(30,-24,0),true);p.body.setLinvel(v(0,-1,0),true);
  l.resolveDestruction();
  assert.equal(capacity(l,'crate'),true);assert.equal(l.props.length,MAX_PROPS-1);
  assert.ok(l.spawnProp('crate',v(2,1,-1)));assert.equal(capacity(l,'crate'),false);
 }finally{l.dispose();}
});
