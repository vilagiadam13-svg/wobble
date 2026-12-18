import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,add,sub,rotate,snapshot,v} from '../src/ragdoll.ts';
await RAPIER.init();
function rawGap(lab){
 return lab.joints.reduce((max,j)=>{
  const a=add(j.a.body.translation(),rotate(j.la,j.a.body.rotation()));
  const b=add(j.b.body.translation(),rotate(j.lb,j.b.body.rotation()));
  const d=sub(a,b);
  return Math.max(max,Math.hypot(d.x,d.y,d.z));
 },0);
}
test('a healthy settled rig publishes exact body snapshots and joint gaps without redundant pose reads',()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing');lab.addDummy('standing',true);
  for(let i=0;i<120;i++)lab.step();
  const head=lab.get('head'),torso=lab.get('torso');
  let headReads=0,torsoReads=0;
  const h=head.body.rotation.bind(head.body),t=torso.body.rotation.bind(torso.body);
  head.body.rotation=()=>{headReads++;return h();};
  torso.body.rotation=()=>{torsoReads++;return t();};
  const prior=head.current,peak=lab.peakGap;
  lab.step();
  assert.ok(headReads<=3&&torsoReads<=3,{headReads,torsoReads});
  assert.equal(lab.integrityRepairs,0);
  assert.strictEqual(head.previous,prior);
  for(const p of lab.parts)assert.deepEqual(p.current,snapshot(p.body));
  assert.equal(lab.currentGap,rawGap(lab));assert.equal(lab.peakGap,Math.max(peak,rawGap(lab)));
 }finally{lab.dispose();}
});
test('a truly separated rig refreshes its previous/current pose and publishes only the repaired gap',()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing');lab.addDummy('standing',true);
  const a=lab.get('head',0),b=lab.get('head',1),prior=b.current;
  const step=lab.world.step.bind(lab.world);
  lab.world.step=(...args)=>{
   step(...args);
   a.body.setTranslation(add(a.body.translation(),v(2.5,0,0)),true);
  };
  lab.step();
  assert.equal(lab.integrityRepairs,1);
  assert.notStrictEqual(a.previous,a.current);
  assert.deepEqual(a.previous,a.current);
  assert.strictEqual(b.previous,prior);
  for(const p of lab.parts)assert.deepEqual(p.current,snapshot(p.body));
  assert.equal(lab.currentGap,rawGap(lab));assert.ok(lab.peakGap<.15,'pre-repair gap does not leak to telemetry');
 }finally{lab.dispose();}
});
