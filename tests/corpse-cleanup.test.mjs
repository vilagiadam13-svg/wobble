import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,MAX_DUMMIES,MAX_WEAPON_SLOTS} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {CORPSE_CLEANUP} from '../src/corpse-cleanup.ts';
import {corpseObstacles} from '../src/arena-navigation.ts';
await RAPIER.init();
function scene(n,seed=42,arena='grid',armed=false){
 const l=new RagdollLab();l.reset('standing',seed,true,arena);
 for(let i=0;i<n+1;i++){
  const x=(i%4)*3-4.5,z=Math.floor(i/4)*3-6;
  l.addDummyAt(v(x,l.groundHeight(x,z),z),0,seed+i,'red');
 }
 const m=new BoxingMatch(l,true);
 const weapons=[];
 if(armed)for(let i=0;i<n;i++)weapons.push(i%2?m.equipFist(i):m.equipThunder(i));
 for(let i=0;i<n;i++){m.fighters[i].hp=0;m.defeat(i);m.fighters[i].deadAge=9;}
 return {l,m,weapons};
}
const tick=(l,m,held=null,enabled=true)=>{l.step();m.afterStep();return m.removeDefeated(held,enabled);};
test('small numbers of corpses stay physical and interactive indefinitely',()=>{
 const {l,m}=scene(7);try{
  for(let i=0;i<360;i++)tick(l,m);
  assert.equal(l.dummyCount,8);assert.equal(l.sinkingUnits.size,0);
  assert.ok(l.get('head',0).body.isDynamic());
  assert.ok(l.get('head',0).collider.isEnabled());
 }finally{l.dispose();}
});
test('crowded corpses sink gradually, disable collision, free bodies and retain six corpses',()=>{
 const {l,m}=scene(8,42,'timber');try{
  const starts=new Map(),initial=l.parts.length,bodyCount=l.world.bodies.len(),jointCount=l.joints.length;
  let order=[],observed=false;
  for(let i=0;i<600;i++){
   const gone=tick(l,m);
   order.push(...gone);
   for(const id of l.sinkingUnits){
    const p=l.get('head',id);if(!starts.has(id))starts.set(id,p.body.translation().y);
    assert.ok(!p.collider.isEnabled());
    if(p.body.translation().y<starts.get(id)-.1)observed=true;
   }
   assert.ok(l.sinkingUnits.size<=CORPSE_CLEANUP.maxConcurrent);
  }
  console.log('CORPSE_SINK',JSON.stringify({order,observed,remaining:l.limpUnits.size,removedParts:initial-l.parts.length}));
  assert.equal(order.length,2);assert.equal(l.limpUnits.size,6);assert.ok(observed);
  assert.equal(l.parts.length,initial-30);assert.equal(l.world.bodies.len(),bodyCount-30);assert.equal(l.joints.length,jointCount-28);assert.ok(m.alive(8));
  assert.equal(l.get('head',8).collider.isEnabled(),true);
  assert.equal(l.sinkingUnits.size,0);
  const slot=l.addDummyAt(v(8,l.groundHeight(8,0),0));m.addFighter(slot);
  assert.ok(order.includes(slot));assert.ok(m.alive(slot));assert.ok(!l.sinkingUnits.has(slot));
 }finally{l.dispose();}
});
test('selection is seeded, non-FIFO, and never starts on a mouse-held corpse',()=>{
 const choose=seed=>{const {l,m}=scene(8,seed);try{
  m.removeDefeated(0);const first=[...l.sinkingUnits][0];assert.notEqual(first,0);assert.ok(first>=1&&first<8);return first;
 }finally{l.dispose();}};
 const result=[42,123,999,45678,321987].map(choose);
 assert.equal(choose(42),result[0]);assert.ok(new Set(result).size>1);
 assert.ok(result.some(i=>i>1));
});
test('cleanup toggle prevents new sinks but finishes already-started retirement',()=>{
 const {l,m}=scene(8);try{
  for(let i=0;i<120;i++)tick(l,m,null,false);
  assert.equal(l.sinkingUnits.size,0);assert.equal(l.limpUnits.size,8);
  tick(l,m);assert.equal(l.sinkingUnits.size,1);
  for(let i=0;i<240;i++)tick(l,m,null,false);
  assert.equal(l.sinkingUnits.size,0);assert.equal(l.limpUnits.size,7);
 }finally{l.dispose();}
});
test('both weapon types survive corpse retirement as the same loose physics bodies',()=>{
 const seen=new Set();
 for(const seed of [42,999]){
  const {l,m,weapons}=scene(8,seed,'grid',true);try{
   const handles=weapons.map(w=>w.body.handle);
   const bat=weapons[2];bat.discharge(true);const charge=bat.remaining;
   const before=corpseObstacles(l).length;
   m.removeDefeated();const first=[...l.sinkingUnits][0],w=weapons[first];
   assert.ok(corpseObstacles(l).length<before,'sinking body is no longer a navigation obstacle');
   assert.ok(w.owner>=MAX_DUMMIES);assert.equal(w.body.handle,handles[first]);
   assert.equal(bat.remaining,charge,'retirement must not reset weapon recharge');
   const owners=[];
   for(let i=0;i<600;i++)owners.push(...tick(l,m));
   assert.equal(owners.length,2);
   for(const id of owners){
    const w=weapons[id];seen.add(id%2?'fist':'bat');assert.ok(w.owner>=MAX_DUMMIES);assert.equal(w.body.handle,handles[id]);assert.equal(w.joint,null);
    assert.equal(l.weapons.get(w.owner)??l.fists.get(w.owner),w);assert.ok(w.body.isDynamic());
   }
   assert.equal(l.weapons.size+l.fists.size,8);
  }finally{l.dispose();}
 }
 assert.deepEqual([...seen].sort(),['bat','fist']);
});
test('full loose-item pool defers retirement instead of silently deleting weapons',()=>{
 const {l,m}=scene(8,42,'grid',true);try{
  for(let i=MAX_DUMMIES;i<MAX_WEAPON_SLOTS;i++)assert.ok(m.spawnLoose('thunder',v(10,4,0)));
  m.removeDefeated();assert.equal(l.sinkingUnits.size,0);assert.equal(l.limpUnits.size,8);
  assert.equal(l.weapons.size+l.fists.size,MAX_WEAPON_SLOTS-MAX_DUMMIES+8);
 }finally{l.dispose();}
});

