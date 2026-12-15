import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {corpseObstacles,lowObstacleAhead,routeAround,clearSegment} from '../src/arena-navigation.ts';
await RAPIER.init();
test('a committed Thunder swing continues despite transient facing and range changes',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.addDummyAt(v(0,0,0));l.addDummyAt(v(0,0,1.8),Math.PI);
 const m=new BoxingMatch(l,true),w=m.equipThunder(0),c=[new ActiveRagdollController(l,0),new ActiveRagdollController(l,1)];
 // Exercise the real phase controller independently of collision outcomes.
 const f=m.fighters[0],torso=l.get('torso',0);
 for(let i=0;i<11;i++)m.swingBat(0,1,f,w,torso,v(0,0,1),1.8,1);
 assert.ok(f.launchDir,'release begins within 183 ms');
 const phase=f.phase;const p=l.get('pelvis',1).body.translation();
 for(const part of l.units[1].values()){const q=part.body.translation();part.body.setTranslation(v(q.x+4-p.x,q.y,q.z),true);}
 m.beforeStep(c);assert.ok(f.phase>phase,'release must not restart on transient range change');
 for(let i=0;i<35;i++)m.swingBat(0,1,f,w,torso,v(0,0,1),1.8,1);
 assert.ok(f.serial>=1,'repeat swing within 0.6 seconds');
 }finally{l.dispose();}
});
test('corpse footprint blocks direct navigation and admits a detour',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true);l.addDummyAt(v(0,0,0));l.addDummyAt(v(0,0,2));l.limpUnits.add(1);
 for(const p of l.units[1].values()){const q=p.body.translation();p.body.setTranslation(v(q.y-1.2,.25,q.z),true);}
 const obs=corpseObstacles(l,0),a=v(0,0,0),b=v(0,0,4);assert.ok(obs.length>=5);assert.equal(clearSegment(a,b,obs),false);
 const path=routeAround(a,b,obs);assert.ok(path.length>1);let prev=a;for(const p of path){assert.ok(clearSegment(prev,p,obs));prev=p;}
 assert.ok(lowObstacleAhead(l,0,v(0,1.2,1.4),v(0,0,1)));
 }finally{l.dispose();}
});
test('walking uses bounded landing targets and rounded foot colliders',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const c=new ActiveRagdollController(l);
 for(let i=0;i<120;i++){c.step();l.step();}
 const start=l.get('pelvis').body.translation();let targets=0,maxReach=0;
 for(let i=0;i<360;i++){c.step({goal:v(0,0,6),combatTarget:v(0,1.6,6),brawlPose:'ready'});
  if(c.swingEnd&&c.swingIndex>=0){targets++;if(c.stepPhase<.12){const p=l.get('pelvis').body.translation();maxReach=Math.max(maxReach,Math.hypot(c.swingEnd.x-p.x,c.swingEnd.z-p.z));}}
  l.step();
 }
 console.log('SHORT_STEP',JSON.stringify({targets,maxReach,progress:l.get('pelvis').body.translation().z-start.z}));
 assert.ok(targets>0);assert.ok(maxReach<.56);assert.ok(l.get('left foot').collider.shapeType()===RAPIER.ShapeType.RoundCuboid);
 }finally{l.dispose();}
});
