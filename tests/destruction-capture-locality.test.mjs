import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();
// Frozen original implementation from live v0.9.23. The paired simulation
// replaces only capture, retaining the actual shared contact/resolve logic.
function original(lab){
 this.motion.clear();this.colliderPose.clear();
 if(!lab.props.some(p=>p.def.name==='Crate'||p.def.name==='Barrel'||p.def.name==='Heavy block')&&!this.logs.length)return;
 lab.world.forEachRigidBody(b=>{if(!b.isDynamic())return;this.motion.set(b.handle,{p:b.translation(),q:b.rotation(),com:b.worldCom(),vel:b.linvel(),omega:b.angvel()});
  for(let i=0;i<b.numColliders();i++){const c=b.collider(i);this.colliderPose.set(c.handle,{p:c.translation(),q:c.rotation()});}
 });
}
function readCounts(l,fn){
 const proto=Object.getPrototypeOf(l.props[0].body),translation=proto.translation,rotation=proto.rotation;
 let positions=0,rotations=0;
 proto.translation=function(){positions++;return translation.call(this);};
 proto.rotation=function(){rotations++;return rotation.call(this);};
 try{fn();return {positions,rotations};}finally{proto.translation=translation;proto.rotation=rotation;}
}
const setup=(arena,crowd)=>{
 const l=new RagdollLab();
 l.reset('standing',42,true,arena);
 const ids=[];
 for(let i=0;i<crowd;i++){const x=(i%5-2)*1.6,z=(Math.floor(i/5)-1)*1.6-3;ids.push(l.addDummyAt(v(x,l.groundHeight(x,z),z),i*.2,42+i,i%2?'red':'blue'));}
 for(const id of ids.slice(7))l.makeLimp(id);
 l.spawnProp('crate',v(3,3,1),.2);
 l.spawnProp('block',v(3,5,1));
 const raw=l.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-2,3,-1));
 l.world.createCollider(RAPIER.ColliderDesc.ball(.17).setTranslation(.1,0,0),raw);
 l.world.createCollider(RAPIER.ColliderDesc.cuboid(.1,.2,.1).setTranslation(-.15,0,0),raw);
 raw.setLinvel(v(.4,-1,.3),true);raw.setAngvel(v(.1,.2,.3),true);
 return l;
};
for(const arena of ['grid','timber'])test('capture retains every contact input and reads only consumed body fields: '+arena,()=>{
 const l=setup(arena,15);try{
 const d=l.destruction;
 for(let i=0;i<8;i++)l.step();
 const old=readCounts(l,()=>original.call(d,l)),motion=new Map(d.motion),colliders=new Map(d.colliderPose);
 const next=readCounts(l,()=>d.capture(l));
 assert.deepEqual(d.colliderPose,colliders);
 assert.deepEqual([...d.motion.keys()],[...motion.keys()]);
 const sources=new Set(l.props.filter(p=>p.def.name==='Heavy block'||p.def.name==='Log').map(p=>p.body.handle));
 for(const [id,m] of motion){const n=d.motion.get(id);
  assert.deepEqual({com:n.com,vel:n.vel,omega:n.omega},{com:m.com,vel:m.vel,omega:m.omega});
  assert.deepEqual(n.p,sources.has(id)?m.p:undefined);assert.equal(n.q,undefined);
 }
 assert.equal(old.positions,motion.size);assert.equal(old.rotations,motion.size);
 assert.equal(next.positions,sources.size);assert.equal(next.rotations,0);
 assert.ok(next.positions<old.positions*.1);
 console.log('DESTRUCTION_CAPTURE_LOCALITY',JSON.stringify({arena,dynamic:motion.size,colliders:colliders.size,old,next}));
 }finally{l.dispose();}
});
test('paired actual solver and destruction: crate, log release, contacts and blast retain exact state',()=>{
 const a=setup('timber',2),b=setup('timber',2);
 try{
 a.destruction.capture=original;
 const signature=l=>({parts:l.parts.map(p=>[p.unit,p.def.name,p.body.translation(),p.body.rotation(),p.body.linvel(),p.body.angvel()]),props:l.props.map(p=>[p.unit,p.def.name,p.body.translation(),p.body.rotation(),p.body.linvel(),p.body.angvel()]),crates:l.destruction.cratesBroken,barrels:l.destruction.barrelsBroken,blasts:l.destruction.blastCount,repairs:l.integrityRepairs});
 let effects=0;
 for(let i=0;i<300;i++){
  if(i===20){assert.equal(a.destruction.releaseLogs(a),true);assert.equal(b.destruction.releaseLogs(b),true);}
  a.step();b.step();a.resolveDestruction();b.resolveDestruction();
  const ea=a.destruction.drainEffects(),eb=b.destruction.drainEffects();
  assert.deepEqual(eb,ea,'effect parity at tick '+i);effects+=ea.length;
  assert.deepEqual(signature(b),signature(a),'solver/destruction parity at tick '+i);
 }
 assert.ok(effects>0);assert.ok(a.destruction.blastCount>0);
 console.log('DESTRUCTION_CAPTURE_PARITY',JSON.stringify({ticks:300,effects,blasts:a.destruction.blastCount,crates:a.destruction.cratesBroken,repairs:a.integrityRepairs}));
 }finally{a.dispose();b.dispose();}
});
