import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {footmanArmor} from '../src/footman-armor.ts';
await RAPIER.init();

function run(high){
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'grid');l.setGravity(0);
  // Allocate real slots through the production spawn path, then remove
  // fillers. Preserve the high slot IDs rather than simulating bit masks.
  const fillers=[];if(high)for(let i=0;i<12;i++){
   const id=l.addDummyAt(v(-9+(i%4)*2,0,-9+Math.floor(i/4)*2),0,100+i);assert.equal(id,i);fillers.push(id);
  }
  const left=l.addDummyAt(v(0,0,-1.25),0,42,'red'),right=l.addDummyAt(v(0,0,1.25),Math.PI,167,'blue');
  assert.equal(left,high?12:0);assert.equal(right,high?13:1);
  for(const id of fillers)assert.ok(l.removeDummy(id));
  const a=footmanArmor(l);assert.ok(a.equip(left)&&a.equip(right));
  for(const p of l.units[left].values())p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
  for(const p of l.units[right].values())p.body.setLinvel(v(0,0,-2.0),true);
  let cross=0,own=0,first=null,peakGap=0,firstWear=0;
  for(let tick=0;tick<100;tick++){
   const before=new Map();for(const id of [left,right])for(const p of a.attached(id))for(const c of p.colliders)before.set(c.handle,{id,piece:p.id});
   l.step();
   for(const hit of a.contacts){
    const source=before.get(hit.source.handle);if(!source)continue;
    if(source.id===hit.unit)own+=hit.impulse;
    else if(hit.impulse>.12){
     cross+=hit.impulse;
     first??={tick:l.simulationTick,unit:hit.unit,id:hit.id,source:source.id,sourcePiece:source.piece,impulse:hit.impulse,speed:hit.speed};
    }
   }
   for(const id of [left,right]){
    const cs=a.attached(id).flatMap(p=>p.colliders);
    for(let i=0;i<cs.length;i++)for(let j=i+1;j<cs.length;j++)l.world.contactPair(cs[i],cs[j],m=>{for(let n=0;n<m.numContacts();n++)own+=Math.max(0,m.contactImpulse(n));});
   }
   peakGap=Math.max(peakGap,l.currentGap);
   if(first){firstWear=a.pieces(left).concat(a.pieces(right)).reduce((n,p)=>n+p.damage,0);break;}
  }
  const report={high,left,right,first,cross,own,firstWear,peakGap,repairs:l.integrityRepairs};console.log('FOOTMAN_SLOT_CONTACT',JSON.stringify(report));
  assert.ok(first&&cross>.12,'actual opponent armor/armor contact');assert.equal(own,0,'same-owner armor never receives solver impulse');
  assert.ok(first.source!==first.unit);assert.equal(l.integrityRepairs,0);
  // Removing a high-slot unit must not transfer its armor to the next
  // occupant, even though its numerical ID is reused.
  assert.ok(l.removeDummy(right));assert.equal(a.has(right),false);
  // Earlier vacant slots are filled first; verify the untouched opposite rig.
  assert.ok(a.has(left));assert.ok(a.attached(left).length>0);
  return report;
 }finally{l.dispose();}
}
test('real cross-armor collision is available for both low and shared high slots',()=>{
 const low=run(false),high=run(true);
 assert.ok(Math.abs(low.first.tick-high.first.tick)<=3,'same physical approach reaches armor in either slot range');
 assert.ok(Math.abs(low.first.impulse-high.first.impulse)<Math.max(.5,low.first.impulse*.2),'slot allocation does not change impact strength');
});

test('direct debris access after empty reset never returns freed bodies',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,false,'grid');l.setGravity(0);const a=footmanArmor(l);assert.ok(a.equip(0));
  for(const p of l.parts)p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
  const h=l.get('head'),p=h.body.translation();
  const b=l.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x,p.y+1,p.z).setLinvel(0,-24,0).setCcdEnabled(true));
  l.world.createCollider(RAPIER.ColliderDesc.ball(.045).setMass(3),b);
  for(let i=0;i<60&&!a.debris.length;i++)l.step();
  assert.ok(a.debris.length>0,'actual detached body before reset');
  l.reset('standing',42,true,'grid');
  const current=footmanArmor(l);assert.equal(current.debris.length,0);assert.equal(current.contacts.length,0);
  assert.equal(current.has(0),false);
 }finally{l.dispose();}
});
