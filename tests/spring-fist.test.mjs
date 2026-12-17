import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {TRAVEL,gloveScale,fistKnockback,boingShape,splashStrength,BOING_TIME} from '../src/spring-fist.ts';
await RAPIER.init();
test('spring glove extends and retracts through physical prismatic constraint',()=>{
 const l=new RagdollLab();try{l.reset('standing');l.setGravity(0);const m=new BoxingMatch(l,true),w=m.equipFist(0);assert.ok(w.ready);assert.ok(w.fire(v(0,0,1)));assert.equal(w.fire(v(0,0,1)),false);let max=0,maxSize=1;for(let i=0;i<150;i++){l.step();max=Math.max(max,w.extension);maxSize=Math.max(maxSize,w.currentScale);}console.log('SPRING',JSON.stringify({max,maxSize,end:w.extension,ready:w.ready}));assert.ok(max>1.4);assert.ok(maxSize>1.70);assert.ok(w.currentScale<1.02);assert.ok(w.extension<.12);assert.ok(w.ready);w.drop();assert.equal(w.joint,null);l.removeDummy(0);assert.equal(l.fists.size,0);}finally{l.dispose();}
});
test('Spring Fist autonomous fight lands physical glove contact',()=>{
 const l=new RagdollLab();try{l.reset('standing');l.addDummy('standing',true);const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l,true),w=m.equipFist(0);let aimPeak=0,aimTicks=0,aimFrames=0,rangeMin=Infinity,rangeMax=0,closest=Infinity,flightAlign=1;
 for(let i=0;i<4800&&!m.finished;i++){for(const c of cs)c.step({enabled:m.alive(c.unit),brawlPose:m.stance(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});m.beforeStep(cs);aimPeak=Math.max(aimPeak,w.aimTime);if(w.aimTime>0)aimTicks++;if(m.fighters[0].action==='windup'){aimFrames++;const a=l.get('torso',0).body.translation(),b=l.get('torso',1).body.translation(),d=Math.hypot(a.x-b.x,a.z-b.z);rangeMin=Math.min(rangeMin,d);rangeMax=Math.max(rangeMax,d);}l.step();if(w.outgoing){const p=w.glove.translation(),q=l.get('torso',1).body.translation(),r=w.body.translation(),d=Math.hypot(q.x-r.x,q.y-r.y,q.z-r.z);closest=Math.min(closest,Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z));if(d>.01)flightAlign=Math.min(flightAlign,((q.x-r.x)*w.axis.x+(q.y-r.y)*w.axis.y+(q.z-r.z)*w.axis.z)/d);}m.afterStep(cs);}
 console.log('FIST_FFA',JSON.stringify({shots:w.shots,fistHits:w.hits,range:w.shotRange,aimDot:w.minAimDot,aimPeak,aimTicks,aimFrames,rangeMin,rangeMax,closest,flightAlign,health:m.health,finished:m.finished}));assert.ok(w.shots>0);assert.ok(w.shotRange>=.93&&w.shotRange<=2.47);assert.ok(w.minAimDot>.90);assert.ok(w.hits>0);assert.ok(w.hits<=w.shots);assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
 }finally{l.dispose();}
});

test('comic scale and knockback have bounded values',()=>{assert.equal(gloveScale(0),1);assert.equal(gloveScale(TRAVEL),1.85);assert.equal(gloveScale(10),1.85);assert.ok(fistKnockback(10)>520);assert.equal(fistKnockback(1000),760);assert.equal(splashStrength(2),0);assert.ok(splashStrength(.5)>splashStrength(1.5));assert.ok(boingShape(.025)>0);assert.ok(boingShape(.075)<0);assert.equal(boingShape(BOING_TIME),0);});

