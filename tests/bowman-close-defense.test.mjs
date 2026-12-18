import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();

function scenario(mode){
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const archer=lab.addDummyAt(v(0,0,0),0,99,'red');
  const target=lab.addDummyAt(v(0,0,mode==='range'?4.15:.86),Math.PI,77,mode==='ally'?'red':'blue');
  const c=[archer,target].map(i=>new ActiveRagdollController(lab,i));
  const m=new BoxingMatch(lab,true);m.bows.equip(archer);
  if(mode==='cover')lab.world.createCollider(RAPIER.ColliderDesc.cuboid(.55,1.65,.035).setTranslation(0,1.65,.430));
  lab.world.propagateModifiedBodyPositionsToColliders();
  const poses=new Set(),contacts=[];let moved=false,at=null,after=null;
  for(let n=0;n<(mode==='range'?440:120);n++){
   for(const a of c)a.step({enabled:true,recoveryEnabled:true,strength:1,idle:false,combatTarget:a.unit===archer?m.target(archer):null,goal:null});
   m.beforeStep([c[0]]);
   if(mode==='miss'&&!moved&&m.bowDefenseAttempts){
    for(const part of lab.units[target].values()){
     const p=part.body.translation();part.body.setTranslation(v(p.x+1.35,p.y,p.z+.85),true);
    }
    lab.world.propagateModifiedBodyPositionsToColliders();moved=true;
   }
   const hits=m.bowDefenseHits;m.capturePhysics(true);lab.step();m.afterStep(c);lab.resolveDestruction();
   poses.add(m.fighters[archer].action);
   if(m.bowDefenseHits>hits){
    contacts.push({damage:m.lastDamage,pose:m.fighters[archer].action,impulse:m.lastImpulse});
    at=n;after=null;
   }
   if(at!==null&&n-at===18)after=lab.get('pelvis',target).body.translation().z;
   if(at!==null&&n-at>=20||mode==='range'&&m.bows.units.get(archer).shots>0)break;
  }
  return {attempts:m.bowDefenseAttempts,hits:m.bowDefenseHits,contacts,poses:[...poses],after,health:m.health[target],shots:m.bows.units.get(archer).shots,armed:m.bows.hasBow(archer),repairs:lab.integrityRepairs};
 }finally{lab.dispose();}
}
test('Bowman uses a modest real off-hand shove at close range and keeps the bow',()=>{
 const r=scenario('close');
 assert.ok(r.attempts===1&&r.hits===1&&r.armed&&r.shots===0,JSON.stringify(r));
 assert.ok(r.poses.includes('windup')&&r.poses.includes('strike')&&r.poses.includes('recover'),JSON.stringify(r));
 assert.ok(r.contacts[0].damage<=8&&r.contacts[0].damage>0&&r.contacts[0].impulse>0,JSON.stringify(r));
 assert.equal(r.repairs,0);
});
test('a dodged target, a wall, and a teammate cannot earn a Bowman defense hit',()=>{
 for(const mode of ['miss','cover','ally']){
  const r=scenario(mode);assert.equal(r.hits,0,JSON.stringify({mode,...r}));assert.equal(r.repairs,0);
  if(mode==='miss')assert.ok(r.attempts>0,JSON.stringify(r));
  if(mode==='ally')assert.equal(r.attempts,0);
 }
});
test('ordinary distance still uses the bow and never starts a shove',()=>{
 const r=scenario('range');assert.equal(r.attempts,0);assert.ok(r.shots>0&&r.armed,JSON.stringify(r));assert.equal(r.repairs,0);
});
