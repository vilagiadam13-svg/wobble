import test from 'node:test';
import assert from 'node:assert/strict';
import {galleryRoute} from '../src/gallery-navigation.ts';
import {GALLERY_GRADES,gradeStart} from '../src/reference-galleries.ts';
const goal={x:7.3,y:3.25,z:-12.1};
test('sharp right stair junction retains landing center until incoming corridor is aligned',()=>{
 const g=GALLERY_GRADES.find(g=>g.name==='right stair'),start=gradeStart(g),high=g.high;
 const t=.28,point={x:high.x+(start.x-high.x)*t,y:high.y,z:high.z+(start.z-high.z)*t};
 const route=galleryRoute(point,goal,true);
 assert.ok(route?.onDeck);assert.deepEqual(route.waypoint,high);
 const aligned={x:high.x+(start.x-high.x)*.07,y:high.y,z:high.z+(start.z-high.z)*.07};
 const next=galleryRoute(aligned,goal,true);
 assert.ok(next?.onDeck);assert.ok(Math.hypot(next.waypoint.x-high.x,next.waypoint.z-high.z)>.78,'aligned turn can proceed onto outgoing deck');
});

import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {terrainHeight} from '../src/timber-terrain.ts';
await RAPIER.init();
test('trace real uneven-terrain battle approach and damage before movement gate',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');
  const a=l.addDummyAt(v(0,terrainHeight(0,-7),-7),0,841,'red'),b=l.addDummyAt(v(0,terrainHeight(0,-1),-1),Math.PI,166,'blue');
  const m=new BoxingMatch(l,true),cs=[new ActiveRagdollController(l,a),new ActiveRagdollController(l,b)];
  const origins=cs.map(c=>l.get('pelvis',c.unit).body.translation()),travel=[0,0],trace=[],impacts=[];
  let physical=[];
  const read=m.physical.read.bind(m.physical);
  m.physical.read=lab=>{const hits=read(lab);physical=hits.map(h=>({unit:h.part.unit,key:h.key,zone:h.part.def.name,damage:h.damage,speed:h.speed,impulse:h.impulse}));return hits;};
  for(let i=0;i<1800;i++){
   m.preparePickups();m.prepareRoam(true);
   const goals=cs.map(c=>m.goal(c.unit)),prior=[...m.health];
   for(const c of cs)c.step({enabled:m.alive(c.unit),strength:m.power(c.unit),idle:true,goal:goals[c.unit],combatTarget:m.target(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
   m.beforeStep(cs);m.capturePhysics();l.step();physical=[];m.afterStep(cs);l.resolveDestruction();
   const states=cs.map(c=>{const p=l.get('pelvis',c.unit).body.translation(),o=origins[c.unit];travel[c.unit]=Math.max(travel[c.unit],Math.hypot(p.x-o.x,p.z-o.z));return {p,goal:goals[c.unit],state:c.state,walking:c.walking,support:c.supportCount,swing:c.swingIndex,walkSpeed:c.walkSpeed,action:m.fighters[c.unit].action,hp:m.health[c.unit]};});
   if(i%30===0&&i<900)trace.push({tick:i+1,states});
   if(prior.some((hp,j)=>hp!==m.health[j]))impacts.push({tick:i+1,prior,health:[...m.health],zone:m.lastZone,damage:m.lastDamage,physical,states});
   if((m.hits>0||m.physicalHits>0)&&travel.every(d=>d>1))break;
   if(!m.alive(a)||!m.alive(b))break;
  }
  console.log('UNEVENTERRAIN_APPROACH_TRACE',JSON.stringify({travel,impacts,trace}));
  assert.ok(trace.length>0&&trace.every(t=>t.states.every(s=>Object.values(s.p).every(Number.isFinite))));
 }finally{l.dispose();}
});
