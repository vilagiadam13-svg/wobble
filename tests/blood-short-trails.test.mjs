import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BloodShortTrails} from '../src/blood-short-trails.ts';
import {BloodGroundMarks} from '../src/blood-ground-marks.ts';
import {creekCenter} from '../src/timber-terrain.ts';
await RAPIER.init();

function receipt(part,kind='blade',damage=20){
 return {flesh:{part,kind,damage,point:part.current.p,outward:v(1,0,0)}};
}
function move(part,x,y=part.current.p.y,z=part.current.p.z){
 part.current={p:v(x,y,z),q:part.current.q};
}

test('strong exposed hit yields up to four well-spaced drops and nothing on the spot',()=>{
 const lab=new RagdollLab(),trails=new BloodShortTrails();
 try{
  lab.reset('standing',42);
  const p=lab.get('pelvis',0),f=lab.get('torso',0),points=[],drop=(point,tick)=>{points.push({point,tick});return true;};
  for(let n=1;n<=180;n++){
   move(p,Math.sin(n*.17)*.09);
   trails.step(lab,n,n===1?[receipt(f)]:[],'standard',false,drop);
  }
  assert.equal(points.length,0);assert.equal(trails.tracking,0);
  move(p,0);
  for(let n=181;n<=330;n++){
   move(p,(n-181)*.042);
   trails.step(lab,n,n===181?[receipt(f)]:[],'standard',false,drop);
   trails.step(lab,n,[],'standard',false,drop);
  }
  assert.equal(points.length,4);assert.equal(trails.tracking,0);
  for(let i=1;i<points.length;i++){
   assert.ok(points[i].point.x-points[i-1].point.x>=.55);
   assert.ok(points[i].tick-points[i-1].tick>=16);
  }
 }finally{lab.dispose();}
});

test('weak and blunt contacts are ignored; teleports, retired rigs and Off cannot emit',()=>{
 const lab=new RagdollLab(),trails=new BloodShortTrails(),no=()=>{throw Error('must not drop');};
 try{
  lab.reset('standing',42);
  let p=lab.get('pelvis',0),f=lab.get('torso',0);
  trails.step(lab,1,[receipt(f,'blade',12),receipt(f,'blunt',30)],'standard',false,no);
  assert.equal(trails.tracking,0);
  trails.step(lab,2,[receipt(f)],'off',false,no);assert.equal(trails.tracking,0);
  trails.step(lab,3,[receipt(f)],'standard',false,no);assert.equal(trails.tracking,1);
  move(p,3);trails.step(lab,4,[],'standard',false,no);assert.equal(trails.tracking,0);
  trails.clear();trails.step(lab,5,[receipt(f)],'standard',false,no);
  lab.removeDummy(0);
  assert.equal(lab.addDummyAt(v(5,0,0)),0);
  p=lab.get('pelvis',0);move(p,6);
  trails.step(lab,6,[receipt(f)],'standard',false,no);assert.equal(trails.tracking,0);
  f=lab.get('torso',0);trails.step(lab,7,[receipt(f)],'standard',false,no);
  assert.equal(trails.tracking,1);
  lab.limpUnits.add(0);trails.step(lab,8,[],'standard',false,no);assert.equal(trails.tracking,0);
 }finally{lab.dispose();}
});

test('shared ground batch accepts quiet trail drops, but not river or a fall from height',()=>{
 const lab=new RagdollLab(),marks=new BloodGroundMarks();
 try{
  lab.reset('standing',42,true,'grid');lab.world.step();
  assert.ok(marks.emitTrail(lab,v(0,1.3,0),1,true));
  assert.equal(marks.emitTrail(lab,v(0,2.1,0),2,true),false);
  assert.equal(marks.trailQueued,1);assert.equal(marks.active,0);
  marks.advance(.09);marks.advance(.08);assert.equal(marks.active,1);
  for(let i=0;i<60;i++)marks.advance(.1);
  assert.equal(marks.trailQueued,0);
  lab.reset('standing',42,true,'timber');lab.world.step();
  assert.equal(marks.emitTrail(lab,v(-7,1.2,creekCenter(-7)),3,false),false);
  assert.equal(marks.trailQueued,0);
 }finally{lab.dispose();}
});

test('reducing detail mid-trail cannot leave more than two dots',()=>{
 const lab=new RagdollLab(),trails=new BloodShortTrails();
 try{
  lab.reset('standing',42);
  const p=lab.get('pelvis',0),f=lab.get('torso',0);
  let emitted=0;
  for(let n=1;n<=120;n++){
   move(p,(n-1)*.056);
   trails.step(lab,n,n===1?[receipt(f)]:[],'standard',n>=34,()=>{emitted++;return true;});
  }
  assert.equal(emitted,2);assert.equal(trails.tracking,0);
 }finally{lab.dispose();}
});
