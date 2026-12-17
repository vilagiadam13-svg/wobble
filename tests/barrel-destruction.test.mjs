import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {barrelPanels,barrelFractureGroups,isBarrelLid} from '../src/barrel-shell.ts';
import {makeArenaProp,makeBarrelFragment} from '../src/arena-prop-models.ts';
await RAPIER.init();
const tick=(l,n,held=null)=>{for(let i=0;i<n;i++){l.step();l.resolveDestruction(held);}};
const fragments=l=>l.props.filter(p=>p.def.name==='Barrel fragment');
test('barrel partitions all twelve staves and both lids into 5–6 seeded fragments',()=>{
 const kinds=new Set();
 for(let seed=0;seed<100;seed++){
  const g=barrelFractureGroups(seed);kinds.add(g.length);
  assert.deepEqual(g.flat().sort((a,b)=>a-b),Array.from({length:14},(_,i)=>i));
  assert.deepEqual(g,barrelFractureGroups(seed));
  assert.ok(g.slice(0,-2).every(a=>a.every((n,i)=>i===0||n===(a[i-1]+1)%12)));
 }
 assert.deepEqual([...kinds].sort(),[5,6]);
});
test('intact barrel is one mesh and fragment art retains the same panel geometry',()=>{
 const full=makeArenaProp('barrel'),panels=barrelPanels(v(1,1,1)),piece=makeBarrelFragment(panels);
 assert.equal(full.geometry.getAttribute('position').count,piece.geometry.getAttribute('position').count);
 assert.deepEqual(full.geometry.getAttribute('position').array,piece.geometry.getAttribute('position').array);
 assert.ok(full.geometry.getAttribute('position').count<8000);
 assert.ok(full.geometry.boundingBox.min.y>=-.503&&full.geometry.boundingBox.max.y<=.503);
 piece.geometry.dispose();
});
test('ordinary settling and light barrel contact do not fracture',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'grid');const b=l.spawnProp('barrel',v(0,.465,0));tick(l,240);
 assert.equal(l.destruction.barrelsBroken,0);assert.ok(l.props.includes(b));
 l.setGravity(0);const other=l.spawnProp('crate',v(1,.465,0));other.body.setLinvel(v(-1,0,0),true);tick(l,120);
 assert.equal(l.destruction.barrelsBroken,0);
 }finally{l.dispose();}
});
test('real heavy collision breaks barrel into physical staves and lids conserving mass',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'grid');l.setGravity(0);
 const b=l.spawnProp('barrel',v(0,2,0),.35),mass=b.body.mass();
 const hammer=l.spawnProp('block',v(2,2,0));hammer.body.setLinvel(v(-12,0,0),true);
 tick(l,40);const pieces=fragments(l);
 console.log('BARREL_BREAK',JSON.stringify({broken:l.destruction.barrelsBroken,pieces:pieces.length,colliders:pieces.reduce((s,p)=>s+p.colliders.length,0),mass:pieces.reduce((s,p)=>s+p.body.mass(),0)}));
 assert.equal(l.destruction.barrelsBroken,1);assert.equal(l.destruction.cratesBroken,0);assert.ok(!l.props.includes(b));
 assert.ok(pieces.length>=5&&pieces.length<=6);
 assert.equal(pieces.reduce((s,p)=>s+p.colliders.length,0),14);
 assert.deepEqual(pieces.flatMap(p=>p.shell.map(s=>s.face)).sort((a,b)=>a-b),Array.from({length:14},(_,i)=>i));
 assert.ok(Math.abs(pieces.reduce((s,p)=>s+p.body.mass(),0)-mass)<.001);
 for(const p of pieces){assert.ok(p.body.isDynamic());assert.ok(Object.values(p.body.translation()).every(Number.isFinite));
  for(let i=0;i<p.shell.length;i++)assert.equal(p.colliders[i].shapeType(),isBarrelLid(p.shell[i])?RAPIER.ShapeType.Cylinder:RAPIER.ShapeType.ConvexPolyhedron);
  const mesh=makeBarrelFragment(p.shell);assert.ok(mesh.geometry.getAttribute('position').count>0);mesh.geometry.dispose();
 }
 tick(l,180);assert.equal(l.destruction.barrelsBroken,1);
 l.reset('standing',42,true,'grid');assert.equal(l.destruction.barrelsBroken,0);assert.equal(fragments(l).length,0);
 }finally{l.dispose();}
});
test('barrels and crates share a bounded physical debris budget',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'grid');l.setGravity(0);
 const targets=[];
 for(let i=0;i<8;i++)targets.push(l.spawnProp(i%2?'crate':'barrel',v(i*2-7,4,0)));
 // Deterministic stress fixture isolates the budget from contact trajectories.
 for(const p of targets)l.destruction.stress.set(p,1000);
 l.resolveDestruction();
 const debris=l.props.filter(p=>p.def.name==='Wood fragment'||p.def.name==='Barrel fragment');
 assert.ok(debris.length>=18&&debris.length<=24);assert.ok(l.destruction.cratesBroken>0&&l.destruction.barrelsBroken>0);
 for(let i=0;i<10;i++)l.resolveDestruction();
 assert.equal(l.props.filter(p=>p.def.name==='Wood fragment'||p.def.name==='Barrel fragment').length,debris.length);
 }finally{l.dispose();}
});
test('a grabbed barrel defers fracture until release',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'grid');const p=l.spawnProp('barrel',v(0,3,0));l.destruction.stress.set(p,1000);
 l.resolveDestruction(p);assert.ok(l.props.includes(p));assert.equal(l.destruction.barrelsBroken,0);
 l.resolveDestruction();assert.equal(l.destruction.barrelsBroken,1);
 }finally{l.dispose();}
});
test('broken hoops release the staves with bounded, mass-balanced separation',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'grid');l.setGravity(0);
 const barrel=l.spawnProp('barrel',v(0,4,0));const initial=v(2,.5,-1);
 barrel.body.setLinvel(initial,true);l.destruction.stress.set(barrel,80);
 l.resolveDestruction();
 const pieces=fragments(l),mass=pieces.reduce((s,p)=>s+p.body.mass(),0);
 const mean=v(0,0,0);
 for(const p of pieces){const u=p.body.linvel();for(const k of ['x','y','z'])mean[k]+=u[k]*p.body.mass()/mass;
  assert.ok(Math.hypot(u.x-initial.x,u.y-initial.y,u.z-initial.z)<3.5);
 }
 assert.ok(Math.hypot(mean.x-initial.x,mean.y-initial.y,mean.z-initial.z)<.0001);
 const lids=pieces.filter(p=>isBarrelLid(p.shell[0])).sort((a,b)=>a.body.translation().y-b.body.translation().y);
 const distance=()=>Math.abs(lids[1].body.translation().y-lids[0].body.translation().y);
 const start=distance();tick(l,20);assert.ok(distance()>start+.3);
 }finally{l.dispose();}
});
