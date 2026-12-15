import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {TIMBER,RAM_TRAP,LOG_TRAP} from '../src/arena-layout.ts';
import {makeTimberFort} from '../src/arena-map-model.ts';
import {makeArenaProp,makeCrateFragment} from '../src/arena-prop-models.ts';
import {cratePanels,fractureGroups,panelVolume} from '../src/crate-shell.ts';
import {impactWork} from '../src/arena-destruction.ts';
import {placementStatus} from '../src/sandbox-catalog.ts';
import {arenaObstacles} from '../src/arena-navigation.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {normalizeConfig} from '../src/sandbox-config.ts';
await RAPIER.init();
const tick=(l,n)=>{for(let i=0;i<n;i++){l.step();l.resolveDestruction();}};
test('Timber Fort has batched geometry, actual walls and safe ground placement',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 assert.equal(l.staticColliders.length,TIMBER.blocks.length);assert.ok(l.staticColliders.every(c=>c.parent().isFixed()));
 assert.equal(l.props.filter(p=>p.def.name==='Log').length,3);assert.equal(l.props.filter(p=>p.def.name==='Crate').length,2);
 assert.equal(placementStatus(l,'plain',v(0,0,2)),null);
 assert.notEqual(placementStatus(l,'plain',v(8.15,0,-8.5)),null);
 assert.notEqual(placementStatus(l,'plain',v(11,0,0)),null);
 assert.ok(arenaObstacles(l).length>l.props.length);
 const fort=makeTimberFort();assert.equal(fort.group.children.length,3);assert.ok(fort.group.children[0].geometry.getAttribute('position').count>1000);
 assert.ok(makeArenaProp('log').geometry.getAttribute('position').count>100);
 assert.ok(makeArenaProp('fragment').geometry.getAttribute('position').count>100);
 assert.deepEqual(normalizeConfig({arena:'timber',shadows:false}),{arena:'timber',shadows:false});
 l.reset('standing',42,true,'grid');assert.equal(l.staticColliders.length,0);assert.equal(l.props.length,0);
 }finally{l.dispose();}
});
test('settling physics never breaks a crate or releases the log bundle',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');tick(l,240);
 assert.equal(l.destruction.cratesBroken,0);assert.equal(l.destruction.logsReleased,false);assert.equal(l.destruction.ramReleased,false);
 assert.equal(impactWork(100,1),0);assert.equal(impactWork(1,20),0);
 assert.ok(impactWork(12,6)>impactWork(6,4));
 }finally{l.dispose();}
});
test('a real heavy collision fractures a crate into mass-conserving physical pieces',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');tick(l,120);l.setGravity(0);
 const target=l.props.find(p=>p.def.name==='Crate'),p=target.body.translation(),mass=target.body.mass();
 const hammer=l.spawnProp('block',v(p.x+2,p.y,p.z));hammer.body.setLinvel(v(-12,0,0),true);
 tick(l,40);
 const debris=l.props.filter(p=>p.def.name==='Wood fragment');
 console.log('FORT_CRATE',JSON.stringify({broken:l.destruction.cratesBroken,pieces:debris.length,mass:debris.reduce((s,p)=>s+p.body.mass(),0)}));
 assert.equal(l.destruction.cratesBroken,1);assert.ok(debris.length>=4&&debris.length<=6);assert.equal(debris.flatMap(p=>p.shell).length,6);assert.ok(debris.every(p=>p.shell.every(f=>f.size.z<.1)));assert.ok(Math.abs(debris.reduce((s,p)=>s+p.body.mass(),0)-mass)<.001);
 assert.ok(debris.every(p=>p.body.isDynamic()));
 }finally{l.dispose();}
});
test('a physical hit breaks the timber lashings and frees all three logs to roll',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');tick(l,120);
 const logs=l.props.filter(p=>p.def.name==='Log'),start=logs.map(p=>p.body.translation());
 const p=logs[0].body.translation(),hammer=l.spawnProp('block',v(p.x,p.y+2.2,p.z));
 hammer.body.setLinvel(v(0,-12,0),true);tick(l,150);
 const moved=logs.map((p,i)=>Math.hypot(p.body.translation().x-start[i].x,p.body.translation().z-start[i].z));
 console.log('FORT_LOGS',JSON.stringify({released:l.destruction.logsReleased,moved}));
 assert.equal(l.destruction.logsReleased,true);assert.ok(Math.max(...moved)>.65);
 }finally{l.dispose();}
});
test('a rolling log can physically damage a Wobbler, not via a proximity trigger',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'grid');l.addDummyAt(v(0,0,0));l.setGravity(0);
 const m=new BoxingMatch(l,true),p=l.get('torso').body.translation();
 const log=l.spawnCustomProp('Log','cylinder',v(.66,2.85,.66),30,0x98633c,v(p.x,p.y,p.z-2),{x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2});
 log.body.setLinvel(v(0,0,10),true);
 for(let i=0;i<35;i++){m.manualStep();m.capturePhysics();l.step();m.afterStep();}
 console.log('FORT_LOG_DAMAGE',JSON.stringify({health:m.health[0],hits:m.physicalHits}));assert.ok(m.health[0]<100);assert.ok(m.physicalHits>0);
 }finally{l.dispose();}
});

test('seeded crate fracture partitions the original six hollow walls into 4–6 pieces',()=>{
 const counts=new Set();for(let i=0;i<60;i++){const groups=fractureGroups(i);counts.add(groups.length);assert.deepEqual(groups.flat().sort((a,b)=>a-b),[0,1,2,3,4,5]);assert.deepEqual(groups,fractureGroups(i));}
 assert.deepEqual([...counts].sort(),[4,5,6]);
 const panels=cratePanels(v(.78,.78,.78));assert.ok(panels.reduce((s,p)=>s+panelVolume(p),0)<.78**3*.6);
 const l=new RagdollLab();try{l.reset('standing',42,true,'timber');const crate=l.props.find(p=>p.def.name==='Crate');assert.equal(crate.body.numColliders(),6);const m=makeCrateFragment(panels);assert.ok(m.geometry.getAttribute('position').count>100);m.geometry.dispose();}finally{l.dispose();}
});
test('physical levers release logs and gravity-powered ram, which swings through the yard',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');tick(l,120);
 const logLever=l.props.find(p=>p.def.name==='Log lever'),ramLever=l.props.find(p=>p.def.name==='Ram lever');
 const logs=l.props.filter(p=>p.def.name==='Log'),ram=l.destruction.ram;
 assert.ok(ram&&logLever&&ramLever);assert.ok(logs.every(p=>p.body.mass()>=49));assert.equal(l.destruction.logsReleased,false);assert.equal(l.destruction.ramReleased,false);
 const start=ram.body.translation();
 for(const p of [logLever,ramLever])p.body.applyImpulseAtPoint(v(0,0,9),v(p.body.translation().x,p.body.translation().y+.32,p.body.translation().z),true);
 let maxTravel=0,maxSpeed=0;
 for(let i=0;i<240;i++){tick(l,1);const q=ram.body.translation();maxTravel=Math.max(maxTravel,Math.abs(q.z-start.z));const vel=ram.body.linvel();maxSpeed=Math.max(maxSpeed,Math.hypot(vel.x,vel.y,vel.z));}
 console.log('FORT_TRAPS',JSON.stringify({logs:l.destruction.logsReleased,ram:l.destruction.ramReleased,maxTravel,maxSpeed}));
 assert.equal(l.destruction.logsReleased,true);assert.equal(l.destruction.ramReleased,true);assert.ok(maxTravel>2);assert.ok(maxSpeed>3);
 }finally{l.dispose();}
});
