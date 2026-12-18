import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {evaluatePlacement} from '../src/sandbox-catalog.ts';
import {knightCrossfireWaves,knightCrossfireLineup,makeSecondaryGuardObserver} from '../scripts/knight-secondary-fixture.mjs';
await RAPIER.init();
function fixture(arena){
 const lab=new RagdollLab();lab.reset('standing',42,true,arena);
 const match=new BoxingMatch(lab,true),controllers=[];
 for(const a of knightCrossfireLineup(arena)){
  const {point}=evaluatePlacement(lab,a.kind,v(a.x,lab.groundHeight(a.x,a.z),a.z),a.yaw);assert.ok(point);
  const i=lab.addDummyAt(point,a.yaw,a.seed,a.team);
  assert.notEqual(i,null);
  controllers[i]=new ActiveRagdollController(lab,i);match.addFighter(i);
  if(a.kind==='footman'){assert.ok(match.equipFootmanWeapons(i));assert.ok(footmanArmor(lab).equip(i));}
  lab.spreadSpawn(i);
 }
 lab.collapse();return {lab,match,controllers};
}
for(const arena of ['grid','timber'])test('a close second sword actually hits the planted Knight shield in '+arena,()=>{
 const {lab,match,controllers}=fixture(arena),observer=makeSecondaryGuardObserver(lab,match);
 try{
  for(let n=0;n<knightCrossfireWaves[arena].cap&&!match.finished;n++){
   match.preparePickups();match.prepareRoam(true);
   for(const c of controllers){const i=c.unit;if(lab.units[i]?.size)c.step({combatFootSupport:match.usePlainTimberContacts(i),enabled:match.alive(i),strength:match.power(i),idle:true,walkPace:match.bows.walkPace(i),combatTarget:match.target(i,true),pickup:match.pickupReach(i),brawlPose:match.stance(i),defensiveLean:match.lean(i),goal:match.goal(i)});}
   match.beforeStep(controllers);observer.before();
   match.capturePhysics(true);lab.step();match.afterStep(controllers);observer.after();
   match.removeDefeated(null,true);lab.resolveDestruction();
  }
  const r=observer.report();
  assert.ok(r.attempts.length>0&&r.parries.length>0&&r.hits>0&&r.active>0,JSON.stringify(r));
  assert.ok(r.parries.every(p=>p.attacker!==p.nearest&&p.actual&&p.cue===1),JSON.stringify(r));
  assert.equal(r.repairs,0);assert.ok(r.peakGrip<.12);
 }finally{lab.dispose();}
});
test('no side guard against untelegraphed, allied, or rear attacks, nor during own committed attack',()=>{
 const {lab,match,controllers}=fixture('grid');
 try{
  const [f,,enemy]=match.fighters,w=lab.footmanWeapons.get(0),part=lab.get('torso',2);
  // Selection fixture only; the two dynamic fights above measure actual solver events.
  controllers[0].supportCount=2;
  const check=()=>match.plantedSecondaryGuard(0,1,f,w,1,controllers[0],[2],match.fighters);
  Object.assign(enemy,{action:'strike',phase:.31,serial:8,targetId:0,knightMove:'thrust'});
  assert.equal(check(),false,'an active strike is too late to begin reacting');
  Object.assign(enemy,{action:'windup',phase:.16});
  Object.assign(f,{knightMove:'slash',action:'strike',phase:.32});
  assert.equal(check(),false,'do not snap out of a committed swing');
  Object.assign(f,{knightMove:null,action:'guard',phase:0});
  const p=part.body.translation();part.body.setTranslation(v(0,p.y,-1.45),true);
  assert.equal(check(),false,'the Knight has no eyes behind his head');
  part.body.setTranslation(v(.6,p.y,1.4),true);
  lab.teams.set(2,'red');
  match.beforeStep(controllers);
  assert.equal(f.knightGuard,undefined,'friendly blades never nominate a parry target');
 }finally{lab.dispose();}
});
