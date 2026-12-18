import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {galleryRoute} from '../src/gallery-navigation.ts';
import {ArenaNavigation} from '../src/arena-navigation.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {GALLERY_GRADES,gradePoint} from '../src/reference-galleries.ts';
import {evaluatePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();

test('keeps an adjacent flat exit only inside the same landing corridor',()=>{
 const goal=v(8.3164,0,-4.41),approach=v(15.10,3.275,-6.04),stepBack=v(14.953,3.275,-6.027);
 const prior=galleryRoute(approach,goal,true).waypoint,ordinary=galleryRoute(stepBack,goal,true);
 assert.notDeepEqual(ordinary.waypoint,prior);
 assert.equal(galleryRoute(stepBack,goal,true,prior).waypoint,prior);
 assert.deepEqual(galleryRoute(stepBack,goal,true,{...prior}),ordinary);
 // Moving far back, onto another platform or to a different elevation
 // invalidates any memory of the old landing.
 for(const start of [v(14.9,3.275,-6.52),v(14.95,3.875,-6.027),v(-11.5,3.25,-9.75)])
  assert.deepEqual(galleryRoute(start,goal,true,prior),galleryRoute(start,goal,true));
});

test('discards the stalled corner lock when the manual goal changes or is disabled',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'timber');
  const goal=v(8.3164,0,-4.41),newGoal=v(8.317,0,-4.41);
  const approach=v(15.10,4.46,-6.04),stepBack=v(14.953,4.46,-6.027);
  const fresh=new ArenaNavigation();
  const ordinary=fresh.steer(l,stepBack,goal,.02,-1,false);
  const waiting=new ArenaNavigation(),advanced=waiting.steer(l,approach,goal,.02,-1,true);
  for(let i=0;i<80;i++)waiting.steer(l,approach,goal,.02,-1,true);
  assert.notDeepEqual(ordinary,advanced);
  assert.deepEqual(waiting.steer(l,stepBack,goal,.02,-1,true),advanced);
  assert.deepEqual(waiting.steer(l,stepBack,newGoal,.02,-1,true),ordinary);
  for(let i=0;i<80;i++)waiting.steer(l,approach,newGoal,.02,-1,true);
  assert.deepEqual(waiting.steer(l,stepBack,newGoal,.02,-1,false),ordinary);
 }finally{l.dispose();}
});

for(const [x,z,seed] of [[16.8,-6.8,927],[13.8,-7.4,71]])test('loaded Knight completes a formerly stuck legal right landing: '+seed,()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'timber');
  const g=GALLERY_GRADES.find(g=>g.name==='right stair'),from=gradePoint(g,0),b=gradePoint(g,1),dx=b.x-from.x,dz=b.z-from.z,run=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
  const verdict=evaluatePlacement(l,'footman',v(x,l.supportHeight(x,z,4),z),yaw);
  assert.ok(verdict.point,'must use a valid current catalog spot');
  const id=l.addDummyAt(verdict.point,yaw,seed,'red'),c=new ActiveRagdollController(l,id),m=new BoxingMatch(l,true);
  const w=m.equipFootmanWeapons(id);assert.ok(w);assert.ok(footmanArmor(l).equip(id));
  function step(goal){
   c.step({goal,manualGoal:!!goal,idle:true});m.manualStep();m.capturePhysics(true);l.step();m.afterStep([c]);l.resolveDestruction(null,false);
  }
  for(let n=0;n<45;n++)step(null);
  const goal=v(b.x+dx/run*1.1,0,b.z+dz/run*1.1);
  let arrived=false,unforced=0,previous=c.state;
  for(let i=0;i<1650;i++){
   step(goal);const p=l.get('pelvis',id).body.translation();
   if(c.state==='fallen'&&previous!=='fallen')unforced++;previous=c.state;
   const along=((p.x-from.x)*dx+(p.z-from.z)*dz)/run;
   if(along>run+.15&&Math.abs(p.y-b.y-1.1)<.45){arrived=true;break;}
  }
  assert.equal(arrived,true);assert.equal(unforced,0);assert.equal(l.integrityRepairs,0);
  assert.ok(w.shield.joint?.isValid()&&w.sword.joint?.isValid());
 }finally{l.dispose();}
});
