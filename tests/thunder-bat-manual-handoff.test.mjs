import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v,add,mulQ} from '../src/ragdoll.ts';
import {GRIP_ROTATION} from '../src/thunder-bat.ts';
await RAPIER.init();
function fixture(existing=false){
 const lab=new RagdollLab();lab.reset('standing',42,true,'grid');
 const id=lab.addDummyAt(v(0,0,0),0,42,'red'),m=new BoxingMatch(lab,true),controller=new ActiveRagdollController(lab,id);
 if(existing){assert.ok(m.equipThunder(id));m.lab.weapons.get(id).drop();}
 for(let n=0;n<115;n++){controller.step();lab.step();}
 const arm=lab.get('right hand',id).body,point=add(arm.translation(),v(.12,0,.02)),q=mulQ(arm.rotation(),GRIP_ROTATION);
 const bat=existing?m.lab.weapons.get(id):m.spawnLoose('thunder',point,0);
 assert.ok(bat);
 const position=()=>{
  bat.body.setTranslation(point,true);bat.body.setRotation(q,true);
  bat.body.setLinvel(arm.linvel(),true);bat.body.setAngvel(v(0,0,0),true);
  lab.world.propagateModifiedBodyPositionsToColliders();
 };
 position();
 return {lab,id,m,controller,arm,point,bat,position};
}
for(const existing of [false,true])test('intentional close release passes the same Thunder Bat body '+(existing?'back to its owner':'to a free hand'),()=>{
 const {lab,id,m,bat,controller}=fixture(existing);
 try{
  const owner=bat.owner,body=bat.body,q=body.rotation(),point=body.translation();
  const part={...bat.hand,body,unit:bat.owner},accepted=m.returnReleasedThunder(part,[controller]);
  assert.ok(accepted);
  assert.equal(bat.body,body);assert.deepEqual(body.translation(),point);assert.deepEqual(body.rotation(),q);
  if(accepted==='taking'){
   assert.equal(bat.joint,null);assert.ok(m.batGrasps.get(id)?.manual);
   for(let n=0;n<83&&!bat.joint;n++){
    controller.step();m.advanceManualBatHandoffs([controller],null,true,1);m.manualStep();lab.step();
   }
  }
  assert.ok(bat.joint?.isValid());assert.equal(bat.owner,id);assert.equal(m.pickups,1);
  assert.equal(m.lab.weapons.get(id),bat);
  if(owner!==id)assert.equal(m.lab.weapons.has(owner),false);
  assert.equal(m.returnReleasedThunder(bat.hand,[controller]),false);
 }finally{lab.dispose();}
});
for(const what of ['fast','occupied','unsupported','far'])test('a deliberate release cannot equip a '+what+' Thunder Bat',()=>{
 const {lab,id,m,bat,controller,point,arm}=fixture(false);
 try{
  switch(what){
   case 'fast':bat.body.setLinvel(v(3,0,0),true);break;
   case 'occupied':assert.ok(m.equipFist(id));break;
   case 'unsupported':controller.footGroundMask=0;break;
   case 'far':bat.body.setTranslation(add(point,v(1,0,0)),true);break;
  }
  assert.equal(m.returnReleasedThunder(bat.hand,[controller]),false);assert.equal(bat.joint,null);assert.equal(m.pickups,0);
 }finally{lab.dispose();}
});

test('a grabbed or cancelled tentative handoff releases its joint without arming anyone',()=>{
 const {lab,id,m,bat,controller}=fixture(false);
 try{
  assert.equal(m.returnReleasedThunder(bat.hand,[controller]),'taking');
  const g=m.batGrasps.get(id);assert.ok(g?.joint.isValid());
  assert.equal(m.advanceManualBatHandoffs([controller],bat.hand,true,1),0);
  assert.equal(g.joint.isValid(),false);assert.equal(bat.joint,null);
  assert.equal(m.returnReleasedThunder(bat.hand,[controller]),'taking');
  assert.equal(m.advanceManualBatHandoffs([controller],null,false,1),0);assert.equal(m.batGrasps.size,0);
 }finally{lab.dispose();}
});

test('a passed bat replaces a remote, detached Spring Fist while preserving its housing, glove and rail',()=>{
 const {lab,id,m,bat,controller}=fixture(false);
 try{
  const old=m.equipFist(id);assert.ok(old?.joint);old.drop();
  const d=v(3,0,1);old.body.setTranslation(add(old.body.translation(),d),true);
  old.glove.setTranslation(add(old.glove.translation(),d),true);
  lab.world.propagateModifiedBodyPositionsToColliders();
  const slot=bat.owner,rail=old.rail,housing=old.body,glove=old.glove;
  const accepted=m.returnReleasedThunder(bat.hand,[controller]);assert.ok(accepted);
  if(accepted==='taking'){
   assert.equal(lab.fists.get(id),old);
   for(let n=0;n<83&&!bat.joint;n++){
    const position=housing.translation(),g=glove.translation();
    controller.step();m.advanceManualBatHandoffs([controller],null,true,1);m.manualStep();
    if(bat.joint){assert.deepEqual(housing.translation(),position);assert.deepEqual(glove.translation(),g);break;}
    lab.step();
   }
  }
  assert.ok(bat.joint?.isValid());assert.equal(lab.weapons.get(id),bat);assert.equal(lab.fists.get(slot),old);
  assert.equal(old.owner,slot);assert.ok(rail.isValid());assert.equal(old.rail,rail);assert.equal(old.body,housing);assert.equal(old.glove,glove);
 }finally{lab.dispose();}
});
