import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,sub,mulQ} from '../src/ragdoll.ts';
import {MouseGrab,localToWorld} from '../src/grab.ts';
await RAPIER.init();
const norm=p=>Math.hypot(p.x,p.y,p.z);
const angularDistance=(a,b)=>2*Math.acos(Math.min(1,Math.abs(a.x*b.x+a.y*b.y+a.z*b.z+a.w*b.w)));
for(const kind of ['crate','barrel','block'])test(kind+' pivots freely at mouse anchor and locks only after rotate',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');const p=l.spawnProp(kind,v(0,4,0));assert.ok(p);
  const local=v(p.def.size.x*.35,p.def.size.y*.32,0),grab=new MouseGrab(),start=localToWorld(p,local),initial=p.body.rotation();
  grab.begin(p,start);let angular=0,peakSpin=0;
  for(let i=0;i<180;i++){
   const t=i/60;grab.move(v(start.x+.65*Math.sin(5*t),start.y+.25*Math.sin(3*t),start.z+.55*Math.sin(4*t)));
   grab.step();l.step();angular=Math.max(angular,angularDistance(p.body.rotation(),initial));peakSpin=Math.max(peakSpin,norm(p.body.angvel()));
  }
  assert.ok(angular>.35,'off-centre physical grip must not freeze orientation');
  assert.ok(peakSpin>1&&peakSpin<180);
  const before=p.body.rotation(),axis=v(0,0,1),angle=Math.PI/3,desired=mulQ({x:0,y:0,z:Math.sin(angle/2),w:Math.cos(angle/2)},before);
  grab.rotateHeld(axis,angle);const target=v(1,4,0);grab.move(target);
  for(let i=0;i<180;i++){grab.step();l.step();}
  const error=norm(sub(localToWorld(p,local),target)),rotationError=angularDistance(p.body.rotation(),desired);
  console.log('FREE_GRAB',JSON.stringify({kind,angular,peakSpin,error,rotationError,settledSpin:norm(p.body.angvel())}));
  assert.ok(error<.24&&rotationError<.20&&norm(p.body.angvel())<.7,'explicit rotation must hold target angle and anchor');
  const velocity=p.body.linvel(),omega=p.body.angvel();grab.release();assert.deepEqual(p.body.linvel(),velocity);assert.deepEqual(p.body.angvel(),omega);
  // A new grab is free again, not a lingering rotation constraint.
  grab.begin(p,localToWorld(p,local));const q=p.body.rotation();for(let i=0;i<90;i++){grab.move(v(1+.6*Math.sin(i/8),4,.5*Math.cos(i/8)));grab.step();l.step();}
  assert.ok(angularDistance(q,p.body.rotation())>.15);
 }finally{l.dispose();}
});
