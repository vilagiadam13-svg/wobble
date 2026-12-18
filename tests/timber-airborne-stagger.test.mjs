import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController,withControllerHeadPositions} from '../src/active-ragdoll.ts';
import {withCorpseStepGeometry} from '../src/arena-navigation.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {evaluatePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();

test('a real Timber Thunder blow keeps its launch without tearing the airborne Bowman ankle',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',71,true,'timber');
  const match=new BoxingMatch(lab,true),controllers=[];
  for(const [i,kind,seed,z,yaw,team] of [[0,'bowman',71,-5.5,0,'red'],[1,'thunder',76,-1.5,Math.PI,'blue']]){
   const x=1.75,point=evaluatePlacement(lab,kind,v(x,lab.groundHeight(x,z),z),yaw).point;
   assert.ok(point);assert.equal(lab.addDummyAt(point,yaw,seed,team),i);
   controllers.push(new ActiveRagdollController(lab,i));match.addFighter(i);
   assert.ok(kind==='bowman'?match.bows.equip(i):match.equipThunder(i));
  }
  let hit=null,travel=0,airborne=0;
  for(let n=1;n<=255;n++){
   match.withOpponentPosePhase(()=>{
    match.preparePickups(null);match.prepareRoam(true,null);
    withCorpseStepGeometry(lab,()=>withControllerHeadPositions(lab,()=>{
     for(const c of controllers){
      const i=c.unit;
      c.step({combatFootSupport:match.usePlainTimberContacts(i),enabled:match.alive(i),recoveryEnabled:true,
       strength:match.power(i),idle:true,combatTarget:match.pickupTarget(i)??match.target(i,true),
       pickup:match.pickupReach(i),brawlPose:match.stance(i),defensiveLean:match.lean(i),goal:match.goal(i)});
     }
    }));
    match.beforeStep(controllers);
   });
   match.capturePhysics(true);lab.step(match.contactColliderGeometry());match.afterStep(controllers);lab.resolveDestruction(null,false);
   const p=lab.get('pelvis',0).body,at=p.translation();
   if(!hit&&match.health[0]<100){hit={n,health:match.health[0],at,speed:Math.hypot(p.linvel().x,p.linvel().z)};}
   if(hit&&n-hit.n<=15){
    travel=Math.max(travel,Math.hypot(at.x-hit.at.x,at.z-hit.at.z));
    if(!controllers[0].footGroundMask)airborne++;
   }
  }
  assert.ok(hit&&hit.n>=130&&hit.n<=145&&hit.health<96&&hit.speed>3,JSON.stringify(hit));
  assert.ok(travel>.85&&airborne>=8,JSON.stringify({travel,airborne}));
  assert.equal(lab.integrityRepairs,0,'a real blow must not force a separated rig to snap its joints back');
  assert.ok(lab.peakGap<.48,JSON.stringify({peakGap:lab.peakGap}));
 }finally{lab.dispose();}
});
