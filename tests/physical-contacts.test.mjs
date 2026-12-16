import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,sub} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {collisionDamage} from '../src/physical-contacts.ts';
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
 for(let k=0;k<35;k++)tick(l,m);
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
 for(let k=0;k<420;k++){c.step({goal:v(0,0,4)});m.manualStep();m.capturePhysics();l.step();m.afterStep([c]);}
 console.log('CORPSE_TRIP',JSON.stringify({health:m.health[0],hits:m.physicalHits}));assert.equal(m.health[0],100);
 }finally{l.dispose();}
});
