// Additional fictional game-only contact coverage. All impulses come from
// actual Rapier solver contacts; high-altitude poses isolate controlled pairs.
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {IMPACT_LOG_RECHARGE} from '../src/arena-destruction.ts';
await RAPIER.init();
const q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
const bursts=e=>e.filter(e=>e.kind==='blast');
function step(l){l.step();l.resolveDestruction();return l.destruction.drainEffects();}
function advance(l,n){const all=[];for(let i=0;i<n;i++)all.push(...step(l));return all;}
function fixture(){
 const lab=new RagdollLab();lab.reset('standing',42,true,'timber');advance(lab,120);
 const logs=lab.props.filter(p=>p.def.name==='Log'),source=logs.find(p=>lab.destruction.isImpactLog(p));
 assert.equal(logs.length,5);assert.equal(logs.filter(p=>lab.destruction.isImpactLog(p)).length,1);assert.ok(source);
 assert.equal(lab.destruction.releaseLogs(lab),true);
 for(const p of logs)p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
 return {lab,source};
}
function pose(l,p,position,vel){
 p.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);p.body.setTranslation(position,true);p.body.setRotation(q,true);p.body.setLinvel(vel,true);p.body.setAngvel(v(0,0,0),true);l.world.propagateModifiedBodyPositionsToColliders();
}
function measure(l,p,targets){
 for(let k=0;k<60;k++){
  l.step();const contacts=[];
  for(const other of targets)l.world.contactPair(p.collider,other,(m,flip)=>{
   for(let i=0;i<m.numContacts();i++){
    const j=m.contactImpulse(i),local=flip?m.localContactPoint1(i):m.localContactPoint2(i);
    if(j>=20&&local)contacts.push({j,point:add(other.translation(),rotate(local,other.rotation())),target:other.handle});
   }
  });
  const afterSolver=p.body.linvel();l.resolveDestruction();const e=bursts(l.destruction.drainEffects());
  if(!contacts.length){assert.equal(e.length,0,'no burst before an actual measured contact');continue;}
  const velocity=p.body.linvel(),delta=Math.hypot(velocity.x-afterSolver.x,velocity.y-afterSolver.y,velocity.z-afterSolver.z);
  for(const b of e){const error=Math.min(...contacts.map(c=>Math.hypot(c.point.x-b.point.x,c.point.y-b.point.y,c.point.z-b.point.z)));assert.ok(error<.002,'burst follows measured wall/body contact');}
  assert.ok(delta<.001,'own effect never adds source momentum');
  return {tick:l.simulationTick,impulse:Math.max(...contacts.map(c=>c.j)),events:e.length,sourceDelta:delta,point:e[0]?.point};
 }
 throw Error('fixture never generated heavy contact');
}
function wall(l,z){
 const body=l.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0,45,z));
 return {body,collider:l.world.createCollider(RAPIER.ColliderDesc.cuboid(2,2,.4),body)};
}
test('real fixed-wall hits trigger once, consume a distinct hit during recharge, rearm only on fresh impact',()=>{
 const {lab:l,source:p}=fixture();try{
  const a=wall(l,2);pose(l,p,v(0,45,0),v(0,0,10));const first=measure(l,p,[a.collider]);assert.equal(first.events,1);
  l.world.removeRigidBody(a.body);const b=wall(l,2);
  pose(l,p,v(0,45,0),v(0,0,10));const second=measure(l,p,[b.collider]);assert.ok(second.tick-first.tick<IMPACT_LOG_RECHARGE);assert.equal(second.events,0);
  pose(l,p,v(0,70,-3),v(0,0,0));assert.equal(bursts(advance(l,90)).length,0,'recharge never replays old collision');
  pose(l,p,v(0,45,0),v(0,0,10));const third=measure(l,p,[b.collider]);assert.equal(third.events,1);assert.equal(l.destruction.blastCount,2);assert.ok(l.props.includes(p));
  console.log('IMPACT_CONTACT_WALL',JSON.stringify({first,second,third}));
 }finally{l.dispose();}
});
test('a direct heavy collision with actual ragdoll colliders can burst without replacing the log or fighter',()=>{
 const {lab:l,source:p}=fixture();try{
  const id=l.addDummyAt(v(0,45,2),0,42);assert.ok(id!==null);const rig=l.units[id],parts=[...rig.values()],pelvis=rig.get('pelvis'),handle=p.body.handle;
  assert.ok(pelvis);pose(l,p,v(0,pelvis.body.translation().y,-.5),v(0,0,12));
  const result=measure(l,p,parts.flatMap(x=>x.colliders??[x.collider]));
  console.log('IMPACT_CONTACT_FIGHTER',JSON.stringify(result));assert.equal(result.events,1);assert.equal(p.body.handle,handle);assert.equal(l.units[id],rig);assert.ok(parts.every(x=>l.parts.includes(x)));assert.ok(parts.every(x=>Object.values(x.body.translation()).every(Number.isFinite)));
 }finally{l.dispose();}
});
