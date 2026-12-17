import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,MAX_PROPS} from '../src/ragdoll.ts';
import {capacity} from '../src/sandbox-catalog.ts';
await RAPIER.init();
const identity={x:0,y:0,z:0,w:1};
const fragments=l=>l.props.filter(p=>p.def.name==='Wood fragment'||p.def.name==='Barrel fragment');
const counts=l=>{let bodies=0,colliders=0;l.world.forEachRigidBody(()=>bodies++);l.world.forEachCollider(()=>colliders++);return {bodies,colliders,props:l.props.length};};
const tick=(l,n,held=null)=>{for(let i=0;i<n;i++){l.step();l.resolveDestruction(held);l.destruction.drainEffects();}};
const fragment=(l,name,p)=>{const a=l.spawnCustomProp(name,'box',v(.25,.25,.25),1,0xab7747,p,identity);assert.ok(a);return a;};
test('real gravity-on barrel fracture frees escaped pieces while preserving reachable pieces',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');const baseline=counts(l);
  const target=l.spawnProp('barrel',v(0,.465,0)),striker=l.spawnProp('block',v(3,.40,0));assert.ok(target&&striker);
  tick(l,120);
  const pos=target.body.translation(),x=pos.x+(target.def.size.x+striker.def.size.x)/2+.55;
  striker.body.setTranslation(v(x,.40,pos.z),true);striker.body.setRotation(identity,true);striker.body.setAngvel(v(0,0,0),true);striker.body.setLinvel(v(-12,0,0),true);l.world.propagateModifiedBodyPositionsToColliders();
  let firstContact=null,impulseMax=0,original=null,reachable=null,escaped=null;
  for(let i=0;i<180;i++){
   l.step();
   if(l.props.includes(target))l.world.contactPair(target.collider,striker.collider,m=>{let impulse=0;for(let j=0;j<m.numContacts();j++)impulse+=Math.max(0,m.contactImpulse(j));if(impulse>0){firstContact??=l.simulationTick;impulseMax=Math.max(impulseMax,impulse);}});
   l.resolveDestruction();l.destruction.drainEffects();
   if(!original&&l.destruction.barrelsBroken===1)original=fragments(l).map(p=>({p,handle:p.body.handle,colliders:p.body.numColliders()}));
  }
  assert.ok(firstContact!==null&&impulseMax>0);assert.equal(l.destruction.barrelsBroken,1);assert.ok(original?.length>=5&&original.length<=6);
  // Same actual QA fixture: at tick300 two pieces are outside the floor,
  // but have not yet crossed the proposed -20m retirement plane.
  escaped=original.filter(({p})=>l.props.includes(p)&&p.body.translation().y< -10);
  reachable=original.filter(({p})=>l.props.includes(p)&&p.body.translation().y> -1);
  assert.ok(escaped.length>=1&&reachable.length>=1,'fixture must produce both escaped and reachable pieces');
  const before=counts(l);tick(l,600);const after=counts(l);
  console.log('ESCAPED_CLEANUP_ACTUAL',JSON.stringify({firstContact,impulseMax,escaped:escaped.length,reachable:reachable.length,before,after}));
  assert.ok(escaped.every(({p,handle})=>!l.props.includes(p)&&!l.world.getRigidBody(handle)),'escaped fragments must be removed from physics and registry');
  assert.ok(reachable.every(({p,handle})=>l.props.includes(p)&&p.body.handle===handle),'reachable originals must remain');
  assert.equal(after.bodies,before.bodies-escaped.length);assert.equal(after.props,before.props-escaped.length);assert.equal(after.colliders,before.colliders-escaped.reduce((n,p)=>n+p.colliders,0));
  assert.equal(l.destruction.barrelsBroken,1);assert.equal(l.destruction.cratesBroken,0);
  l.reset('standing',42,true,'grid');assert.deepEqual(counts(l),baseline);
 }finally{l.dispose();}
});
test('retirement is limited to deep descending unheld debris, and reopens actual prop capacity',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');
  const wood=fragment(l,'Wood fragment',v(25,-25,0)),barrel=fragment(l,'Barrel fragment',v(-25,-26,0)),held=fragment(l,'Wood fragment',v(26,-25,0)),up=fragment(l,'Barrel fragment',v(27,-25,0)),reachable=fragment(l,'Wood fragment',v(0,3,0)),nearPlane=fragment(l,'Wood fragment',v(28,-19,0));
  const intact=l.spawnProp('block',v(30,-25,0));assert.ok(intact);
  for(const p of [wood,barrel,held,nearPlane,intact])p.body.setLinvel(v(0,-1,0),true);up.body.setLinvel(v(0,8,0),true);
  while(l.props.length<MAX_PROPS)assert.ok(l.spawnProp('block',v(0,50+3*l.props.length,0)));
  const before=counts(l),handles=[wood,barrel].map(p=>p.body.handle);assert.equal(capacity(l,'crate'),false);
  l.setGravity(0);tick(l,1,held);assert.ok([wood,barrel].every(p=>l.props.includes(p)),'zero gravity disables retirement');
  l.setGravity(9.81);tick(l,1,held);
  assert.ok([wood,barrel].every(p=>!l.props.includes(p)));assert.ok(handles.every(h=>!l.world.getRigidBody(h)));
  assert.ok([held,up,reachable,nearPlane,intact].every(p=>l.props.includes(p)),'held, upward, reachable, shallow and intact controls preserved');
  assert.equal(capacity(l,'crate'),true);assert.equal(counts(l).bodies,before.bodies-2);assert.equal(counts(l).colliders,before.colliders-2);
  tick(l,1);assert.ok(!l.props.includes(held),'released escaped fragment is reclaimed on next tick');
  assert.ok([up,reachable,nearPlane,intact].every(p=>l.props.includes(p)));
  assert.equal(l.destruction.cratesBroken,0);assert.equal(l.destruction.barrelsBroken,0);
  assert.ok(l.spawnProp('crate',v(0,2,4)));
  console.log('ESCAPED_CLEANUP_CAPACITY',JSON.stringify({before,after:counts(l),capacity:capacity(l,'crate')}));
 }finally{l.dispose();}
});
