import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {captureShieldContact,readShieldContact} from '../src/knight-shield-contact.ts';
await RAPIER.init();
function fixture({rear=false,miss=false,slow=false,windowOpen=true,yaw=0}={}){
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');lab.setGravity(0);
  const i=lab.addDummyAt(v(-7,0,-7)),match=new BoxingMatch(lab,true),w=match.equipFootmanWeapons(i);assert.ok(w);
  // Fixed actual convex shield plate from the game. A free moving solver
  // sphere is a reproducible test source, not a claim about AI parry timing.
  w.drop();const shield=w.shield.collider,body=w.shield.body,p=v(0,4,0),q={x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)};
  body.setTranslation(p,true);body.setRotation(q,true);body.setLinvel(v(0,0,0),true);body.setAngvel(v(0,0,0),true);body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
  // Rear control approaches the real plate off-centre, bypassing its separate grip collider.
  const start=add(p,rotate(v(miss?1.1:rear?.22:0,0,rear?-.8:slow?.35:1.2),q)),vel=rotate(v(0,0,rear?5:slow?-.3:-5),q);
  const b=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(start.x,start.y,start.z).setLinvel(vel.x,vel.y,vel.z).setCcdEnabled(true));
  const source=lab.world.createCollider(RAPIER.ColliderDesc.ball(.08).setMass(1.2).setRestitution(.15),b);
  lab.world.propagateModifiedBodyPositionsToColliders();
  let hit=null,actual=0,peakImpulse=0,first=null;
  for(let k=0;k<90;k++){
   const tick=lab.simulationTick,frame=captureShieldContact(lab.world,shield,source,tick,windowOpen);
   if(frame)assert.equal(readShieldContact(lab.world,frame,tick),null,'no pre-solver reward');
   lab.step();
   lab.world.contactPair(shield,source,m=>{for(let j=0;j<m.numContacts();j++){const impulse=m.contactImpulse(j);if(impulse>0){actual++;peakImpulse=Math.max(peakImpulse,impulse);first??=lab.simulationTick;}}});
   const read=frame?readShieldContact(lab.world,frame,lab.simulationTick):null;
   if(read){hit??=read;assert.equal(readShieldContact(lab.world,frame,lab.simulationTick+1),null,'stale frame rejected');}
  }
  return {hit,actual,peakImpulse,first};
 }finally{lab.dispose();}
}
for(const yaw of [0,Math.PI/2])test('actual front shield contact qualifies in the open window, local yaw '+yaw,()=>{
 const s=fixture({yaw});console.log('KNIGHT_SHIELD_CONTACT',JSON.stringify({yaw,...s}));
 assert.ok(s.actual>0&&s.hit);assert.ok(s.hit.impulse>=.35&&s.hit.closingSpeed>.65&&s.hit.incomingSpeed>.45&&s.hit.frontDot>.55);
});
test('real rear contact, slow contact, missed contact and closed window cannot qualify',()=>{
 const rear=fixture({rear:true}),slow=fixture({slow:true}),miss=fixture({miss:true}),closed=fixture({windowOpen:false});
 console.log('KNIGHT_SHIELD_REJECTIONS',JSON.stringify({rear,slow,miss,closed}));
 assert.ok(rear.actual>0&&slow.actual>0&&closed.actual>0,'negative controls must really contact');
 assert.equal(miss.actual,0);
 for(const s of [rear,slow,miss,closed])assert.equal(s.hit,null);
});

test('actual shove scores only on a moving front plate, not its rear or a passive guard',()=>{
 for(const mode of ['front','rear','slow','incoming']){
  const lab=new RagdollLab();
  try{
   lab.reset('standing',42,true,'grid');lab.setGravity(0);
   const id=lab.addDummyAt(v(-7,0,-7)),w=new BoxingMatch(lab,true).equipFootmanWeapons(id);assert.ok(w);
   w.drop();const {body,collider}=w.shield;
   body.setTranslation(v(0,4,0),true);body.setRotation({x:0,y:0,z:0,w:1},true);
   body.setLinvel(v(0,0,mode==='rear'?-5:mode==='slow'?.3:mode==='incoming'?0:5),true);
   body.setAngvel(v(0,0,0),true);
   const b=lab.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(mode==='rear'?.24:0,4,mode==='rear'?-.92:mode==='slow'?.40:1.04)
    .setLinvel(0,0,mode==='incoming'?-5:0).setCcdEnabled(true));
   const source=lab.world.createCollider(RAPIER.ColliderDesc.ball(.08).setMass(2.4),b);
   lab.world.propagateModifiedBodyPositionsToColliders();
   let peak=0,hit=null;
   for(let i=0;i<100;i++){
    const frame=captureShieldContact(lab.world,collider,source,lab.simulationTick,true);
    assert.ok(frame);
    lab.step();
    lab.world.contactPair(collider,source,m=>{for(let k=0;k<m.numContacts();k++)peak=Math.max(peak,m.contactImpulse(k));});
    hit??=readShieldContact(lab.world,frame,lab.simulationTick,'shove');
   }
   assert.ok(peak>.02,mode+' control must make physical contact');
   if(mode==='front')assert.ok(hit&&hit.impulse>=1.6&&hit.frontDot>=.55);
   else assert.equal(hit,null,mode+' must not earn a shove');
  }finally{lab.dispose();}
 }
});
