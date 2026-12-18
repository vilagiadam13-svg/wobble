import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {lowObstacleHeightAhead} from '../src/arena-navigation.ts';
await RAPIER.init();
// Frozen original implementation, independent of production ordering.
function corpseTop(p){
 const q=p.body.rotation(),s=p.def.size,axis=rotate(v(0,1,0),q);
 if(p.def.form==='ball')return p.body.translation().y+s.x/2;
 if(p.def.form==='capsule')return p.body.translation().y+s.x/2+Math.abs(axis.y)*(s.y-s.x)/2;
 const a=rotate(v(s.x/2,0,0),q),b=rotate(v(0,s.y/2,0),q),c=rotate(v(0,0,s.z/2),q);
 return p.body.translation().y+Math.abs(a.y)+Math.abs(b.y)+Math.abs(c.y);
}
function original(lab,unit,start,dir){
 let height=0;
 for(const i of lab.limpUnits){if(i===unit||lab.sinkingUnits.has(i))continue;for(const p of lab.units[i]?.values()??[]){
  const q=p.body.translation(),floor=lab.supportHeight(q.x,q.z,q.y+.12),top=corpseTop(p)-floor;
  if(top<.10||top>.58)continue;
  const dx=q.x-start.x,dz=q.z-start.z,along=dx*dir.x+dz*dir.z,side=Math.abs(dx*dir.z-dz*dir.x);
  if(along>-.12&&along<.95&&side<.46)height=Math.max(height,top);
 }}return height;
}
for(const arena of ['grid','timber'])test(arena+' local probe preserves actual moving and settled corpse results while skipping remote queries',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,arena);
  const coords=[[-5,-5],[-3,-5],[-1,-5],[1,-5],[3,-5],[5,-5],[-5,1],[5,1]];
  for(const [x,z] of coords){const id=l.addDummyAt(v(x,l.groundHeight(x,z),z),0,42+l.units.length);assert.notEqual(id,null);l.makeLimp(id);}
  for(let i=0;i<240;i++)l.step();
  const raw=l.supportHeight.bind(l);let count=0;l.supportHeight=(...args)=>{count++;return raw(...args);};
  let baseline=0,optimized=0,samples=0,positive=0,moving=0;const batches=[];
  function compare(unit,start,dir){
   count=0;const a=original(l,unit,start,dir);baseline+=count;
   count=0;const b=lowObstacleHeightAhead(l,unit,start,dir);optimized+=count;
   assert.ok(Object.is(a,b),'exact same low obstacle height');samples++;if(a>0)positive++;
  }
  for(let frame=0;frame<8;frame++){
   if(frame===3){for(const p of l.units[2].values())p.body.applyImpulse(v(p.def.mass*2,p.def.mass*1.1,0),true);}
   if(frame===6)l.sinkingUnits.add(7);
   for(let step=0;step<12;step++)l.step();
   moving+=l.units[2].get('pelvis').body.linvel().x!==0?1:0;
   for(const p of l.parts){
    if(!['pelvis','torso','head'].includes(p.def.name))continue;
    const q=p.body.translation();
    for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2,.83]){
     const dir=v(Math.sin(angle),0,Math.cos(angle));
     for(const d of [.12,.4,.95,1.3])compare(-1,v(q.x-dir.x*d,q.y,q.z-dir.z*d),dir);
     compare(p.unit,q,dir);
    }
   }
   for(let x=-8;x<=8;x+=2)for(let z=-8;z<=8;z+=2)compare(-1,v(x,1,z),v(0,0,1));
   batches.push({frame,samples,baseline,optimized,positive});
  }
  console.log('CORPSE_PROBE_LOCALITY',JSON.stringify({arena,samples,baseline,optimized,positive,moving,batches}));
  assert.ok(positive>0&&moving>0,'positive and actual moving corpse coverage');
  assert.ok(optimized<baseline*.15,'skip at least 85% of expensive remote queries in this mixed fixture');
 }finally{l.dispose();}
});

test('rig ownership is exact and retired collider handles do not survive slot reuse',()=>{
 const lab=new RagdollLab();
 try{
  lab.reset('standing',42,true,'grid');
  const first=lab.addDummyAt(v(0,0,0),0,42),second=lab.addDummyAt(v(4,0,0),0,77);
  const former=lab.get('torso',first).collider.handle;
  assert.equal(lab.rigOwnerOfCollider(former),first);
  assert.equal(lab.rigOwnerOfCollider(lab.get('torso',second).collider.handle),second);
  const crate=lab.spawnProp('crate',v(0,1,6));
  assert.equal(lab.rigOwnerOfCollider(crate.collider.handle),undefined);
  assert.ok(lab.removeDummy(first));
  assert.equal(lab.rigOwnerOfCollider(former),undefined);
  const replacement=lab.addDummyAt(v(-3,0,0),0,81);
  assert.equal(replacement,first);
  assert.equal(lab.rigOwnerOfCollider(lab.get('torso',replacement).collider.handle),replacement);
  assert.equal(lab.rigOwnerOfCollider(former),undefined);
 }finally{lab.dispose();}
});
