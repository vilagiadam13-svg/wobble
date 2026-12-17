import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {ArenaNavigation,arenaObstacles} from '../src/arena-navigation.ts';
import {TIMBER} from '../src/arena-layout.ts';
await RAPIER.init();
test('trace real disconnected-platform controller route, without changing its decision',()=>{
 const original=ArenaNavigation.prototype.steer;
 let latest=null;
 ArenaNavigation.prototype.steer=function(lab,start,goal,dt,unit){const result=original.call(this,lab,start,goal,dt,unit);latest={start:{...start},goal:{...goal},result:{...result},path:this.path?.map(p=>({...p})),followingGallery:this.followingGallery};return result;};
 try{
  for(const [a,b] of [[v(-11,3.25,-9.6),v(-14,2.7,3.8)],[v(-7.3,3.25,-12.1),v(7.3,3.25,-12.1)]]){
   const l=new RagdollLab();try{
    l.reset('standing',42,true,'timber');const id=l.addDummyAt(a,0,42),c=new ActiveRagdollController(l,id);
    let reached=false,minY=Infinity,steps=0,balanced=0;const trace=[];
    for(let i=0;i<6000;i++){
     c.step({goal:b,idle:true});l.step();steps++;const p=l.get('pelvis',id).body.translation();minY=Math.min(minY,p.y);if(c.state==='balancing')balanced++;
     if(i%300===0||i===5999){
      const near=arenaObstacles(l).map(o=>({...o,gap:Math.hypot(p.x-o.x,p.z-o.z)-o.r})).sort((a,b)=>a.gap-b.gap).slice(0,3);
      const blocks=TIMBER.blocks.map(o=>({tag:o.tag??null,p:o.p,size:o.size,d:Math.hypot(o.p.x-p.x,o.p.z-p.z)})).sort((a,b)=>a.d-b.d).slice(0,3);
      trace.push({tick:i+1,p,state:c.state,route:latest,near,blocks});
     }
     if(Math.hypot(p.x-b.x,p.z-b.z)<.9&&Math.abs(p.y-b.y-1.1)<.45){reached=true;break;}
    }
    console.log('TRAP_GALLERY_TRACE',JSON.stringify({a,b,reached,minY,steps,balanced,final:l.get('pelvis',id).body.translation(),trace}));
    // The existing gallery test is the actual pass/fail gate. This trace
    // deliberately records both routes even when the first one fails.
    assert.ok(trace.length>0&&trace.every(t=>Object.values(t.p).every(Number.isFinite)));
   }finally{l.dispose();}
  }
 }finally{ArenaNavigation.prototype.steer=original;}
});
