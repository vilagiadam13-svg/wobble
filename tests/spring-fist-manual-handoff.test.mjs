import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v,add,rotate,MAX_DUMMIES,MAX_WEAPON_SLOTS} from '../src/ragdoll.ts';
import {REST} from '../src/spring-fist.ts';
await RAPIER.init();
function sample(){
 const lab=new RagdollLab();lab.reset('standing',55,true,'grid');
 const id=lab.addDummyAt(v(0,0,0),0,55,'red'),m=new BoxingMatch(lab,true),controller=new ActiveRagdollController(lab,id);
 for(let n=0;n<115;n++){controller.step();lab.step();}
 const arm=lab.get('right hand',id).body,at=arm.translation(),q=arm.rotation(),point=add(at,v(.11,0,.03));
 const w=m.spawnLoose('fist',point,0);
 w.body.setRotation(q,true);w.glove.setRotation(q,true);w.glove.setTranslation(add(point,rotate(v(0,0,REST),q)),true);
 w.body.setLinvel(arm.linvel(),true);w.glove.setLinvel(arm.linvel(),true);lab.world.propagateModifiedBodyPositionsToColliders();
 return {lab,id,m,w,controller};
}
for(const glove of [false,true])test('gentle release of '+(glove?'the glove':'the launcher')+' hands over the same physical pair',()=>{
 const {lab,id,m,w,controller}=sample();
 try{
  const owner=w.owner,housing=w.body,rail=w.rail,physical=w.glove;
  const p=housing.translation(),g=physical.translation();
  assert.ok(m.returnReleasedSpring({...w.hand,body:glove?w.glove:w.body},[controller]));
  assert.equal(w.rail,rail);assert.equal(w.body,housing);assert.equal(w.glove,physical);assert.equal(w.owner,id);
  assert.deepEqual(w.body.translation(),p);assert.deepEqual(w.glove.translation(),g);assert.ok(w.joint?.isValid());
  assert.equal(lab.fists.has(owner),false);assert.equal(m.pickups,1);
 }finally{lab.dispose();}
});
for(const what of ['firing','separate glove','moving glove','occupied','unsupported'])test('a '+what+' Spring Fist cannot be passed to a hand',()=>{
 const {lab,id,m,w,controller}=sample();
 try{
  if(what==='firing')assert.ok(w.fire(v(0,0,1),true));
  if(what==='separate glove')w.glove.setTranslation(add(w.glove.translation(),rotate(v(0,0,.6),w.body.rotation())),true);
  if(what==='moving glove')w.glove.setLinvel(v(7,0,0),true);
  if(what==='occupied')assert.ok(m.equipThunder(id));
  if(what==='unsupported')controller.footGroundMask=0;
  assert.equal(m.returnReleasedSpring(w.hand,[controller]),false);assert.equal(w.joint,null);assert.equal(m.pickups,0);
 }finally{lab.dispose();}
});

test('a manually passed Spring Fist reuses a full loot pool slot without losing, moving or recharging the old bat',()=>{
 const {lab,id,m,w,controller}=sample();
 try{
  const bat=m.equipThunder(id);assert.ok(bat?.discharge());
  bat.drop();bat.body.setTranslation(v(3,1,1),true);bat.body.setLinvel(v(.1,.2,.3),true);
  lab.world.propagateModifiedBodyPositionsToColliders();
  const slot=w.owner,p=bat.body.translation(),velocity=bat.body.linvel(),charge=bat.charge;
  for(let i=MAX_DUMMIES+1;i<MAX_WEAPON_SLOTS;i++)assert.ok(m.spawnLoose('thunder',v(10,4+(i-MAX_DUMMIES)*2,10),0));
  assert.equal(m.spawnLoose('thunder',v(5,1,1),0),null);
  const count=lab.weapons.size+lab.fists.size;
  assert.ok(m.returnReleasedSpring(w.hand,[controller]));
  assert.equal(lab.fists.get(id),w);assert.equal(lab.weapons.get(slot),bat);
  assert.equal(bat.owner,slot);assert.ok(bat.body.isValid());assert.equal(bat.joint,null);
  assert.deepEqual(bat.body.translation(),p);assert.deepEqual(bat.body.linvel(),velocity);
  assert.equal(bat.charge,charge);assert.equal(lab.weapons.size+lab.fists.size,count);
 }finally{lab.dispose();}
});

test('detaching without moving the old bat out of the Wobbler does not enable a swap',()=>{
 const {lab,id,m,w,controller}=sample();
 try{
  const bat=m.equipThunder(id);bat.drop();
  assert.equal(m.returnReleasedSpring(w.hand,[controller]),false);
  assert.equal(lab.weapons.get(id),bat);assert.equal(w.joint,null);
 }finally{lab.dispose();}
});
