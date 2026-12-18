import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();

function cross(seed,manual){
 const l=new RagdollLab();
 try{
  l.reset('standing',seed,true,'grid');
  for(let i=0;i<2;i++){
   const id=l.addDummyAt(v(i%2?.46:-.46,0,i*.52),i*.5,seed+i*7919,'blue');
   assert.equal(id,i);l.makeLimp(id);
   const angle=(seed%10)*.24+2.1;
   for(const p of l.units[id].values()){
    const s=p.def.name==='torso'||p.def.name==='head'?1.25:.32;
    p.body.setLinvel(v(Math.sin(angle)*s,0,Math.cos(angle)*s),true);
   }
  }
  for(let i=0;i<230;i++)l.step();
  const spot=resolvePlacement(l,'plain',v(0,0,-4),0);
  assert.ok(spot);
  const id=l.addDummyAt(spot,0,seed,'red'),m=new BoxingMatch(l,true),c=new ActiveRagdollController(l,id),cs=[];
  cs[id]=c;for(const unit of l.limpUnits)m.fighters[unit].hp=0;
  let arrival=null,falls=0,lateral=0,previous=c.state;
  const goal=v(0,0,4);
  for(let i=0;i<1100;i++){
   c.step({idle:true,goal:i>100?goal:null,manualGoal:manual&&i>100,brawlPose:null});
   m.manualStep();m.capturePhysics(true);l.step();m.afterStep(cs);l.resolveDestruction();
   if(i<101)continue;
   const p=l.get('pelvis',id).body.translation();
   if(c.state==='fallen'&&previous!=='fallen')falls++;
   previous=c.state;lateral=Math.max(lateral,Math.abs(p.x));
   if(Math.hypot(p.x,p.z-4)<.88){arrival=i-100;break;}
  }
  return {arrival,falls,lateral,hops:c.hops,repairs:l.integrityRepairs,hp:m.health[id]};
 }finally{l.dispose();}
}

test('a pinned manual Grid crossing clears the same two real passive bodies',()=>{
 const ordinary=cross(841,false),manual=cross(841,true);
 assert.equal(ordinary.arrival,null);assert.ok(manual.arrival>700&&manual.arrival<920);
 assert.ok(manual.hops<ordinary.hops&&manual.lateral<ordinary.lateral);
 for(const x of [ordinary,manual]){assert.equal(x.falls,0);assert.equal(x.repairs,0);assert.equal(x.hp,100);}
});

test('a pass that was not pinned preserves the same walk and original hops',()=>{
 const ordinary=cross(42,false);
 assert.ok(ordinary.arrival!==null&&ordinary.hops>0);
 assert.deepEqual(cross(42,true),ordinary);
});
