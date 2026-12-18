import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v,sub} from '../src/ragdoll.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();
const length=p=>Math.hypot(p.x,p.y,p.z);
function fixture(arena,seed){
 const lab=new RagdollLab();lab.reset('standing',seed,true,arena);
 const z=arena==='grid'?-2:-7,foeZ=arena==='grid'?8:-1;
 const spawn=(Z,yaw)=>resolvePlacement(lab,'plain',v(0,lab.groundHeight(0,Z),Z),yaw);
 const p=spawn(z,0),foe=spawn(foeZ,Math.PI);assert.ok(p&&foe);
 const slot=lab.addDummyAt(p,0,seed,'red');lab.addDummyAt(foe,Math.PI,seed^0x9e3779b9,'blue');
 const match=new BoxingMatch(lab,true),controller=new ActiveRagdollController(lab,slot);
 const bx=(seed%3-1)*.27+.25,bz=z+2,ground=lab.groundHeight(bx,bz),bat=match.spawnLoose('thunder',v(bx,ground+.12,bz),0);
 assert.ok(bat);
 const step=()=>{
  match.withOpponentPosePhase(()=>{
   match.preparePickups(null);
   controller.step({enabled:true,goal:match.goal(slot),combatTarget:match.pickupTarget(slot)??match.target(slot),pickup:match.pickupReach(slot),brawlPose:match.stance(slot),idle:true});
   match.beforeStep([controller]);
  });
  match.capturePhysics(true);lab.step();match.afterStep([controller]);lab.resolveDestruction();
 };
 const doUntil=(predicate,limit)=>{for(let n=0;n<limit;n++){step();if(predicate())return n+1;}return null;};
 return {lab,match,controller,slot,bat,ground,step,doUntil};
}
for(const [arena,seed] of [['grid',7],['timber',167]])test('a grounded Thunder Bat is physically lifted and gets one genuine grip in '+arena,()=>{
 const {lab,match,slot,bat,ground,step,doUntil}=fixture(arena,seed);
 try{
  const gripTick=doUntil(()=>match.batGrasps.has(slot),420);assert.ok(gripTick);
  const temporary=match.batGrasps.get(slot);
  assert.ok(temporary.joint.isValid());assert.equal(bat.joint,null);assert.equal(match.pickups,0);
  assert.ok(length(sub(bat.body.translation(),temporary.hand.body.translation()))<.50);
  let min=Infinity,peak=0;
  for(let n=0;n<330&&!bat.joint;n++){
   step();
   const y=bat.body.translation().y-ground;
   min=Math.min(min,y);peak=Math.max(peak,y);
  }
  assert.ok(bat.joint&&bat.joint.isValid());assert.equal(bat.owner,slot);assert.equal(match.pickups,1);
  assert.ok(peak>.38&&min>-.10);
  assert.equal(temporary.joint.isValid(),false);
  assert.equal(lab.weaponOwners.get(bat.collider.handle),slot);
  assert.equal(lab.weaponOwners.get(bat.handleCollider.handle),slot);
  assert.equal(lab.integrityRepairs,0);
 }finally{lab.dispose();}
});
for(const mode of ['held','manual','stunned','receiver removed'])test('a temporary Thunder grip is released immediately when '+mode,()=>{
 const {lab,match,slot,bat,doUntil}=fixture('grid',7);
 try{
  assert.ok(doUntil(()=>match.batGrasps.has(slot),420));
  const provisional=match.batGrasps.get(slot).joint;
  if(mode==='held')match.preparePickups({body:bat.body,unit:bat.owner});
  if(mode==='manual')match.manualStep();
  if(mode==='stunned'){match.fighters[slot].stun=.6;match.preparePickups(null);}
  if(mode==='receiver removed'){lab.removeDummy(slot);match.preparePickups(null);}
  assert.equal(match.batGrasps.size,0);
  assert.equal(provisional.isValid(),false);
  assert.equal(bat.joint,null);
  assert.ok(bat.body.isValid());
  assert.equal(match.pickups,0);
 }finally{lab.dispose();}
});
