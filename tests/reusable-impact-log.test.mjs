// Director #69: fictional game-only impact-burst log regression.
// Controlled initial body poses are fixtures; every measured impact is an
// actual Rapier solver contact and every burst must come from production.
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {LOG_TRAP,logCentres} from '../src/arena-layout.ts';
import {BoxingMatch} from '../src/boxing.ts';
import * as THREE from 'three';
import {TimberEffects,DUST_CAP,DIRT_CAP} from '../src/timber-effects.ts';
import {BLAST_PARTICLE_CAP,BLAST_DRAW_CAP} from '../src/log-trap-blast-fx.ts';
await RAPIER.init();
const q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
const downhill=v(Math.sin(LOG_TRAP.yaw),0,Math.cos(LOG_TRAP.yaw));
const norm=p=>Math.hypot(p.x,p.y,p.z);
const diff=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const groundPoint={x:9.5843,z:3.4157}; // observed #49 actual ground contact
const count=lab=>{let bodies=0,colliders=0,joints=0;lab.world.forEachRigidBody(()=>bodies++);lab.world.forEachCollider(()=>colliders++);lab.world.impulseJoints.forEach(()=>joints++);return {bodies,colliders,joints};};
function advance(lab,n){const all=[];for(let i=0;i<n;i++){lab.step();lab.resolveDestruction();all.push(...lab.destruction.drainEffects());}return all;}
const blasts=events=>events.filter(e=>e.kind==='blast');
function fixture(){
 const lab=new RagdollLab();lab.reset('standing',42,true,'timber');advance(lab,120);
 // Stable identity by actual registered spawn order. A/B #69 agree the
 // central lower-row log (logCentres()[1]) is the special fantasy log.
 const logs=lab.props.filter(p=>p.def.name==='Log'||p.def.name==='Impact log'||p.def.name==='Explosive log');
 assert.equal(logs.length,5,'five original physical logs');
 assert.equal(lab.destruction.releaseLogs(lab),true);
 for(const p of logs)p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
 return {lab,logs,source:logs[1],ordinary:logs[0]};
}
function pose(lab,p,pos,velocity){
 p.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);
 p.body.setTranslation(pos,true);p.body.setRotation(q,true);
 p.body.setLinvel(velocity,true);p.body.setAngvel(v(0,0,0),true);
 lab.world.propagateModifiedBodyPositionsToColliders();
}
function contact(lab,p,targets){
 let max=0,total=0;
 for(const other of new Set(targets)){if(!other)continue;
  lab.world.contactPair(p.collider,other,m=>{for(let i=0;i<m.numContacts();i++){const j=Math.max(0,m.contactImpulse(i));max=Math.max(max,j);total+=j;}});
 }return {max,total};
}
function impact(lab,p,targets,{tail=30,beforeResolve}={}){
 let hit=null;const events=[];let fixtureResult=null;
 for(let i=0;i<60;i++){
  const pre=p.body.linvel();lab.step();const j=contact(lab,p,targets);
  if(!hit&&j.max>20){hit={tick:lab.simulationTick,impulse:j,pre};const afterSolver=p.body.linvel(),before=count(lab);fixtureResult=beforeResolve?.();
   lab.resolveDestruction();const actual=lab.destruction.drainEffects();events.push(...actual);hit.sourceDelta=diff(p.body.linvel(),afterSolver);hit.atImpact=blasts(actual);hit.before=before;hit.after=count(lab);
   for(let k=0;k<tail;k++)events.push(...advance(lab,1));break;
  }else{lab.resolveDestruction();events.push(...lab.destruction.drainEffects());}
 }
 assert.ok(hit,'fixture must produce real measured heavy contact');
 return {hit,events,fixtureResult};
}
const landing=(lab,p)=>pose(lab,p,v(groundPoint.x,lab.groundHeight(groundPoint.x,groundPoint.z)+.9,groundPoint.z),v(downhill.x*3.5,-5,downhill.z*3.5));
function separated(lab,p){
 // Disjoint airborne phase: no contact and more than proposed short
 // recharge. Time advances through the actual fixed-step resolver.
 pose(lab,p,v(0,70,-3),v(0,0,0));
 return advance(lab,90);
}
test('same impact log bursts on distinct heavy terrain, prop and terrain contacts, never timer or persistent manifold spam',()=>{
 const {lab,logs,source}=fixture();try{
  const handle=source.body.handle,mass=source.body.mass(),initial=count(lab);
  landing(lab,source);const first=impact(lab,source,[lab.ground,lab.terrain]);
  const gap1=separated(lab,source);
  // Actual high-altitude heavy prop collision isolates the target pair from
  // floor and existing map scenery. Both objects use actual physics bodies.
  const prop=lab.spawnProp('block',v(0,45,2));assert.ok(prop);
  pose(lab,source,v(0,45,-1),v(0,0,10));
  const second=impact(lab,source,[prop.collider]);
  const gap2=separated(lab,source);
  lab.removeProp(prop);
  landing(lab,source);const third=impact(lab,source,[lab.ground,lab.terrain]);
  const details=[first,second,third].map(x=>({tick:x.hit.tick,impulse:x.hit.impulse,events:blasts(x.events).length,atImpact:x.hit.atImpact.length,sourceDelta:x.hit.sourceDelta}));
  console.log('REUSABLE_LOG_IMPACTS',JSON.stringify({seed:42,details,quiet:[blasts(gap1).length,blasts(gap2).length],initial,final:count(lab)}));
  for(const [i,x] of [first,second,third].entries()){assert.equal(x.hit.atImpact.length,1,'impact '+(i+1)+' must trigger exactly one real burst');assert.equal(blasts(x.events).length,1,'continuous contacts must not repeatedly trigger');assert.ok(x.hit.sourceDelta.y>=3&&norm(x.hit.sourceDelta)<=Math.hypot(2.8,6.4)+.002,'marked log gets a bounded cartoon recoil on real contact');}
  assert.equal(blasts(gap1).length+blasts(gap2).length,0,'airborne cooldown never triggers an event');
  assert.equal(source.body.handle,handle);assert.equal(source.body.mass(),mass);assert.ok(logs.every(p=>lab.props.includes(p)));
  // Do not forbid legitimate later physical destruction of scenery.
  assert.deepEqual(second.hit.after,second.hit.before,'isolated airborne burst adds no cosmetic physics bodies');
 }finally{lab.dispose();}
});
test('ordinary trap log heavy ground contact stays ordinary',()=>{
 const {lab,ordinary}=fixture();try{
  landing(lab,ordinary);const hit=impact(lab,ordinary,[lab.ground,lab.terrain]);
  console.log('REUSABLE_LOG_ORDINARY',JSON.stringify({impulse:hit.hit.impulse,events:blasts(hit.events).length}));
  assert.equal(blasts(hit.events).length,0,'four unmarked logs do not burst');
 }finally{lab.dispose();}
});
test('impact burst strongly launches nearby rig coherently, preserves far rig and never awards scripted HP',()=>{
 const {lab,source}=fixture();try{
  landing(lab,source);
  let measure=null;
  const hit=impact(lab,source,[lab.ground,lab.terrain],{tail:0,beforeResolve:()=>{
   // Controlled fixture added only after the actual solver impact, so
   // nearby actors cannot alter whether the source collision occurred.
   const pos=source.body.translation(),near=v(pos.x+1.6,0,pos.z),far=v(pos.x+11,0,pos.z);
   const add=p=>lab.addDummyAt(v(p.x,lab.groundHeight(p.x,p.z),p.z),0,42);
   const n=add(near),f=add(far);assert.ok(n!==null&&f!==null);
   const match=new BoxingMatch(lab,true),hp=[...match.health],before=[...lab.units[n].values(),...lab.units[f].values()].map(p=>({p,vel:p.body.linvel()}));
   const initial=count(lab);
   measure=()=>({near:before.filter(x=>x.p.unit===n).map(x=>diff(x.p.body.linvel(),x.vel)),far:before.filter(x=>x.p.unit===f).map(x=>diff(x.p.body.linvel(),x.vel)),hpBefore:hp,hpAfter:[...match.health],initial,after:count(lab),repairs:lab.integrityRepairs});
  }});
  assert.ok(measure);const r=measure();console.log('REUSABLE_LOG_RIG_RESPONSE',JSON.stringify({contact:hit.hit,near:r.near[0],far:r.far[0],hpBefore:r.hpBefore,hpAfter:r.hpAfter,counts:r.after}));
  assert.equal(hit.hit.atImpact.length,1);
  const dv=r.near[0];assert.ok(Math.hypot(dv.x,dv.z)>=3.5&&dv.y>=1.8,'nearby fighter should visibly launch, not merely nudge');
  assert.ok(r.near.every(d=>norm(diff(d,dv))<.002),'coherent velocity budget protects joints');
  assert.ok(r.far.every(d=>norm(d)<.001),'distant rig unaffected');assert.deepEqual(r.hpAfter,r.hpBefore);assert.deepEqual(r.after,r.initial);
 }finally{lab.dispose();}
});

