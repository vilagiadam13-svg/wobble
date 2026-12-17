import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,rotate} from '../src/ragdoll.ts';
import {LOG_TRAP,TIMBER,logTrapPoint} from '../src/arena-layout.ts';
import {impactLogEligible,TRAP_BLAST_RADIUS,IMPACT_LOG_RECHARGE} from '../src/arena-destruction.ts';
import {BoxingMatch} from '../src/boxing.ts';
await RAPIER.init();
const c=Math.cos(LOG_TRAP.yaw),s=Math.sin(LOG_TRAP.yaw);
const toe=LOG_TRAP.length/2*Math.cos(LOG_TRAP.angle)+.12*Math.sin(LOG_TRAP.angle);
const lane=p=>({along:(p.x-LOG_TRAP.p.x)*s+(p.z-LOG_TRAP.p.z)*c,side:(p.x-LOG_TRAP.p.x)*c-(p.z-LOG_TRAP.p.z)*s});
const eligible=(p,vel,impulse)=>{const a=lane(p);return a.along>=toe-.12&&a.along<=toe+3&&Math.abs(a.side)<=LOG_TRAP.width/2+.4&&vel.x*s+vel.z*c>=1.5&&impulse>=20;};
const tick=(lab,n)=>{for(let i=0;i<n;i++){lab.step();lab.resolveDestruction();lab.destruction.drainEffects();}};
test('real released trap logs: downstream terrain contacts and physical runout trace',()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing',42,true,'timber');tick(lab,120);
  const logs=lab.props.filter(p=>p.def.name==='Log'),initial=logs.map(p=>p.body.translation());
  assert.equal(logs.length,5);assert.ok(logs.every(p=>Math.abs(p.body.mass()-250)<.01));
  assert.equal(lab.destruction.releaseLogs(lab),true);
  const trace=[],blockers=new Map(),groundContacts=[];let firstEligible=null,firstGround=null;
  for(let i=1;i<=360;i++){
   const before=logs.map(p=>p.body.linvel());lab.step();
   for(const [k,p] of logs.entries())lab.world.contactPairsWith(p.collider,other=>{
    if(!other.parent()?.isFixed())return;
    const ground=other.handle===lab.ground?.handle||other.handle===lab.terrain?.handle;
    let impulse=0;
    lab.world.contactPair(p.collider,other,(man,flip)=>{
     for(let j=0;j<man.numContacts();j++){
      const n=Math.max(0,man.contactImpulse(j));impulse+=n;
      if(!ground||n<=0)continue;
      const local=flip?man.localContactPoint1(j):man.localContactPoint2(j);
      if(!local)continue;
      const point=add(other.translation(),rotate(local,other.rotation()));
      const contact={tick:i,log:k,point,...lane(point),forward:before[k].x*s+before[k].z*c,impulse:n};
      firstGround??=contact;
      if(eligible(point,before[k],n)){firstEligible??=contact;if(groundContacts.length<8)groundContacts.push(contact);}
     }
    });
    if(!ground&&impulse>10){
     const idx=lab.staticColliders.findIndex(col=>col.handle===other.handle),b=TIMBER.blocks[idx];
     const key=String(idx),old=blockers.get(key);
     if(!old||impulse>old.impulse)blockers.set(key,{tick:i,log:k,idx,tag:b?.tag??null,point:other.translation(),impulse});
    }
   });
   lab.resolveDestruction();lab.destruction.drainEffects();
   if([30,60,90,120,180,240,360].includes(i))trace.push({tick:i,logs:logs.map((p,k)=>{const q=p.body.translation(),vel=p.body.linvel();return {log:k,position:q,...lane(q),speed:Math.hypot(vel.x,vel.z),travel:Math.hypot(q.x-initial[k].x,q.z-initial[k].z)};})});
  }
  console.log('TRAP_RUNOUT_BASELINE',JSON.stringify({seed:42,toe,firstGround,firstEligible,groundContacts,blockers:[...blockers.values()].sort((a,b)=>b.impulse-a.impulse).slice(0,12),trace}));
  assert.ok(firstGround,'released logs must actually contact terrain');
  assert.ok(trace.some(t=>t.logs.some(p=>p.travel>1)),'gravity-driven logs must move');
  assert.ok(logs.every(p=>lab.props.includes(p)&&Object.values(p.body.translation()).every(Number.isFinite)));
 }finally{lab.dispose();}
});


