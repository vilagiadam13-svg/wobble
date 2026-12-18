import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,sub} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {collisionDamage,PhysicalContacts} from '../src/physical-contacts.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {MouseGrab} from '../src/grab.ts';
await RAPIER.init();
const tick=(lab,m,c)=>{if(c)c.step();m.manualStep();m.capturePhysics();lab.step();m.afterStep(c?[c]:undefined);};
test('collision damage scales with actual closing speed and impulse',()=>{
 assert.equal(collisionDamage(1,10,'head'),0);
 assert.equal(collisionDamage(100,0,'torso'),0);
 assert.ok(collisionDamage(20,5,'torso')>collisionDamage(8,3,'torso'));
 assert.ok(collisionDamage(20,5,'head')>collisionDamage(20,5,'left hand'));
});
test('resting grounded fighter takes no damage; a hard fall hurts without AI',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const m=new BoxingMatch(l,true),c=new ActiveRagdollController(l);
 for(let k=0;k<180;k++)tick(l,m,c);
 assert.equal(m.health[0],100,'standing must not grind away health');
 for(const p of l.parts){const q=p.body.translation();p.body.setTranslation(v(q.x,q.y+3,q.z),true);p.body.setLinvel(v(0,-5,0),true);}
 for(let k=0;k<90;k++)tick(l,m);
 console.log('FALL_DAMAGE',JSON.stringify({health:m.health,hits:m.physicalHits}));
 assert.ok(m.health[0]<100,'hard fall must inflict physical damage');
 assert.ok(m.physicalHits>0);
 }finally{l.dispose();}
});
test('detached Thunder Bat discharges on a physical impact without AI',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing',true);l.setGravity(0);const m=new BoxingMatch(l,true),w=m.equipThunder(0);
 w.drop();const p=l.get('torso',1).body.translation();
 w.body.setTranslation(v(p.x-.85,p.y-.75,p.z),true);w.body.setRotation({x:0,y:0,z:0,w:1},true);w.body.setLinvel(v(4,0,0),true);
 const sounds=[];
 for(let k=0;k<35;k++){
  tick(l,m);m.forEachThunderDischarge((point,power)=>sounds.push({point,power}));
  assert.equal(sounds.length,m.electricHits,'manual physics triggers exactly one simultaneous sound per actual discharge');
 }
 assert.equal(sounds.length,1);assert.ok(sounds[0].power>0);
 console.log('MANUAL_BAT',JSON.stringify({health:m.health,electric:m.electricHits,discharges:w.discharges}));
 assert.equal(w.discharges,1);assert.equal(m.electricHits,1);assert.ok(m.health[1]<100);
 }finally{l.dispose();}
});
test('detached Spring Fist can be manually fired and retracts',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.setGravity(0);const m=new BoxingMatch(l,true),w=m.equipFist(0);w.drop();
 assert.equal(w.fire(w.axis),false);assert.equal(w.fire(w.axis,true),true);
 let max=0;for(let k=0;k<120;k++){l.step();max=Math.max(max,w.extension);}
 assert.ok(max>.9);assert.ok(w.extension<.15);assert.equal(w.outgoing,false);
 }finally{l.dispose();}
});
test('held body rotates through torque, without directly changing its pose',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.setGravity(0);const m=new BoxingMatch(l,true),w=m.equipThunder(0);w.drop();
 w.body.setTranslation(v(3,3,0),true);w.body.setRotation({x:0,y:0,z:0,w:1},true);
 const g=new MouseGrab(),p=w.body.translation(),pose={p,q:w.body.rotation()};
 const part={unit:0,body:w.body,collider:w.collider,def:{name:'Thunder Bat',form:'capsule',size:v(.18,1.37,.18)},current:pose,previous:pose};
 g.begin(part,p);g.rotateHeld(v(0,0,1),Math.PI/2);assert.deepEqual(w.body.rotation(),pose.q);
 for(let i=0;i<60;i++){g.step();l.step();}
 assert.ok(Math.abs(w.axis.x)>.65,'held bat should actually turn');
 }finally{l.dispose();}
});