test('void retirement bypasses visual sinking only for fully out-of-bounds, unheld defeated rigs',()=>{
 const {l,m,weapons}=scene(2,42,'grid',true);try{
  const move=(unit,y)=>{for(const p of l.units[unit].values()){const at=p.body.translation();p.body.setTranslation(v(at.x,at.y+y,at.z),true);}};
  const bat=weapons[0],handle=bat.body.handle,charge=bat.remaining;
  // Already-dead rig, partially past the void line: its head still matters.
  move(0,-9);
  assert.deepEqual(m.removeDefeated(null,false),[]);
  // A fully fallen held corpse is rescued, not retired. The second corpse
  // is in bounds. Living rigs are left for the existing match defeat rules.
  move(0,-2);move(2,-11);
  assert.deepEqual(m.removeDefeated(0,false),[]);
  assert.ok(m.alive(2));assert.equal(l.dummyCount,3);
  assert.deepEqual(m.removeDefeated(null,false),[0]);
  assert.equal(l.sinkingUnits.size,0);assert.equal(l.dummyCount,2);
  assert.ok(l.get('head',1).body.isDynamic()&&l.get('head',1).collider.isEnabled());
  assert.ok(m.alive(2)&&!l.limpUnits.has(2));
  assert.ok(bat.owner>=MAX_DUMMIES&&bat.body.isValid());assert.equal(bat.body.handle,handle);assert.equal(bat.remaining,charge);
  // Slot can be used again; subsequent cleanup can't alias the new rig.
  const slot=l.addDummyAt(v(5,0,0));assert.equal(slot,0);m.addFighter(slot);
  assert.deepEqual(m.removeDefeated(null,false),[]);
  assert.ok(m.alive(slot)&&l.get('head',slot).collider.isEnabled());
 }finally{l.dispose();}
});

test('out-of-bounds living fighter still follows the existing KO rule before void retirement',()=>{
 const {l,m}=scene(0);try{
  for(const p of l.units[0].values()){const at=p.body.translation();p.body.setTranslation(v(at.x,at.y-6,at.z),true);}
  assert.deepEqual(m.removeDefeated(null,false),[]);
  assert.ok(m.alive(0));m.afterStep();
  assert.equal(m.alive(0),false);assert.equal(m.eliminations,1);
  assert.ok(l.limpUnits.has(0));
  assert.deepEqual(m.removeDefeated(null,false),[],'a KO near the fall boundary still finishes its visible fall');
 }finally{l.dispose();}
});
