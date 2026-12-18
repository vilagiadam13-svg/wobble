import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
import {withCorpseStepGeometry} from '../src/arena-navigation.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();
function cross(seed,obstacle){
 const arena='grid',a=[0,-4],b=[0,4];
 const lab=new RagdollLab();try{
  lab.reset('standing',seed,true,arena);
  const x=b[0]-a[0],z=b[1]-a[1],distance=Math.hypot(x,z),yaw=Math.atan2(x,z);
  const match=new BoxingMatch(lab,true);
  let bodies=0;
  if(obstacle)for(let k=0;k<3;k++){
   const off=(k-1)*.52,t=.40+k*.055,cx=a[0]+x*t+z/distance*off,cz=a[1]+z*t-x/distance*off;
   const candidate=resolvePlacement(lab,'plain',v(cx,lab.groundHeight(cx,cz),cz),yaw);
   if(!candidate)continue;
   const id=lab.addDummyAt(candidate,yaw+.4*k,seed+191*k,'blue');
   if(id===null)continue;bodies++;
   match.addFighter(id);match.fighters[id].hp=0;lab.makeLimp(id);
   for(const p of lab.units[id].values()){
    const impulse=p.def.name==='torso'||p.def.name==='head'?1.25:.32,angle=2.1+(seed%10)*.24;
    p.body.setLinvel(v(Math.sin(angle)*impulse,0,Math.cos(angle)*impulse),true);
   }
  }
  for(let n=0;n<230;n++){lab.step();lab.resolveDestruction();}
  const origin=resolvePlacement(lab,'footman',v(a[0],lab.groundHeight(...a),a[1]),yaw);
  const goal=resolvePlacement(lab,'footman',v(b[0],lab.groundHeight(...b),b[1]),yaw);
  assert.ok(origin&&goal,'legal catalog start and finish');
  assert.equal(bodies,obstacle?2:0);
  const id=lab.addDummyAt(origin,yaw,seed,'red');match.addFighter(id);
  if(!match.equipFootmanWeapons(id)||!footmanArmor(lab).equip(id))throw Error('real knight equipment not installed');
  const controller=new ActiveRagdollController(lab,id),pelvis=lab.get('pelvis',id).body,f=controller;
  for(let n=0;n<60;n++){withCorpseStepGeometry(lab,()=>controller.step({idle:false}));lab.step();lab.resolveDestruction();}
  let fall=0,last=f.state,reached=null;
  for(let n=0;n<1150;n++){
   withCorpseStepGeometry(lab,()=>controller.step({goal,manualGoal:true,idle:false}));
   match.capturePhysics(true);lab.step();match.afterStep([controller]);lab.resolveDestruction();
   const p=pelvis.translation(),d=Math.hypot(p.x-goal.x,p.z-goal.z);
   if(f.state==='fallen'&&last!=='fallen')fall++;
   last=f.state;
   if(d<.88){reached=n;break;}
  }
  const gear=lab.footmanWeapons.get(id);
  return {reached,fall,hops:f.hops,repairs:lab.integrityRepairs,held:!!(gear.sword.joint&&gear.shield.joint)};
 }finally{lab.dispose();}
}
test('loaded Knight crosses a high passive pile without a fall or gear loss',()=>{
 const result=cross(841,true);
 assert.ok(Number.isInteger(result.reached)&&result.reached<800,JSON.stringify(result));
 assert.equal(result.fall,0);assert.equal(result.repairs,0);
 assert.equal(result.hops,2);assert.equal(result.held,true);
});
test('loaded Knight keeps the open and lower-body Grid routes',()=>{
 const open=cross(841,false),lower=cross(1379,true);
 assert.deepEqual(open,{reached:444,fall:0,hops:0,repairs:0,held:true});
 assert.deepEqual(lower,{reached:620,fall:1,hops:1,repairs:0,held:true});
});
