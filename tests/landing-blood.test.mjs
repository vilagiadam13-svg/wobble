import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {MouseGrab} from '../src/grab.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {BloodImpactFX} from '../src/blood-impact-fx.ts';
import {BloodGroundMarks} from '../src/blood-ground-marks.ts';
import {creekCenter} from '../src/timber-terrain.ts';
await RAPIER.init();

function drop({height,armored=false,level='standard',water=false,part='left foot'}){
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'timber');
  const x=0,z=water?creekCenter(x)+.25:-3.2;
  const unit=lab.addDummyAt(v(x,lab.groundHeight(x,z),z),0,42,'red'),m=new BoxingMatch(lab,true),g=new MouseGrab();
  if(armored)assert.ok(footmanArmor(lab).equip(unit));
  const stable=height<1?new ActiveRagdollController(lab,unit):null;
  const held=lab.get(part,unit),stains=new BloodGroundMarks(),particles=new BloodImpactFX(),landings=[];
  let peak=0,ground=0,tick=0;
  const step=()=>{
   tick++;g.step();if(stable)stable.step({grabbed:!!g.part,grabbedPart:g.part});m.manualStep();m.capturePhysics(true);lab.step(m.contactColliderGeometry());m.afterStep(undefined,g.part);lab.resolveDestruction(null,false);
   const frame=m.frameImpacts;
   for(const hit of frame){if(hit.sound==='fall')landings.push({damage:hit.power,kind:hit.flesh?.kind,where:hit.flesh?.part.def.name,at:hit.flesh?.point});}
   stains.emitFrame(lab,tick,frame,level);particles.emitFrame(tick,frame,level);
   stains.advance(1/60);particles.advance(1/60);
   peak=Math.max(peak,particles.active);ground=Math.max(ground,stains.active);
  };
  if(!water)for(let k=0;k<20;k++)step();
  const p=held.body.translation();g.begin(held,p,lab.arena);
  for(let k=0;k<125;k++){
   const u=Math.min(1,k/66),e=u*u*(3-2*u);
   g.move(v(p.x,p.y+height*e,p.z));
   step();
  }
  g.release();
  for(let k=0;k<145;k++)step();
  const state=[m.health[unit],m.physicalHits,lab.integrityRepairs,...lab.parts.flatMap(p=>[p.current.p,p.current.q])];
  return {state,landings,peak,ground};
 }finally{lab.dispose();}
}
test('real grip lift and hard exposed landing leave a visible mark without affecting physics',()=>{
 const on=drop({height:5}),off=drop({height:5,level:'off'}),low=drop({height:5,level:'low'});
 assert.ok(on.state[0]<100,JSON.stringify(on.landings));
 assert.ok(on.landings.some(h=>h.kind==='slam'&&['head','torso'].includes(h.where)&&h.at.y>=-.2),JSON.stringify(on.landings));
 assert.ok(on.peak>=5&&on.peak<=48&&on.ground>=1);
 assert.ok(low.peak>=3&&low.peak<on.peak&&low.ground>=1);
 assert.deepEqual(on.state,off.state);assert.deepEqual(low.state,off.state);
 assert.deepEqual([off.peak,off.ground],[0,0]);
});
test('short falls, armor, and water do not get a dry exposed-slam accent',()=>{
 for(const scene of [{height:.18},{height:5,armored:true},{height:5,water:true}]){
  const r=drop(scene);
  assert.ok(!r.landings.some(h=>h.kind==='slam'),JSON.stringify({scene,landings:r.landings}));
  assert.deepEqual([r.peak,r.ground],[0,0]);
 }
});
