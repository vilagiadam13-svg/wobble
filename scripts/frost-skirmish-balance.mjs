import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RagdollLab} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {planDemoBattle,planFrostSkirmish} from '../src/demo-battle.ts';

await RAPIER.init();
const limit=1200;
function play(arena,seed,frost){
 const lab=new RagdollLab();lab.reset('standing',seed,true,arena);
 const match=new BoxingMatch(lab,true),controllers=[];
 const result={arena,seed,kit:frost?'frost':'classic',shots:0,arrowHits:0,totalHits:0,arrowCounters:0,chills:0,freezes:0,thaws:0,duration:0,repairs:0,red:0,blue:0};
 try{
  const placements=(frost?planFrostSkirmish:planDemoBattle)(lab);
  assert.equal(placements?.length,6);
  for(const p of placements){
   const i=lab.addDummyAt(p.point,p.yaw,p.seed,p.team);assert.ok(i!==null);
   controllers[i]=new ActiveRagdollController(lab,i);match.addFighter(i);
   if(p.kind==='footman'){assert.ok(match.equipFootmanWeapons(i));assert.ok(footmanArmor(lab).equip(i));}
   if(p.kind==='bowman'||p.kind==='frost-bowman')assert.ok(match.bows.equip(i,frost?'frost':'classic'));
   if(p.kind==='fist')assert.ok(match.equipFist(i));
   if(p.kind==='powder')assert.ok(match.powder.equip(i));
   if(p.kind==='thunder')assert.ok(match.equipThunder(i));
   lab.spreadSpawn(i);
  }
  lab.collapse();
  const bow=[...match.bows.units.values()][0];
  for(let n=0;n<limit;n++){
   match.preparePickups();match.prepareRoam(true);
   for(const c of controllers){const i=c.unit;if(!lab.units[i]?.size)continue;c.step({combatFootSupport:match.usePlainTimberContacts(i),enabled:match.alive(i),recoveryEnabled:true,strength:match.power(i),walkPace:match.bows.walkPace(i),idle:true,combatTarget:match.pickupTarget(i)??match.target(i,true),pickup:match.pickupReach(i),brawlPose:match.stance(i),defensiveLean:match.lean(i),goal:match.goal(i)});}
   match.beforeStep(controllers,1,null);match.capturePhysics(true);lab.step();match.afterStep(controllers);match.removeDefeated(null,true);lab.resolveDestruction();
   for(const e of match.bows.takeEvents()){
    if(e.cue==='frost-hit')result.chills++;
    if(e.cue==='frost-freeze')result.freezes++;
    if(e.cue==='frost-thaw')result.thaws++;
    if(e.cue==='metal'||e.cue==='wood'||e.cue==='stone')result.arrowCounters++;
   }
  }
  Object.assign(result,{shots:bow.shots,arrowHits:match.arrowHits,totalHits:match.hits,duration:lab.simulationTick,repairs:lab.integrityRepairs,red:match.teamCounts.red,blue:match.teamCounts.blue});
  console.log('FROST_MIXED '+JSON.stringify(result));return result;
 } finally{lab.dispose();}
}
const receipts=[];
for(const arena of ['grid','timber'])for(const seed of [42,167])for(const frost of [false,true])receipts.push(play(arena,seed,frost));
assert.ok(receipts.every(r=>r.totalHits>0&&r.shots>0&&r.repairs===0&&r.thaws<=r.freezes));
assert.ok(receipts.filter(r=>r.kit==='classic').every(r=>!r.chills&&!r.freezes&&!r.thaws));
assert.ok(receipts.some(r=>r.kit==='frost'&&r.chills>0));
console.log('FROST_MIXED_COMPLETE');
