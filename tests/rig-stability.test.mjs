import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {MouseGrab} from '../src/grab.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();
test('violent repeated head, hand and foot dragging cannot tear a rig apart',()=>{
 for(const name of ['head','left hand','left foot']){
  const l=new RagdollLab();try{
   l.reset('standing',42,true,'timber');const id=l.addDummyAt(v(0,0,-3),0,42),c=new ActiveRagdollController(l,id),g=new MouseGrab(),p=l.get(name,id);g.begin(p,p.body.translation(),'timber');
   for(let i=0;i<600;i++){
    const t=i/60;g.move(v(Math.sin(t*7)*17,3+Math.sin(t*5)*3,Math.cos(t*9)*17));
    c.step({idle:true,grabbedPart:g.part});g.step();l.step();
    assert.ok(l.currentGap<.481,name+' separated');for(const p of l.parts){assert.ok(Object.values(p.current.p).every(Number.isFinite));const a=p.body.linvel(),b=p.body.angvel();assert.ok(Math.hypot(a.x,a.y,a.z)<60.01);assert.ok(Math.hypot(b.x,b.y,b.z)<180.01);}
   }
   g.release();for(let i=0;i<120;i++)l.step();assert.equal(l.joints.length,14);assert.ok(l.currentGap<.481);
  }finally{l.dispose();}
 }
});
test('grossly divergent anatomical anchors are repaired without deleting the unit',()=>{
 const l=new RagdollLab();try{
  l.reset('standing');const p=l.get('left hand'),a=p.body.translation();p.body.setTranslation(v(a.x+4,a.y,a.z),true);p.body.setLinvel(v(300,0,0),true);
  l.step();assert.ok(l.currentGap<.481);assert.equal(l.joints.length,14);assert.equal(l.dummyCount,1);
 }finally{l.dispose();}
});
test('walking on elevated timber deck does not damage the fighter',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');const id=l.addDummyAt(v(-11,3.25,-9.6),0,42),c=new ActiveRagdollController(l,id),m=new BoxingMatch(l,true);
  for(let i=0;i<1000;i++){c.step({goal:v(-14.65,3.25,-10.6),idle:true});m.manualStep();m.capturePhysics();l.step();m.afterStep([c]);}
  assert.equal(m.health[id],100);assert.equal(m.physicalHits,0);assert.ok(l.get('pelvis',id).body.translation().x<-13);
 }finally{l.dispose();}
});
test('a hard impact against a fixed wall still causes damage',()=>{
 const l=new RagdollLab();try{
  l.reset('standing');l.setGravity(0);const m=new BoxingMatch(l,true);
  const wall=l.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(2,1.3,0));
  l.staticColliders.push(l.world.createCollider(RAPIER.ColliderDesc.cuboid(.2,2,2),wall));
  for(const p of l.parts)p.body.setLinvel(v(8,0,0),true);
  for(let i=0;i<60;i++){m.manualStep();m.capturePhysics();l.step();m.afterStep();}
  assert.ok(m.health[0]<100);assert.ok(m.physicalHits>0);
 }finally{l.dispose();}
});