// Director explicitly superseded the one-shot trigger and downstream
// restriction. Preserve actual solver, identity, reset and safety tests.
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
test('heavy impact classifier rejects resting, weak, invalid contacts',()=>{
 assert.ok(impactLogEligible(100,5));
 for(const [j,s] of [[0,20],[19.9,20],[100,0],[100,2],[NaN,5],[100,Infinity]])assert.equal(impactLogEligible(j,s),false);
});
test('natural release preserves all five logs and only designated identity can burst; reset clears episode state',()=>{
 const lab=new RagdollLab();try{
  lab.reset('standing',42,true,'timber');const logs=lab.props.filter(p=>p.def.name==='Log'),handles=logs.map(p=>p.body.handle);
  assert.equal(blasts(advance(lab,120)).length,0,'bound stack cannot burst');
  assert.equal(lab.destruction.releaseLogs(lab),true);const events=advance(lab,480),b=blasts(events);
  console.log('IMPACT_LOG_NATURAL',JSON.stringify({count:b.length,points:b.map(e=>e.point),blastCount:lab.destruction.blastCount}));
  assert.ok(b.length>=1,'real natural release must produce at least one burst');assert.equal(b.length,lab.destruction.blastCount);
  assert.ok(b.length<=1+Math.floor(480/IMPACT_LOG_RECHARGE),'recharge bounds event count');
  assert.ok(logs.every((p,i)=>lab.props.includes(p)&&p.body.handle===handles[i]&&Math.abs(p.body.mass()-250)<.01));
  lab.reset('standing',42,true,'timber');assert.equal(lab.destruction.blastCount,0);assert.equal(lab.destruction.blastTriggered,false);assert.equal(lab.destruction.logsReleased,false);assert.equal(lab.destruction.drainEffects().length,0);
  assert.equal(lab.props.filter(p=>lab.destruction.isImpactLog(p)).length,1);assert.ok(!lab.destruction.isImpactLog(logs[1]));
  tick(lab,120);assert.equal(lab.destruction.releaseLogs(lab),true);assert.ok(blasts(advance(lab,480)).length>=1);
 }finally{lab.dispose();}
});
test('same impact log bursts on separated actual terrain and prop impacts, not sustained contact or cooldown timer',()=>{
 const {lab,logs,source}=fixture();try{
  const handle=source.body.handle;
  landing(lab,source);const first=impact(lab,source,[lab.ground,lab.terrain]);
  assert.equal(first.hit.events.length,1);assert.equal(blasts(first.events).length,1);
  assert.equal(blasts(separate(lab,source)).length,0);
  const target=lab.spawnProp('block',v(0,45,2));assert.ok(target);pose(lab,source,v(0,45,-1),v(0,0,10));
  const second=impact(lab,source,[target.collider]);assert.equal(second.hit.events.length,1);assert.equal(blasts(second.events).length,1);
  assert.equal(blasts(separate(lab,source)).length,0);lab.removeProp(target);
  landing(lab,source);const third=impact(lab,source,[lab.ground,lab.terrain]);assert.equal(third.hit.events.length,1);assert.equal(blasts(third.events).length,1);
  assert.equal(source.body.handle,handle);assert.equal(lab.destruction.blastCount,3);
  assert.ok([first,second,third].every(x=>x.hit.delta.y>=3&&norm(x.hit.delta)<=Math.hypot(2.8,6.4)+.002),'marked log gets bounded upward recoil');assert.ok(logs.every(p=>lab.props.includes(p)));
  console.log('IMPACT_LOG_REPEAT',JSON.stringify([first,second,third].map(x=>({tick:x.hit.tick,impulse:x.hit.impulse,events:blasts(x.events).length,sourceDelta:x.hit.delta}))));
 }finally{lab.dispose();}
});
for(const kind of ['ordinary','unregistered','held'])test('actual heavy contact does not burst: '+kind,()=>{
 const {lab,logs,source}=fixture();try{
  const p=kind==='ordinary'?logs[0]:kind==='held'?source:lab.spawnCustomProp('Log','cylinder',v(.78,3.3,.78),250,0x98633c,v(0,10,0),horizontal);assert.ok(p);
  landing(lab,p);const result=impact(lab,p,[lab.ground,lab.terrain],{held:kind==='held'?p:null});
  assert.equal(blasts(result.events).length,0);assert.equal(lab.destruction.blastCount,0);
  if(kind==='held')assert.equal(blasts(advance(lab,90)).length,0,'release cannot replay old held contact');
  console.log('IMPACT_LOG_NEGATIVE',JSON.stringify({kind,impulse:result.hit.impulse}));
 }finally{lab.dispose();}
});
for(const applyBlast of [false,true])test(applyBlast?'strong nearby response is coherent for equipped rigs, preserves distant and held rigs, no direct HP or new bodies':'matched armed fixture without blast response (diagnostic control)',()=>{
 const {lab,source,logs}=fixture();try{
  landing(lab,source);
  if(!applyBlast)lab.destruction.triggerBlast=()=>{};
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
    if(applyBlast)assert.ok([a,b].every(ds=>Math.hypot(ds[0].x,ds[0].z)>=3.5&&ds[0].y>=1.8&&ds.every(d=>norm(d)<=Math.hypot(9.5,4.8)+.001&&norm(diff(d,ds[0]))<.002)));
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
  assert.equal(result.hit.events.length,applyBlast?1:0);if(applyBlast)assert.ok(result.hit.delta.y>=3&&norm(result.hit.delta)<=Math.hypot(2.8,6.4)+.002);else assert.ok(norm(result.hit.delta)<.001);
  console.log('IMPACT_LOG_ARMED',JSON.stringify(result.hit.response));
  // Step actual armed rigs through the physical landing. No scripted HP,
  // instant death, or direct pose writes from the blast itself.
  const before=lab.integrityRepairs,repairs=[],repair=lab.repairSeparatedRigs.bind(lab);let maximum=0;
  lab.repairSeparatedRigs=function(){
   const gaps=lab.joints.map(j=>({unit:j.a.unit,a:j.a.def.name,b:j.b.def.name,gap:norm(diff(add(j.a.body.translation(),rotate(j.la,j.a.body.rotation())),add(j.b.body.translation(),rotate(j.lb,j.b.body.rotation()))))}));
   const worst=gaps.sort((a,b)=>b.gap-a.gap)[0];maximum=Math.max(maximum,worst?.gap??0);
   const count=lab.integrityRepairs;repair();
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
  assert.equal(lab.integrityRepairs,before,applyBlast?'blast should not cause emergency rig separation repair':'same unlaunched fixture must not require emergency repair');
  assert.ok(logs.every(p=>lab.props.includes(p)));
 }finally{lab.dispose();}
});

test('actual heavy contact launches the marked log and nearby released logs, leaves held and distant logs alone',()=>{
 const {lab,logs,source}=fixture();try{
  const [a,,b,held,far]=logs,handles=logs.map(p=>p.body.handle),masses=logs.map(p=>p.body.mass());
  landing(lab,source);
  const options={tail:0,held,beforeResolve:()=>{
   const p=source.body.translation();
   pose(lab,a,v(p.x+2.8,p.y+.5,p.z+1),v(0,0,0));
   pose(lab,b,v(p.x-2.8,p.y+.5,p.z-1),v(0,0,0));
   pose(lab,held,v(p.x+2,p.y+.5,p.z-3),v(0,0,0));
   pose(lab,far,v(p.x+18,p.y+.5,p.z),v(0,0,0));
   const initial=counts(lab),before=logs.map(p=>({p:p.body.worldCom(),vel:p.body.linvel(),spin:p.body.angvel()}));
   return ()=>{
    const result=logs.map((p,i)=>({i,position:before[i].p,delta:diff(p.body.linvel(),before[i].vel),spin:diff(p.body.angvel(),before[i].spin)}));
    assert.deepEqual(counts(lab),initial);
    return result;
   };
  }};
  const hit=impact(lab,source,[lab.ground,lab.terrain],options).hit;
  assert.equal(hit.events.length,1);const point=hit.events[0].point,rs=hit.response;
  console.log('CARTOON_LOG_LAUNCH',JSON.stringify({tick:hit.tick,point,impulse:hit.impulse,logs:rs}));
  assert.ok(rs[1].delta.y>=3&&norm(rs[1].delta)<=Math.hypot(2.8,6.4)+.002);
  for(const i of [0,2]){const e=rs[i],d=diff(e.position,point);assert.ok(e.delta.y>=3&&Math.hypot(e.delta.x,e.delta.z)>=3);assert.ok(e.delta.x*d.x+e.delta.z*d.z>0,'nearby log moves radially outward');assert.ok(norm(e.spin)>.05,'off-center physical impulse produces tumble');assert.ok(norm(e.delta)<=Math.hypot(10,7.2)+.002);}
  for(const i of [3,4])assert.ok(norm(rs[i].delta)<.001&&norm(rs[i].spin)<.001,'held/distant log remains unchanged');
  assert.ok(logs.every((p,i)=>lab.props.includes(p)&&p.body.handle===handles[i]&&p.body.mass()===masses[i]));
  assert.equal(lab.destruction.blastCount,1);
 }finally{lab.dispose();}
});

test('uninterrupted self-recoil diminishes, separated fresh impacts regain full recoil',()=>{
 const {lab,source}=fixture();try{
  landing(lab,source);const first=impact(lab,source,[lab.ground,lab.terrain],{tail:0}).hit;assert.equal(first.events.length,1);assert.ok(first.delta.y>=6.3);
  // Controlled fixture after the existing recharge, but inside the
  // continuous-bounce window. Still a real measured collision.
  pose(lab,source,v(0,70,-3),v(0,0,0));assert.equal(blasts(advance(lab,42)).length,0);
  landing(lab,source);const second=impact(lab,source,[lab.ground,lab.terrain],{tail:0}).hit;
  assert.equal(second.events.length,1);assert.ok(second.delta.y>3&&second.delta.y<first.delta.y*.7);
  assert.equal(blasts(separate(lab,source,125)).length,0);
  landing(lab,source);const third=impact(lab,source,[lab.ground,lab.terrain],{tail:0}).hit;
  assert.equal(third.events.length,1);assert.ok(third.delta.y>=6.3);
  console.log('CARTOON_RECOIL_RECHARGE',JSON.stringify({first:first.delta,second:second.delta,third:third.delta,ticks:[first.tick,second.tick,third.tick]}));
 }finally{lab.dispose();}
});
