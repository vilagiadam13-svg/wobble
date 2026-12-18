import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {GALLERY_GRADES,gradePoint} from '../src/reference-galleries.ts';
import {evaluatePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();

test('a loaded Knight from a legal platform position reaches the Timber right-stair exit',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'timber');
  const g=GALLERY_GRADES.find(g=>g.name==='right stair'),from=gradePoint(g,0),b=gradePoint(g,1),dx=b.x-from.x,dz=b.z-from.z,run=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
  const x=16.8,z=-6.8,verdict=evaluatePlacement(l,'footman',v(x,l.supportHeight(x,z,4),z),yaw);
  assert.ok(verdict.point,'must use a valid current catalog spot');
  const id=l.addDummyAt(verdict.point,yaw,167,'red'),c=new ActiveRagdollController(l,id),m=new BoxingMatch(l,true);
  const w=m.equipFootmanWeapons(id);assert.ok(w);assert.ok(footmanArmor(l).equip(id));
  function step(goal){
   c.step({goal,idle:true});m.manualStep();m.capturePhysics(true);l.step();m.afterStep([c]);l.resolveDestruction(null,false);
  }
  for(let n=0;n<45;n++)step(null);
  const goal=v(b.x+dx/run*1.1,0,b.z+dz/run*1.1);
  let arrived=false,unforced=0,previous=c.state;
  for(let i=0;i<1750;i++){
   step(goal);const p=l.get('pelvis',id).body.translation();
   if(c.state==='fallen'&&previous!=='fallen')unforced++;previous=c.state;
   const along=((p.x-from.x)*dx+(p.z-from.z)*dz)/run;
   if(along>run+.15&&Math.abs(p.y-b.y-1.1)<.45){arrived=true;break;}
  }
  assert.equal(arrived,true);assert.equal(unforced,0);assert.equal(l.integrityRepairs,0);
  assert.ok(w.shield.joint?.isValid()&&w.sword.joint?.isValid());
 }finally{l.dispose();}
});
