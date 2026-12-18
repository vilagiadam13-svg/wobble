import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BowmanCombat} from '../src/bowman.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

function scenario(arena,seed,cover){
 const lab=new RagdollLab();lab.reset('standing',seed,true,arena);
 const gx=arena==='grid'?0:.55,gz=arena==='grid'?2.1:1.75,obstacles=[];
 if(cover)for(const y of [.39,1.17])obstacles.push(lab.spawnProp('block',v(0,lab.groundHeight(0,0)+y,0),0));
 for(let n=0;n<100;n++)lab.step();
 const controllers=[];
 const setup=[{x:0,z:-2.1,kind:'bowman',yaw:Math.atan2(gx,gz+2.1)},{x:gx,z:gz,kind:'plain',yaw:Math.PI}];
 for(const [i,p] of setup.entries()){
  const site=resolvePlacement(lab,p.kind,v(p.x,lab.groundHeight(p.x,p.z),p.z),p.yaw);
  assert.ok(site,'production placement must allow both actors');
  const id=lab.addDummyAt(site,p.yaw,seed+Math.imul(i+1,137),i%2?'blue':'red');
  assert.equal(id,i);controllers[id]=new ActiveRagdollController(lab,id);
 }
 const match=new BoxingMatch(lab,true);
 assert.ok(match.bows.equip(0));
 return {lab,match,controllers,obstacles};
}
for(const arena of ['grid','timber'])test('Bowman clears actual stacked stone cover without shooting through it in '+arena,()=>{
 const {lab,match:m,controllers:c,obstacles}=scenario(arena,7,true);
 try{
  let firstMove=null,firstShot=null,firstHit=null,landed=null,maxSide=0;
  for(let tick=1;tick<=520;tick++){
   m.withOpponentPosePhase(()=>{
    const goal=m.goal(0);
    if(goal&&firstMove===null)firstMove=tick;
    c[0].step({enabled:m.alive(0),recoveryEnabled:true,strength:m.power(0),idle:true,combatTarget:m.target(0,true),goal,brawlPose:m.stance(0),defensiveLean:m.lean(0)});
    // The target stays upright but deliberately holds ground for the whole measurement.
    c[1].step({enabled:m.alive(1),recoveryEnabled:true,strength:m.power(1),idle:true});
    m.beforeStep(c);
   });
   m.capturePhysics(true);lab.step();m.afterStep(c);lab.resolveDestruction();
   const bow=m.bows.units.get(0);
   maxSide=Math.max(maxSide,Math.abs(lab.get('pelvis',0).body.translation().x));
   if(bow.shots&&firstShot===null)firstShot=tick;
   if(m.arrowHits){firstHit=tick;landed=m.bows.arrows.find(a=>a.owner===0&&a.stuck);break;}
  }
  assert.ok(firstMove>=24&&firstMove<75,JSON.stringify({firstMove,firstShot,firstHit}));
  assert.ok(firstShot>firstMove+60&&firstHit>firstShot);
  assert.ok(maxSide>.60);
  assert.equal(m.bows.units.get(0).shots,1);
  assert.equal(m.arrowHits,1);
  assert.ok(landed?.anchor&&lab.rigOwnerOfCollider(landed.anchor.handle)===1);
  assert.ok(obstacles.every(p=>p.body.isValid()&&Math.abs(p.body.translation().x)<.17));
  assert.equal(lab.integrityRepairs,0);
 }finally{lab.dispose();}
});

test('an ally on the straight line neither vetoes a draw nor conceals a true wall',()=>{
 for(const wall of [false,true]){
  const lab=new RagdollLab();
  try{
   lab.reset('standing',7,true,'grid');lab.setGravity(0);
   lab.addDummyAt(v(0,0,-2.1),0,144,'red');
   lab.addDummyAt(v(0,0,2.1),Math.PI,281,'blue');
   const bow=new BowmanCombat(lab);bow.equip(0);
   const target=lab.get('torso',1),origin=lab.get('left hand',0).body.translation();
   lab.addDummyAt(v(origin.x*.55,0,0),0,281,'red');
   if(wall)lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.9,1.3,.06).setTranslation(0,1.3,1.1));
   lab.step();
   lab.get('right hand',0).body.setTranslation(v(origin.x+.35,origin.y,origin.z-.35),true);
   for(let n=0;n<80&&!bow.units.get(0).shots;n++)bow.step(0,target,true,1);
   assert.equal(bow.units.get(0).shots,wall?0:1);
   if(!wall){
    assert.equal(bow.wantsClearLane(0,target),false);
    const hits=[];for(let n=0;n<20;n++)bow.advance((owner,part)=>hits.push([owner,part.unit]));
    assert.deepEqual(hits,[[0,2]]);
   }
  }finally{lab.dispose();}
 }
});

test('manual mode, lost bow and a replacement in the same slot cannot inherit a cover route',()=>{
 const {lab,match:m}=scenario('grid',7,true);
 try{
  const blocked=lab.get('torso',1);
  const prime=()=>{for(let n=0;n<60;n++)m.bows.step(0,blocked,true,1);assert.ok(m.bows.wantsClearLane(0,blocked));};
  prime();m.manualStep();assert.equal(m.bows.wantsClearLane(0,blocked),false);
  prime();assert.ok(lab.removeDummy(1));
  assert.equal(lab.addDummyAt(v(0,0,2.1),Math.PI,281,'blue'),1);m.addFighter(1);
  assert.equal(m.bows.wantsClearLane(0,lab.get('torso',1)),false);
  m.bows.drop(0);assert.equal(m.bows.wantsClearLane(0,blocked),false);
 }finally{lab.dispose();}
});
