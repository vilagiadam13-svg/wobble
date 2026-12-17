import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';

import {GALLERY_GRADES,gradePoint} from '../src/reference-galleries.ts';
await RAPIER.init();

test('production navigation climbs and exits all three yard galleries in both directions',()=>{

  for(const g of GALLERY_GRADES.filter(g=>g.low.y===0))for(const ascending of [true,false]){
   const l=new RagdollLab();try{
    l.reset('standing',42,true,'timber');
    const a=gradePoint(g,ascending?1:0),b=gradePoint(g,ascending?0:1),dx=b.x-a.x,dz=b.z-a.z,run=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz);
    const id=l.addDummyAt(a,yaw,42),c=new ActiveRagdollController(l,id);
    const goal=ascending?b:v(b.x+dx/run*1.1,0,b.z+dz/run*1.1);
    let reached=false,balanced=0,steps=0,progress=0;
    for(let i=0;i<1500;i++){
     c.step({goal,idle:true});l.step();steps++;
     const p=l.get('pelvis',id).body.translation(),along=((p.x-a.x)*dx+(p.z-a.z)*dz)/run;
     progress=Math.max(progress,along);if(c.state==='balancing')balanced++;
     if(along>(ascending?run-.75:run+.15)&&Math.abs(p.y-b.y-1.1)<.45){reached=true;break;}
    }
    console.log('GALLERY_NAV',JSON.stringify({name:g.name,ascending,progress,run,balanced,steps,reached,state:c.state}));
    assert.ok(reached,g.name+' must reach the destination support layer');
    assert.ok(balanced>steps*.9);assert.equal(c.state,'balancing');
   }finally{l.dispose();}
  }

});

test('production navigation connects disconnected elevated platforms via the yard',()=>{
 for(const [a,b] of [[v(-11,3.25,-9.6),v(-14,2.7,3.8)],[v(-7.3,3.25,-12.1),v(7.3,3.25,-12.1)]]){
  const l=new RagdollLab();try{
   l.reset('standing',42,true,'timber');
   const id=l.addDummyAt(a,0,42),c=new ActiveRagdollController(l,id);let reached=false,minY=Infinity,steps=0,balanced=0;
   for(let i=0;i<6000;i++){
    c.step({goal:b,idle:true});l.step();steps++;
    const p=l.get('pelvis',id).body.translation();minY=Math.min(minY,p.y);if(c.state==='balancing')balanced++;
    if(Math.hypot(p.x-b.x,p.z-b.z)<.9&&Math.abs(p.y-b.y-1.1)<.45){reached=true;break;}
   }
   assert.ok(reached,'must reach disconnected platform');assert.ok(minY<1.6,'must actually descend into yard');assert.ok(balanced>steps*.9);
  }finally{l.dispose();}
 }
});

test('opponents on different floors get a pursuit goal instead of attacking across the vertical gap',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');
  const a=l.addDummyAt(v(-11,0,-9.6),0,42,'red'),b=l.addDummyAt(v(-11,3.25,-9.6),Math.PI,43,'blue');
  const match=new BoxingMatch(l,true),controllers=[];
  controllers[a]=new ActiveRagdollController(l,a);controllers[b]=new ActiveRagdollController(l,b);
  assert.ok(match.goal(a)?.y>3);assert.ok(match.goal(b)?.y<.45);
  for(let i=0;i<60;i++){
   for(const c of controllers)if(c)c.step({goal:match.goal(c.unit),combatTarget:match.target(c.unit),idle:true});
   match.beforeStep(controllers,1,null);match.capturePhysics(true);l.step();match.afterStep(controllers);
  }
  assert.equal(match.hits-match.physicalHits,0,'no scripted hits across floors; real environmental impacts remain valid');
 }finally{l.dispose();}
});
