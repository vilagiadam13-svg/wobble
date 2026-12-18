import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {FOOTMAN_SWORD_BIND,FOOTMAN_SHIELD_BIND} from '../src/footman-weapons.ts';
import {RagdollLab,add,mulQ,v} from '../src/ragdoll.ts';
await RAPIER.init();

function scenario(run){
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'grid');
  const i=l.addDummyAt(v(0,0,0),0,42,'red'),m=new BoxingMatch(l,true),kit=m.equipFootmanWeapons(i),c=new ActiveRagdollController(l,i);
  for(let n=0;n<125;n++){c.step();l.step();}
  assert.equal(c.state,'balancing');assert.ok(c.footGroundMask);
  run(l,m,kit,[c]);
 }finally{l.dispose();}
}
function pose(l,item,side=.085){
 const h=item.hand.body,p=add(h.translation(),v(side,0,0)),q=mulQ(h.rotation(),item.kind==='sword'?FOOTMAN_SWORD_BIND:FOOTMAN_SHIELD_BIND);
 item.body.setTranslation(p,true);item.body.setRotation(q,true);
 item.body.setLinvel(h.linvel(),true);item.body.setAngvel(h.angvel(),true);
 l.world.propagateModifiedBodyPositionsToColliders();
 return {unit:item.owner,body:item.body,p,q};
}
for(const kind of ['sword','shield'])test('an original '+kind+' closes its real joint without teleporting',()=>scenario((l,m,kit,controllers)=>{
 const item=kit[kind],old=item.body;
 item.drop();const part=pose(l,item,kind==='sword'?.085:-.085);
 const before=[old.translation(),old.rotation(),old.linvel(),old.angvel()];
 assert.equal(m.returnReleasedFootman(part,controllers),item);
 assert.equal(item.body,old);assert.ok(item.joint?.isValid());
 assert.deepEqual([old.translation(),old.rotation(),old.linvel(),old.angvel()],before);
 assert.equal(m.returnReleasedFootman(part,controllers),null);
 for(let n=0;n<24;n++){controllers[0].step();l.step();}
 const a=old.translation(),b=item.hand.body.translation();
 assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.06);
 assert.equal(l.integrityRepairs,0);
}));
test('a different or distant hand, diagonal pose, fast motion, obstacle and limp state reject Knight gear',()=>scenario((l,m,kit,controllers)=>{
 const item=kit.sword;item.drop();const part=pose(l,item);
 assert.equal(m.returnReleasedFootman({...part,unit:99},controllers),null);
 item.body.setTranslation(l.get('left hand',0).body.translation(),true);
 assert.equal(m.returnReleasedFootman(part,controllers),null);
 pose(l,item,.24);assert.equal(m.returnReleasedFootman(part,controllers),null);
 pose(l,item);item.body.setRotation({x:1,y:0,z:0,w:0},true);
 assert.equal(m.returnReleasedFootman(part,controllers),null);
 pose(l,item);item.body.setLinvel(v(7,0,0),true);
 assert.equal(m.returnReleasedFootman(part,controllers),null);
 const aligned=pose(l,item),block=l.spawnProp('block',aligned.p,0);
 assert.ok(block);l.world.propagateModifiedBodyPositionsToColliders();
 assert.equal(m.returnReleasedFootman(part,controllers),null);
 assert.ok(l.removeProp(block));
 l.limpUnits.add(0);assert.equal(m.returnReleasedFootman(part,controllers),null);
 assert.equal(item.joint,null);assert.ok(item.body.isValid());
}));

test('dropping and returning the same sword does not renew or preserve the earned riposte',()=>scenario((l,m,kit,controllers)=>{
 const enemy=l.addDummyAt(v(4,0,3),0,99,'blue'),target=l.get('pelvis',enemy),s=kit.sword;
 assert.ok(s.armRiposte(target,1,l.simulationTick));assert.equal(s.hasRiposte(l.simulationTick),true);
 s.drop();assert.equal(s.hasRiposte(l.simulationTick),false);
 assert.equal(m.returnReleasedFootman(pose(l,s),controllers),s);
 assert.equal(s.hasRiposte(l.simulationTick),false);
 assert.equal(s.armRiposte(target,2,l.simulationTick+1),false);
}));
