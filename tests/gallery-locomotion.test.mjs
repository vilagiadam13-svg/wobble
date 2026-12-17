import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {ArenaNavigation} from '../src/arena-navigation.ts';
import {GALLERY_GRADES,gradePoint} from '../src/reference-galleries.ts';
await RAPIER.init();

test('isolated locomotion climbs and exits all three yard galleries in both directions',()=>{
 // This test isolates the physical gait from the existing ground-only path
 // planner. It does NOT establish multi-level autonomous navigation.
 const original=ArenaNavigation.prototype.steer;
 ArenaNavigation.prototype.steer=function(lab,start,goal){return goal;};
 try{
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
    console.log('GALLERY_GAIT',JSON.stringify({name:g.name,ascending,progress,run,balanced,steps,reached,state:c.state}));
    assert.ok(reached,g.name+' must reach the destination support layer');
    assert.ok(balanced>steps*.9);assert.equal(c.state,'balancing');
   }finally{l.dispose();}
  }
 }finally{ArenaNavigation.prototype.steer=original;}
});