test('light incidental contacts are harmless even at high limb velocity',()=>{
 assert.equal(collisionDamage(30,5,'left foot',1),0);
 assert.equal(collisionDamage(12,4,'torso',1.5),0);
 assert.equal(collisionDamage(40,2.8,'head',7),0);
 assert.ok(collisionDamage(30,6,'head',5)>0);
 assert.ok(collisionDamage(60,8,'torso',10)>collisionDamage(30,6,'torso',5));
});
test('walking into a stationary defeated ragdoll does not chip health',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummyAt(v(0,0,2));const m=new BoxingMatch(l,true),c=new ActiveRagdollController(l,0);
 l.limpUnits.add(1);
 for(const p of l.units[1].values()){const q=p.body.translation();p.body.setTranslation(v(q.x,.3+q.z*.05,2+(q.y-1.22)),true);}
 for(let k=0;k<90;k++){l.step();}
 const hits=[],read=m.physical.read.bind(m.physical);m.physical.read=lab=>{
  const result=read(lab);for(const h of result)if(h.part.unit===0)hits.push({tick:lab.simulationTick,zone:h.part.def.name,key:h.key,impulse:h.impulse,speed:h.speed,damage:h.damage,state:c.state,velocity:l.get('pelvis',0).body.linvel(),corpseVelocity:l.get('pelvis',1).body.linvel()});
  return result;
 };
 for(let k=0;k<420;k++){c.step({goal:v(0,0,4)});m.manualStep();m.capturePhysics();l.step();m.afterStep([c]);}
 console.log('CORPSE_TRIP',JSON.stringify({health:m.health[0],hits:m.physicalHits,events:hits.slice(0,20)}));assert.equal(m.health[0],100);
 }finally{l.dispose();}
});

test('a genuinely thrown defeated rig can still inflict real impact damage',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');l.setGravity(0);l.addDummyAt(v(0,0,0));l.addDummyAt(v(0,0,-3));
  l.makeLimp(1);const m=new BoxingMatch(l,true);m.fighters[1].hp=0;
  for(const p of l.units[1].values())p.body.setLinvel(v(0,0,10),true);
  const hits=[],visited=new Set(),contacts=m.physical,read=contacts.read.bind(contacts);
  const own=new Map(l.parts.map(p=>[p.collider.handle,p.unit]));
  const original=l.world.contactPairsWith.bind(l.world);let scanning=false;
  l.world.contactPairsWith=(c,visit)=>{if(scanning)visited.add(own.get(c.handle));return original(c,visit);};
  contacts.read=(lab,recipients)=>{
   assert.equal(recipients.has(1),false);
   scanning=true;
   try{
    const result=read(lab,recipients);
    for(const h of result)if(h.part.unit===0&&h.key.includes('unit:1'))hits.push({zone:h.part.def.name,speed:h.speed,impulse:h.impulse,damage:h.damage});
    return result;
   }finally{scanning=false;}
  };
  for(let k=0;k<60;k++){m.manualStep();m.capturePhysics();l.step();m.afterStep();}
  console.log('THROWN_CORPSE',JSON.stringify({health:m.health[0],hits}));
  assert.deepEqual([...visited],[0],'defeated bodies are sources but never scanned as victim colliders');
  assert.ok(hits.some(h=>h.damage>0&&h.speed>=3.2&&h.impulse>=2),'real high-speed corpse contact still damages');
  assert.ok(m.health[0]<100);
 }finally{l.dispose();}
});

test('contact roots reuse this pre-solver velocity and refresh after physics or a new world',()=>{
 const l=new RagdollLab(),contacts=new PhysicalContacts();try{
  for(const arena of ['grid','timber']){
   l.reset('standing',42,false,arena);
   const get=n=>l.get(n,0),owners=[get('pelvis'),get('torso'),get('left foot')],reads=[0,0,0];
   for(const [i,p] of owners.entries()){
    const lin=p.body.linvel.bind(p.body);
    p.body.linvel=()=>{reads[i]++;return lin();};
    p.body.setLinvel(v(i+1,2*i+1,-2*i-1),true);
   }
   contacts.capture(l);
   const map=contacts.colliderGeometry(l);
   assert.deepEqual(reads,[1,1,1]);
   const original=owners.map(p=>map.get(p.collider.handle).vel);
   assert.deepEqual(original.map(p=>({...p})),[v(1,1,-1),v(2,3,-3),v(3,5,-5)]);
   owners[0].body.setLinvel(v(12,13,14),true);
   assert.deepEqual({...original[0]},v(1,1,-1),'the unchanged pre-solver sample remains owned by the earlier capture');
   l.step();assert.equal(contacts.colliderGeometry(l),undefined);
   reads.fill(0);const expected={...owners[0].body.linvel()};reads.fill(0);
   contacts.capture(l);
   assert.deepEqual(reads,[1,1,1]);
   assert.deepEqual({...contacts.colliderGeometry(l).get(owners[0].collider.handle).vel},expected);
  }
 }finally{l.dispose();}
});