test('crowd pulse affects only nearby live fighters, never attacker or primary twice',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');for(let i=1;i<5;i++)l.addDummy('standing');
 const m=new BoxingMatch(l,true),center=v(0,1.22,0);
 const move=(i,x,z)=>{const a=l.get('pelvis',i).body.translation();for(const p of l.units[i].values()){const b=p.body.translation();p.body.setTranslation(v(b.x-a.x+x,b.y,b.z-a.z+z),true);p.body.setLinvel(v(0,0,0),true);}};
 move(0,-1,0);move(1,0,0);move(2,.8,0);move(3,0,1.4);move(4,4,0);
 m.splash(0,1,center);const speed=i=>{const a=l.get('pelvis',i).body.linvel();return Math.hypot(a.x,a.y,a.z);};
 console.log('CROWD',JSON.stringify({health:m.health,speeds:[0,1,2,3,4].map(speed),splash:m.splashHits}));
 assert.equal(m.splashHits,2);assert.equal(m.health[0],100);assert.equal(m.health[1],100);assert.equal(m.health[4],100);assert.ok(m.health[2]<m.health[3]);assert.ok(speed(2)>speed(3)&&speed(3)>1);assert.equal(speed(0),0);assert.equal(speed(4),0);
 }finally{l.dispose();}
});
test('real bat contact cancels glove attack without damage, stun or splash',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing');l.addDummy('standing');
 const m=new BoxingMatch(l,true),w=m.equipFist(0),bat=m.equipThunder(1);
 l.setGravity(0);w.fire(v(0,0,1));w.wasOutgoing=true;
 // Isolated fixture: actual Rapier contact between glove and barrel. Use
 // a fixed barrel for repeatable test geometry, not an AI success assumption.
 bat.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
 bat.body.setRotation({x:0,y:0,z:0,w:1},true);bat.body.setTranslation(v(3,2,0),true);
 w.glove.setTranslation(v(3,2.7,.1),true);w.glove.setLinvel(v(0,0,-5),true);
 l.world.removeImpulseJoint(w.rail,true);
 l.world.step();
 let contact=0;l.world.contactPair(w.collider,bat.collider,man=>{for(let i=0;i<man.numContacts();i++)contact+=Math.max(0,man.contactImpulse(i));});
 console.log('PARRY_CONTACT',contact);
 assert.ok(contact>.12);
 // Deliberately queue a would-be body hit for this shot: weapon priority
 // must suppress it before damage/launch resolution, even in the same tick.
 const part=l.get('torso',1);m.pending=[{attacker:0,victim:1,hand:w.hand,part,speed:10,direction:v(0,0,1),fist:w}];
 const before=l.get('pelvis',1).body.linvel();m.afterStep();
 assert.equal(m.parries,1);assert.equal(w.parried,1);assert.equal(w.hit,true);assert.equal(m.fistHits,0);assert.equal(m.splashHits,0);assert.deepEqual(m.health,[100,100,100]);assert.equal(m.fighters[1].stun,0);assert.deepEqual(l.get('pelvis',1).body.linvel(),before);
 assert.equal(m.lastImpact.parry,true);m.afterStep();assert.equal(m.parries,1);
 }finally{l.dispose();}
});

test('Thunder Wobbler automatically raises its weapon against an aimed incoming glove',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing');
 // Two upright characters facing one another, at the range of the glove.
 const p=l.get('pelvis',1).body.translation(),q={x:0,y:1,z:0,w:0};
 for(const part of l.units[1].values()){
  const a=part.body.translation();part.body.setTranslation(v(-(a.x-p.x),a.y,2.1-a.z),true);part.body.setRotation(q,true);
 }
 const m=new BoxingMatch(l,true),w=m.equipFist(0),bat=m.equipThunder(1);
 const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i));
 w.aimTarget=1;w.fire(v(0,0,1));m.beforeStep(cs);
 assert.equal(m.fighters[1].action,'block');assert.equal(m.parryAttempts,1);assert.ok(m.fighters[1].defense>0);
 assert.equal(m.goal(1),null);assert.ok(bat.charged,'guard does not spend the electric charge');
 }finally{l.dispose();}
});

