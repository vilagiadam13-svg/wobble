import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

test('private integrity scans use exact anchor arithmetic without changing owned endpoint values',()=>{
 const l=new RagdollLab();
 try{
  let peak=0,steps=0;
  for(const arena of ['grid','timber']){
   l.reset('standing',42,true,arena);peak=0;
   for(const [x,z,yaw] of [[-2,-4,-1.2],[1,1,1.55],[4,-4,-.78]])assert.notEqual(l.addDummyAt(v(x,l.groundHeight(x,z),z),yaw,42+l.units.length,'red'),null);
   const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i));
   for(let j=0;j<240;j++){
    if(j===55){
     const before=l.integrityRepairs,f=l.get('left foot',0),p=f.body.translation();
     f.body.setTranslation(v(p.x+1.9,p.y+.8,p.z),true);
     l.repairSeparatedRigs();
     assert.equal(l.integrityRepairs,before+1,'an intentionally separated rig still uses the real repair path');
    }
    for(const c of cs)c.step({goal:v(c.unit-1,0,3)});
    l.step();steps++;
    let max=0;
    for(const k of l.joints){
     const [a,b]=l.endpoints(k),before=JSON.stringify([a,b]);
     assert.equal(l.jointGap(k),Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
     assert.equal(JSON.stringify([a,b]),before,'scratch does not mutate or alias public anchor results');
     max=Math.max(max,l.jointGap(k));
    }
    assert.equal(l.currentGap,max);
    peak=Math.max(peak,max);
    assert.ok(l.peakGap>=peak);
   }
  }
  assert.equal(steps,480);
 }finally{l.dispose();}
});
