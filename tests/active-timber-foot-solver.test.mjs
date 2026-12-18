import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();
for(const [seed,count,unit,limit] of [[7,2,1,190],[314159,8,5,205]])test('feet stay under the live Timber fighter in the old '+count+'-actor fall reproduction',()=>{
 const lab=new RagdollLab();lab.reset('standing',seed,true,'timber');const cs=[];
 try{
  for(let i=0;i<count;i++){
   const sign=i%2?1:-1,z=((i>>1)-(count/4-.5))*1.65+sign*.22,yaw=-sign*Math.PI/2;
   let site=null;
   for(const dx of [0,.5,-.5,1,1.5]){
    const x=sign*(4.05+dx);site=resolvePlacement(lab,'plain',v(x,lab.groundHeight(x,z),z),yaw);
    if(site)break;
   }
   assert.ok(site);const id=lab.addDummyAt(site,yaw,seed+Math.imul(i+1,137),i%2?'blue':'red');
   assert.equal(id,i);cs[i]=new ActiveRagdollController(lab,i);
  }
  const m=new BoxingMatch(lab,true),c=cs[unit];let air=0,maxAir=0;
  for(let t=1;t<=limit;t++){
   m.withOpponentPosePhase(()=>{
    m.preparePickups();m.prepareRoam(true);
    for(const c of cs)c.step({combatFootSupport:m.usePlainTimberContacts(c.unit),enabled:m.alive(c.unit),recoveryEnabled:true,strength:m.power(c.unit),idle:true,combatTarget:m.target(c.unit,true),goal:m.goal(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
    m.beforeStep(cs);
   });
   m.capturePhysics(true);lab.step();m.afterStep(cs);lab.resolveDestruction();
   assert.notEqual(c.state,'fallen','fall reproduced at '+t);
   if(c.footGroundMask!==0)air=0;else maxAir=Math.max(maxAir,++air);
  }
  assert.ok(maxAir<=10,JSON.stringify({seed,maxAir}));assert.ok(m.hits>0);assert.equal(lab.integrityRepairs,0);
 }finally{lab.dispose();}
});

test('the plain ground fight switches back on gear, elevation and manual control',()=>{
 const lab=new RagdollLab();lab.reset('standing',42,true,'timber');
 try{
  const a=lab.addDummyAt(v(4,lab.groundHeight(4,0),0),-Math.PI/2,42,'blue');
  const b=lab.addDummyAt(v(-4,lab.groundHeight(-4,0),0),Math.PI/2,177,'red');
  const m=new BoxingMatch(lab,true),controller=new ActiveRagdollController(lab,a),foot=lab.get('right foot',a).body;
  assert.ok(m.usePlainTimberContacts(a));assert.ok(foot.isCcdEnabled());
  controller.step({combatFootSupport:m.usePlainTimberContacts(a)});assert.equal(foot.isCcdEnabled(),false);
  controller.step();assert.equal(foot.isCcdEnabled(),true);
  controller.step({combatFootSupport:true,grabbed:true});assert.equal(foot.isCcdEnabled(),true);
  const target=lab.get('pelvis',b).body,original=target.translation();
  target.setTranslation(v(original.x,original.y+3,original.z),true);
  assert.equal(m.usePlainTimberContacts(a),false);
  target.setTranslation(original,true);
  assert.ok(m.usePlainTimberContacts(a));
  assert.ok(m.equipFootmanWeapons(b));
  assert.equal(m.usePlainTimberContacts(a),false);
 }finally{lab.dispose();}
});