test('simultaneous real glove and bat contacts suppress special scoring with physical capture enabled',()=>{
 // This is a deliberately isolated one-tick solver fixture, not an AI
 // playtest. Keep actual weapon/torso shapes and equipped weapon identities;
 // disable other rig colliders and constraints so they cannot score damage.
 // Run both the generic physical-only path and a real-contact AI candidate.
 function scenario(parry,aiCandidate){
  const l=new RagdollLab();try{
   l.reset('standing',42);l.addDummy('standing',false,43);l.addDummy('standing',false,44);
   l.setGravity(0);
   const m=new BoxingMatch(l,true),w=m.equipFist(0),bat=m.equipThunder(1);
   const torso=l.get('torso',1),identity={x:0,y:0,z:0,w:1};
   for(const p of l.parts){p.collider.setEnabled(p===torso);p.body.setLinvel(v(0,0,0),true);p.body.setAngvel(v(0,0,0),true);}
   for(const c of l.joints)l.world.removeImpulseJoint(c.joint,true);
   l.world.removeImpulseJoint(w.rail,true);
   w.housingCollider.setEnabled(false);bat.handleCollider.setEnabled(false);
   torso.body.setRotation(identity,true);
   torso.body.setTranslation(v(3,4,.29),true);
   // Put a live secondary within splash range; its colliders stay isolated.
   l.get('pelvis',2).body.setTranslation(v(3.9,4,.29),true);
   bat.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
   bat.body.setRotation(identity,true);
   bat.body.setTranslation(v(parry?3.23:5.23,3.18,0),true);
   bat.hand.body.setTranslation(bat.body.translation(),true);
   assert.ok(w.fire(v(0,0,1)));w.wasOutgoing=true;
   w.glove.setTranslation(v(3,4,0),true);w.glove.setLinvel(v(10,0,16),true);w.glove.setAngvel(v(0,0,0),true);
   l.world.propagateModifiedBodyPositionsToColliders();
   m.manualStep();
   if(aiCandidate){
    // Construct the same candidate shape as fireFist, from actual motion,
    // with the solver (not this queue entry) establishing the hit.
    const motion=w.contactMotion(torso);
    assert.ok(motion.distance<1.05&&motion.speed>3.2);
    m.pending=[{attacker:0,victim:1,hand:w.hand,part:torso,speed:motion.speed,direction:motion.direction,fist:w}];
   }
   m.capturePhysics(true);
   l.world.step();
   const impulse=collider=>{let sum=0;l.world.contactPair(w.collider,collider,man=>{for(let k=0;k<man.numContacts();k++)sum+=Math.max(0,man.contactImpulse(k));});return sum;};
   const batImpulse=impulse(bat.collider),bodyImpulse=impulse(torso.collider);
   // read() observes actual manifolds and pre-solver velocities; it doesn't
   // consume cooldowns or award damage. Require ordinary scoring potential
   // in BOTH cases so an absent body impact cannot falsely pass the parry.
   const impacts=m.physical.read(l),bodyImpact=impacts.find(h=>h.part===torso&&h.fist===w);
   const solverVelocity=torso.body.linvel(),solverSecondary=l.get('pelvis',2).body.linvel();
   console.log('PARRY_DUAL_CONTACT_INPUT',JSON.stringify({seed:42,parry,aiCandidate,batImpulse,bodyImpulse,impacts:impacts.map(h=>({unit:h.part.unit,zone:h.part.def.name,key:h.key,impulse:h.impulse,speed:h.speed,damage:h.damage}))}));
   assert.ok(bodyImpulse>2,'fixture must produce real glove/torso contact');
   assert.ok(bodyImpact?.damage>0,'fixture must establish positive ordinary damage from captured actual contact');
   assert.ok(parry?batImpulse>=.12:batImpulse===0,'fixture must establish the intended actual bat contact');
   assert.ok(impacts.every(h=>h.part===torso&&h.fist===w),'no unrelated damage sources in isolated fixture');
   m.afterStep();
   const result={parry,aiCandidate,batImpulse,bodyImpulse,ordinaryPotential:bodyImpact.damage,health:m.health,hits:m.hits,physicalHits:m.physicalHits,fistHits:m.fistHits,splashHits:m.splashHits,parries:m.parries,stun:m.fighters[1].stun,lastDamage:m.lastDamage,solverVelocity,scoredVelocity:torso.body.linvel()};
   console.log('PARRY_DUAL_CONTACT_RESULT',JSON.stringify(result));
   assert.equal(m.health[0],100);assert.equal(m.electricHits,0);
   if(parry){
    assert.equal(m.parries,1);assert.equal(w.parried,1);assert.equal(w.hit,true);
    assert.equal(m.fistHits,0);assert.equal(w.hits,0);assert.equal(m.splashHits,0);
    assert.equal(m.fighters[1].stun,0);assert.equal(m.health[2],100);
    assert.deepEqual(torso.body.linvel(),solverVelocity,'no special launch after parry');
    assert.deepEqual(l.get('pelvis',2).body.linvel(),solverSecondary);
    // Ordinary impact HP policy is intentionally not decided by this test.
    // If scored, it must be exactly one ordinary physical event.
    assert.ok(m.hits<=1);assert.equal(m.hits,m.physicalHits);
    assert.equal(m.health[1],m.hits?100-m.lastDamage:100);
   }else{
    assert.equal(m.parries,0);assert.equal(m.fistHits,1);assert.equal(w.hits,1);
    assert.equal(m.hits,1,'AI + generic contact must not score the primary twice');
    assert.equal(m.splashHits,1);assert.ok(m.health[1]<100&&m.health[2]<100);
    assert.ok(m.fighters[1].stun>0);
   }
   return result;
  }finally{l.dispose();}
 }
 for(const aiCandidate of [false,true]){scenario(false,aiCandidate);scenario(true,aiCandidate);}
});
