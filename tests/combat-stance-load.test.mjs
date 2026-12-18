import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
await RAPIER.init();

test('rush load sharing preserves reaction force and its line of action',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,false,'timber');
  const c=new ActiveRagdollController(l),pelvis=l.get('pelvis'),shoe=l.get('left foot'),shin=l.get('left shin'),calls=[];
  const point=shoe.body.worldCom();
  pelvis.body.applyImpulse=(force)=>calls.push({body:'pelvis',force});
  shoe.body.applyImpulse=(force)=>calls.push({body:'shoe',force});
  shin.body.applyImpulseAtPoint=(force,at)=>calls.push({body:'shin',force,at});
  c.support(pelvis,[shoe],v(75,1500,-120),2000,true);
  const [hip,foot,calf]=calls;
  assert.deepEqual(calls.map(x=>x.body),['pelvis','shoe','shin']);
  for(const n of ['x','y','z'])assert.ok(Math.abs(hip.force[n]+foot.force[n]+calf.force[n])<1e-8);
  assert.equal(foot.force.y,-shoe.body.mass()*6);assert.ok(calf.force.y<0);
  assert.equal(calf.force.x,0);assert.equal(calf.force.z,0);
  assert.deepEqual({...calf.at},{...point});
  calls.length=0;
  c.support(pelvis,[shoe],v(75,1500,-120),2000,false);
  assert.deepEqual(calls.map(x=>x.body),['pelvis','shoe']);
  for(const n of ['x','y','z'])assert.ok(Math.abs(calls[0].force[n]+calls[1].force[n])<1e-8);
 }finally{l.dispose();}
});

test('the real stance controller shares excess load only on eligible Timber rush steps',()=>{
 for(const [arena,rush,targetHeight] of [['timber',true,1.6],['timber',true,0],['timber',false,0],['grid',true,1.6]]){
  const l=new RagdollLab();try{
   l.reset('standing',42,true,arena);
   const i=l.addDummyAt(v(0,l.groundHeight(0,-7),-7),0,42),c=new ActiveRagdollController(l,i);
   for(let n=0;n<120;n++){c.step();l.step();}
   const old=c.support.bind(c);let loads=0,steps=0;
   c.support=(...args)=>{
    if(args[4]){loads++;assert.equal(args[0].def.name,'pelvis');assert.ok(c.footGroundMask!==0&&args[1].every(f=>f.def.name.endsWith('foot')));}
    return old(...args);
   };
   const goal=v(0,0,-1);
   for(let n=0;n<220;n++){
    c.step(rush?{goal,combatTarget:v(0,targetHeight,-1),brawlPose:'ready'}:{goal});
    l.step();steps+=Number(c.walking);
   }
   assert.ok(steps>80);
   if(arena==='timber'&&rush&&targetHeight>1)assert.ok(loads>60);
   else assert.equal(loads,0);
   assert.equal(l.integrityRepairs,0);
  }finally{l.dispose();}
 }
});
