import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();
const tick=(lab,m)=>{m.manualStep();m.capturePhysics();lab.step();m.afterStep();};
function fixture(run){
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'grid');const m=new BoxingMatch(l,true);
  const spawn=(kind,x,z)=>{const i=l.addDummyAt(v(x,0,z),0,42);assert.notEqual(i,null);m.addFighter(i,kind);return i;};
  run(l,m,spawn);
 }finally{l.dispose();}
}
test('Knight spawn initializes 140 HP while plain and weapon equip remain 100',()=>fixture((l,m,spawn)=>{
 const k=spawn('footman',0,0),p=spawn('plain',0,4);
 assert.equal(m.health[k],140);assert.equal(m.maxHealth[k],140);
 assert.equal(m.health[p],100);assert.equal(m.maxHealth[p],100);
 assert.ok(m.equipFootmanWeapons(k));assert.ok(m.equipFootmanWeapons(p));
 assert.equal(m.health[p],100);assert.equal(m.maxHealth[p],100);
 m.addFighter(p,'footman');assert.equal(m.health[p],100);assert.equal(m.maxHealth[p],100);
}));
test('actual physical damage is not healed by duplicate registration or equip/drop',()=>fixture((l,m,spawn)=>{
 const k=spawn('footman',0,0);
 for(const p of l.units[k].values()){const q=p.body.translation();p.body.setTranslation(v(q.x,q.y+3,q.z),true);p.body.setLinvel(v(0,-5,0),true);}
 for(let i=0;i<90;i++)tick(l,m);
 const hp=m.health[k];assert.ok(hp>0&&hp<140);assert.ok(m.physicalHits>0);
 m.addFighter(k,'footman');assert.equal(m.health[k],hp);
 const w=m.equipFootmanWeapons(k);assert.ok(w);assert.equal(m.health[k],hp);w.drop();assert.equal(m.health[k],hp);assert.equal(m.maxHealth[k],140);
 console.log('KNIGHT_HEALTH_ACTUAL',JSON.stringify({hp,max:m.maxHealth[k],hits:m.physicalHits}));
}));
test('reused slot and match reset do not inherit health or defeat',()=>fixture((l,m,spawn)=>{
 const k=spawn('footman',40,0);
 for(let i=0;i<240&&m.alive(k);i++)tick(l,m);
 assert.equal(m.health[k],0);assert.equal(m.maxHealth[k],140);
 m.addFighter(k,'footman');assert.equal(m.health[k],0);assert.equal(m.alive(k),false);
 assert.ok(l.removeDummy(k));assert.equal(m.health[k],-1);assert.equal(m.maxHealth[k],-1);
 const p=l.addDummyAt(v(0,0,0),0,42);assert.equal(p,k);
 assert.equal(m.alive(p),false);m.addFighter(p,'plain');assert.equal(m.health[p],100);assert.equal(m.maxHealth[p],100);assert.ok(m.alive(p));
 assert.ok(l.removeDummy(p));const next=spawn('footman',0,0);assert.equal(next,p);assert.equal(m.health[next],140);
 l.reset('standing',42,false,'grid');const fresh=new BoxingMatch(l,true);assert.equal(fresh.health[0],100);assert.equal(fresh.maxHealth[0],100);
}));
