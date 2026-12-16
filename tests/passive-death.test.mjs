import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate,sub,add,snapshot} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();
const length=p=>Math.hypot(p.x,p.y,p.z);
function horizontalArm(l){
 const t=l.get('torso');t.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
 const shoulder=l.joints.find(j=>j.def.name==='right shoulder');
 const anchor=add(t.body.translation(),rotate(shoulder.la,t.body.rotation()));
 const q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
 for(const n of ['right upper arm','right forearm','right hand']){
  const p=l.get(n);p.body.setRotation(q,true);p.body.setTranslation(add(anchor,rotate(sub(p.def.at,shoulder.def.at),q)),true);p.body.setLinvel(v(0,0,0),true);p.body.setAngvel(v(0,0,0),true);
 }
}
test('KO releases raised arms immediately, without injecting velocity or losing anatomical constraints',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const c=new ActiveRagdollController(l),m=new BoxingMatch(l,true);
 for(let i=0;i<60;i++){c.step({brawlPose:'ready'});l.step();}
 horizontalArm(l);
 const hand=l.get('right hand').body,before=hand.translation(),vel=hand.linvel(),omega=hand.angvel(),bodyCount=l.parts.length;
 const old=l.joints.find(j=>j.def.name==='right shoulder').joint;
 m.fighters[0].hp=0;m.defeat(0,[c]);
 assert.equal(c.state,'passive');assert.ok(l.limpUnits.has(0));assert.equal(l.parts.length,bodyCount);assert.equal(l.joints.length,14);
 assert.notEqual(l.joints.find(j=>j.def.name==='right shoulder').joint,old);
 assert.ok(length(sub(hand.translation(),before))<1e-6);assert.ok(length(sub(hand.linvel(),vel))<1e-6);assert.ok(length(sub(hand.angvel(),omega))<1e-6);
 for(let i=0;i<24;i++){c.step({enabled:true,goal:v(0,0,5),grabbed:true});l.step();}
 const drop=before.y-hand.translation().y;console.log('DEATH_ARM_DROP',JSON.stringify({drop,gap:l.currentGap,state:c.state}));
 assert.ok(drop>.30,'gravity must lower the formerly motor-driven arm promptly');assert.ok(l.currentGap<.15);assert.equal(c.state,'passive');
 }finally{l.dispose();}
});
test('KO without controller still releases muscles and equipped weapons, only once',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const c=new ActiveRagdollController(l),m=new BoxingMatch(l,true),w=m.equipThunder(0);
 for(let i=0;i<20;i++){c.step();l.step();}
 const old=l.joints[0].joint;m.fighters[0].hp=0;m.defeat(0);
 assert.equal(w.joint,null);assert.notEqual(l.joints[0].joint,old);
 const joint=l.joints[0].joint;
 for(let i=0;i<120;i++){l.step();l.makeLimp(0);}
 assert.equal(l.joints[0].joint,joint);assert.ok(l.parts.every(p=>Number.isFinite(p.body.translation().y)));
 }finally{l.dispose();}
});
