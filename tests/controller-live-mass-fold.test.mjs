import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RagdollLab,add,mul,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {footmanArmor} from '../src/footman-armor.ts';
await RAPIER.init();

function original(c){
 let mass=0,p=v(0,0,0),velocity=v(0,0,0);
 for(const part of c.members){const b=part.body,m=b.mass();mass+=m;p=add(p,mul(b.translation(),m));velocity=add(velocity,mul(b.linvel(),m));}
 const gear=c.lab.footmanWeapons.get(c.unit);
 if(gear)for(const item of [gear.sword,gear.shield])if(item.joint){const b=item.body,m=b.mass();mass+=m;p=add(p,mul(b.worldCom(),m));velocity=add(velocity,mul(b.linvel(),m));}
 return {mass,p:mul(p,1/mass),velocity:mul(velocity,1/mass)};
}
test('controller fold preserves exact live mass and momentum with mounted armor, equipment and drops',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,false,'grid');
  const c=new ActiveRagdollController(l,0),m=new BoxingMatch(l,true);
  const agree=()=>{
   assert.deepEqual(c.com(),original(c));
   const parts=['pelvis','left foot','right foot','right hand'].map(n=>l.get(n));
   for(const count of [1,2,4]){const sample=parts.slice(0,count);assert.deepEqual(c.midpoint(sample),mul(sample.reduce((a,f)=>add(a,f.body.translation()),v(0,0,0)),1/count));}
  };
  agree();const bare=c.com().mass;
  assert.ok(m.equipFootmanWeapons(0));assert.ok(footmanArmor(l).equip(0));agree();
  const armored=c.com().mass;assert.ok(armored>bare);
  for(let i=0;i<90;i++){c.step();l.step();if(i%3===0)agree();}
  l.footmanWeapons.get(0).sword.drop();agree();assert.ok(c.com().mass<armored);
  l.nudge('torso');for(let i=0;i<60;i++){c.step();l.step();agree();}
 }finally{l.dispose();}
});
