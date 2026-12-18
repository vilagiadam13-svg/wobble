import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {planCrowdTrial} from '../src/demo-battle.ts';
await RAPIER.init();
const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const a=footmanArmor(l),m=new BoxingMatch(l,true),plan=planCrowdTrial(l);
 assert.equal(plan.length,16);
 for(const x of plan){
  const i=l.addDummyAt(x.point,x.yaw,x.seed,x.team);assert.notEqual(i,null);
  m.addFighter(i);
  if(['footman','ram'].includes(x.kind)){m.equipFootmanWeapons(i,x.kind==='ram');a.equip(i,x.kind==='ram');}
  if(x.kind==='thunder')m.equipThunder(i);
  if(x.kind==='fist')m.equipFist(i);
 }
 for(let n=0;n<6;n++){l.step();l.resolveDestruction();}
 l.destruction.capture(l);
 for(let i=0;i<80;i++){a.capture();a.capture(l.destruction);}
 const results={own:[],shared:[]},count=500;
 let same=0;
 for(const kind of ['own','shared','shared','own','shared','own','own','shared']){
  const start=performance.now();
  for(let n=0;n<count;n++)a.capture(kind==='shared'?l.destruction:undefined);
  results[kind].push((performance.now()-start)/count);
  same=a.poses.size;
 }
 console.log('IMPACT_CAPTURE_REUSE_AUDIT',JSON.stringify({bodies:a.motions.size,armorColliders:same,repeatsPerSample:count,msEach:results,repairs:l.integrityRepairs}));
}finally{l.dispose();}
