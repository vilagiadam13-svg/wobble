// Diagnostic only: exact #83 armed fixture, copied from unchanged production regression.
// Compare local solver budgets without editing gameplay or treating failed alternatives as passes.
import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {LOG_TRAP,TIMBER,logTrapPoint} from '../src/arena-layout.ts';
import {impactLogEligible,TRAP_BLAST_RADIUS,IMPACT_LOG_RECHARGE} from '../src/arena-destruction.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();
const c=Math.cos(LOG_TRAP.yaw),s=Math.sin(LOG_TRAP.yaw);
const tick=(lab,n)=>{for(let i=0;i<n;i++){lab.step();lab.resolveDestruction();lab.destruction.drainEffects();}};
const identity={x:0,y:0,z:0,w:1},horizontal={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2};
const norm=p=>Math.hypot(p.x,p.y,p.z);
const diff=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const counts=l=>{let bodies=0,colliders=0;l.world.forEachRigidBody(()=>bodies++);l.world.forEachCollider(()=>colliders++);return {bodies,colliders,props:l.props.length};};
const blasts=events=>events.filter(e=>e.kind==='blast');
function fixture(){
 const lab=new RagdollLab();lab.reset('standing',42,true,'timber');tick(lab,120);
 const logs=lab.props.filter(p=>p.def.name==='Log');assert.equal(logs.length,5);
 assert.equal(logs.filter(p=>lab.destruction.isImpactLog(p)).length,1);assert.ok(lab.destruction.isImpactLog(logs[1]));
 assert.equal(lab.destruction.blastCount,0);assert.equal(lab.destruction.releaseLogs(lab),true);assert.equal(lab.destruction.releaseLogs(lab),false);
 for(const p of logs)p.body.setBodyType(RAPIER.RigidBodyType.Fixed,true);
 return {lab,logs,source:logs[1]};
}
function pose(lab,p,pos,velocity){
 p.body.setBodyType(RAPIER.RigidBodyType.Dynamic,true);p.body.setTranslation(pos,true);p.body.setRotation(horizontal,true);
 p.body.setLinvel(velocity,true);p.body.setAngvel(v(0,0,0),true);lab.world.propagateModifiedBodyPositionsToColliders();
}
const landing=(lab,p)=>pose(lab,p,v(9.5843,lab.groundHeight(9.5843,3.4157)+.9,3.4157),v(s*3.5,-5,c*3.5));
function advance(lab,n,held=null){const events=[];for(let i=0;i<n;i++){lab.step();lab.resolveDestruction(held);events.push(...lab.destruction.drainEffects());}return events;}
function impact(lab,p,targets,options={}){
 const events=[];let hit=null;
 for(let i=0;i<60;i++){
  lab.step();let impulse=0;
  for(const col of new Set(targets)){if(!col)continue;lab.world.contactPair(p.collider,col,m=>{for(let j=0;j<m.numContacts();j++)impulse=Math.max(impulse,m.contactImpulse(j));});}
  if(!hit&&impulse>20){
   const before=p.body.linvel();const inspect=options.beforeResolve?.();
   lab.resolveDestruction(options.held??null);const e=lab.destruction.drainEffects();events.push(...e);
   hit={tick:lab.simulationTick,impulse,events:blasts(e),delta:diff(p.body.linvel(),before),response:inspect?.()};
   events.push(...advance(lab,options.tail??30,options.held??null));break;
  }
  lab.resolveDestruction(options.held??null);events.push(...lab.destruction.drainEffects());
 }
 assert.ok(hit,'fixture must make actual heavy solver contact');return {hit,events};
}
function separate(lab,p,n=90){
 pose(lab,p,v(0,70,-3),v(0,0,0));return advance(lab,n);
}
for(const solverIterations of [0,24,32,48,64])test('diagnostic armed landing local iterations '+solverIterations,()=>{
 const applyBlast=solverIterations!==0;
 const {lab,source,logs}=fixture();try{
  landing(lab,source);
  if(!applyBlast)lab.destruction.triggerBlast=()=>{};
   if(solverIterations>24){const boost=lab.destruction.boostLandingSolver.bind(lab.destruction);lab.destruction.boostLandingSolver=function(body){boost(body);body.setAdditionalSolverIterations(Math.max(body.additionalSolverIterations(),solverIterations));};}
  const options={tail:0,held:null,beforeResolve:()=>{
   const p=source.body.translation(),spawn=(x,z)=>lab.addDummyAt(v(x,lab.groundHeight(x,z),z),0,42);
   const batId=spawn(p.x+1.6,p.z),fistId=spawn(p.x-1.6,p.z),farId=spawn(p.x+11,p.z),heldId=spawn(p.x,p.z+2);
   assert.ok([batId,fistId,farId,heldId].every(i=>i!==null));
   options.held=lab.get('torso',heldId);
   const match=new BoxingMatch(lab,true),bat=match.equipThunder(batId),fist=match.equipFist(fistId),health=[...match.health];assert.ok(bat?.joint&&fist?.joint);
   const refs=[...lab.parts.map(p=>({unit:p.unit,body:p.body})),{unit:batId,body:bat.body},{unit:fistId,body:fist.body},{unit:fistId,body:fist.glove}];
   const before=refs.map(x=>x.body.linvel()),initial=counts(lab),charge=bat.remaining,solvers=[batId,fistId,farId,heldId].map(i=>lab.get('pelvis',i).body.additionalSolverIterations());
   return ()=>{
    const by=id=>refs.flatMap((x,k)=>x.unit===id?[diff(x.body.linvel(),before[k])]:[]);
    const a=by(batId),b=by(fistId),far=by(farId),held=by(heldId);
    if(applyBlast)assert.ok([a,b].every(ds=>Math.hypot(ds[0].x,ds[0].z)>=3.5&&ds[0].y>=1.8&&ds.every(d=>norm(d)<=Math.hypot(12,6)+.001&&norm(diff(d,ds[0]))<.002)));
    else assert.ok([...a,...b].every(d=>norm(d)<.001),'control has no velocity increment');
    assert.ok(far.every(d=>norm(d)<.001)&&held.every(d=>norm(d)<.001),'distant and grabbed rigs unchanged');
    assert.deepEqual(match.health,health);assert.deepEqual(counts(lab),initial);assert.equal(bat.remaining,charge);assert.ok(bat.joint&&fist.joint);
    const after=[batId,fistId,farId,heldId].map(i=>lab.get('pelvis',i).body.additionalSolverIterations());
    if(applyBlast){assert.ok(after[0]>solvers[0]&&after[1]>solvers[1],'only launched connected rigs receive temporary solver assistance');}
    else assert.deepEqual(after,solvers);
    assert.deepEqual(after.slice(2),solvers.slice(2));
    return {bat:a[0],fist:b[0],far:far[0],other:held[0],counts:initial,solvers,after};
   };
  }};
  const result=impact(lab,source,[lab.ground,lab.terrain],options);
  assert.equal(result.hit.events.length,applyBlast?1:0);if(applyBlast)assert.ok(result.hit.delta.y>=3&&norm(result.hit.delta)<=Math.hypot(7,8)+.002);else assert.ok(norm(result.hit.delta)<.001);
  console.log('IMPACT_LOG_ARMED',JSON.stringify(result.hit.response));
  // Step actual armed rigs through the physical landing. No scripted HP,
  // instant death, or direct pose writes from the blast itself.
  const before=lab.integrityRepairs,repairs=[],repair=lab.repairSeparatedRigs.bind(lab);let maximum=0;const recent=[],repairWindows=[];const contactsFor=part=>{const out=[];lab.world.contactPairsWith(part.collider,other=>{let impulse=0;lab.world.contactPair(part.collider,other,m=>{for(let j=0;j<m.numContacts();j++)impulse+=Math.max(0,m.contactImpulse(j));});if(impulse<=0)return;const body=other.parent();const peer=lab.parts.find(p=>p.collider.handle===other.handle)??lab.props.find(p=>p.collider.handle===other.handle);const index=lab.staticColliders.findIndex(c=>c.handle===other.handle);out.push({part:part.def.name,other:peer?`${peer.unit}:${peer.def.name}`:other.handle===lab.terrain?.handle?'terrain':other.handle===lab.ground?.handle?'ground':index>=0?TIMBER.blocks[index]?.tag??'static':body?.isFixed()?'other-fixed':'other-dynamic',impulse,point:other.translation(),velocity:body?.linvel()});});return out;};
  lab.repairSeparatedRigs=function(){
   const gaps=lab.joints.map(j=>({unit:j.a.unit,a:j.a.def.name,b:j.b.def.name,gap:norm(diff(add(j.a.body.translation(),rotate(j.la,j.a.body.rotation())),add(j.b.body.translation(),rotate(j.lb,j.b.body.rotation()))))}));
   const worst=gaps.sort((a,b)=>b.gap-a.gap)[0];maximum=Math.max(maximum,worst?.gap??0);
   const unit=lab.units[1];const focal=[...unit.values()].filter(p=>/foot|shin|pelvis|torso/.test(p.def.name));const contacts=focal.flatMap(contactsFor).sort((a,b)=>b.impulse-a.impulse).slice(0,8);const frame={tick:lab.simulationTick,worst,unitWorst:gaps.filter(g=>g.unit===1).slice(0,3),solver:unit.get('pelvis').body.additionalSolverIterations(),pelvis:unit.get('pelvis').body.translation(),pelvisV:unit.get('pelvis').body.linvel(),source:source.body.translation(),sourceV:source.body.linvel(),contacts};recent.push(frame);if(recent.length>10)recent.shift();
    const count=lab.integrityRepairs;repair();if(lab.integrityRepairs!==count)repairWindows.push([...recent]);
   if(lab.integrityRepairs!==count)repairs.push({tick:lab.simulationTick,worst,units:lab.units.map((r,i)=>({i,p:r.get('pelvis')?.body.translation(),v:r.get('pelvis')?.body.linvel(),bat:!!lab.weapons.get(i)?.joint,fist:!!lab.fists.get(i)?.joint}))});
  };
  // A recoiling source can legitimately produce subsequent blasts. Test
  // restoration after the last actual launch rather than the first.
  let lastBlast=lab.destruction.blastCount,lastBlastTick=lab.simulationTick,extra=0;
  const repeatTrace=[];
  for(let i=0;i<720;i++){
   const events=advance(lab,1);if(lab.destruction.blastCount!==lastBlast){lastBlast=lab.destruction.blastCount;lastBlastTick=lab.simulationTick;repeatTrace.push({tick:lastBlastTick,point:blasts(events)[0]?.point,source:source.body.translation(),velocity:source.body.linvel(),chain:lab.destruction.recoilChain});}
   extra=i+1;if(extra>=180&&lab.simulationTick-lastBlastTick>=125)break;
  }
  console.log('IMPACT_LOG_CHAIN_TRACE',JSON.stringify({applyBlast,repeatTrace,extra,lastBlastTick,quiet:lab.simulationTick-lastBlastTick,maximum,repairCount:repairs.length}));
  assert.ok(lab.simulationTick-lastBlastTick>=125,'fixture must reach a full quiet landing window');
  const restored=lab.units.map(r=>r.get('pelvis').body.additionalSolverIterations());
  console.log('IMPACT_RIG_REPAIR_TRACE',JSON.stringify({applyBlast,maximum,repairs,restored,extra,lastBlast,lastBlastTick}));
  assert.deepEqual(restored,result.hit.response.solvers,'restore each original solver budget after landing window');
  assert.ok(lab.parts.every(p=>Object.values(p.body.translation()).every(Number.isFinite)));
  console.log('LANDING_DIAGNOSTIC',JSON.stringify({solverIterations,repairCount:lab.integrityRepairs-before,maximum,repeatTrace,repairWindows}));
   if(!applyBlast)assert.equal(lab.integrityRepairs,before,'unlaunched control must remain clean');
   if(solverIterations===24)assert.ok(lab.integrityRepairs>before,'diagnostic must reproduce the known #83 failure at baseline local budget');
   // Alternatives are measurements, not passing gameplay gates; original strict test is unchanged.
  assert.ok(logs.every(p=>lab.props.includes(p)));
 }finally{lab.dispose();}
});