test('successive spatially separated burst visuals recycle bounded instances while earlier smoke still exists',()=>{
 const fx=new TimberEffects(),cam=new THREE.Vector3(5,5,5),a=v(0,0,0),b=v(12,0,0),evt=point=>({kind:'blast',point,strength:1,velocity:v(2,-3,1)});
 const pools=Object.values(fx.blast.pools).map(p=>p.mesh);
 fx.emit(evt(a),cam);for(let i=0;i<36;i++)fx.update(1/60);
 assert.ok(fx.blast.counts.smoke>0,'first impact still has smoke after proposed short recharge');
 fx.emit(evt(b),cam);for(let i=0;i<10;i++)fx.update(1/60);
 assert.ok(fx.blast.counts.core>0&&fx.blast.counts.smoke>0);
 const xs=layer=>{const mesh=fx.blast.pools[layer].mesh,m=new THREE.Matrix4(),r=[];for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,m);assert.ok(m.elements.every(Number.isFinite));r.push(m.elements[12]);}return r;};
 assert.ok(xs('core').every(x=>x>8),'new impact appears at new contact, not original trap location');
 assert.ok(xs('smoke').some(x=>x<5)&&xs('smoke').some(x=>x>8),'old residual and new smoke can coexist');
 for(let k=0;k<12;k++){fx.emit(evt(k%2?a:b),cam);for(let i=0;i<36;i++)fx.update(1/60);assert.ok(fx.blast.activeCount<=BLAST_PARTICLE_CAP&&fx.activeCount<=BLAST_PARTICLE_CAP+DUST_CAP+DIRT_CAP);assert.equal(fx.blast.group.children.length,BLAST_DRAW_CAP);assert.ok(fx.shakeOffset(new THREE.Vector3()).length()<=.142);}
 assert.deepEqual(Object.values(fx.blast.pools).map(p=>p.mesh),pools,'no allocation of additional mesh pools');
 for(let i=0;i<120;i++)fx.update(1/60);assert.equal(fx.activeCount,0);assert.equal(fx.blast.group.parent,null);fx.clear();assert.equal(fx.shakeOffset(new THREE.Vector3()).length(),0);
});
