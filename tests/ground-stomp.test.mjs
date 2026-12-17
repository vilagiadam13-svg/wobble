import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,add,sub,rotate,mulQ} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {FIXED_DT} from '../src/clock.ts';
import {planStomp,stompCommand,driveStomp,stompClosingSpeed,readStompContact,stompSupport,STOMP_LIFT,STOMP_STRIKE,STOMP_DURATION,STOMP_COOLDOWN,GroundStompMove,validStompPlan} from '../src/ground-stomp.ts';
await RAPIER.init();
const length=p=>Math.hypot(p.x,p.y,p.z);
function fixture(){
 const lab=new RagdollLab();lab.reset('standing',42,true,'grid');
 const a=lab.addDummyAt(v(0,0,0),0,42,'red'),c=new ActiveRagdollController(lab,a);
 for(let i=0;i<60;i++){c.step({idle:false});lab.step();}
 const b=lab.addDummyAt(v(0,0,4),0,167,'blue'),q={x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2},origin=lab.get('pelvis',b).body.translation(),at=lab.get('pelvis',a).body.translation(),dest=v(at.x+.42,.32,at.z+.68);
 // Fixture only: a living ragdoll knocked onto its side, no death flag.
 for(const p of lab.units[b].values()){
  p.body.setTranslation(add(dest,rotate(sub(p.body.translation(),origin),q)),true);
  p.body.setRotation(mulQ(q,p.body.rotation()),true);p.body.setLinvel(v(0,0,0),true);p.body.setAngvel(v(0,0,0),true);
 }
 lab.world.propagateModifiedBodyPositionsToColliders();
 for(let i=0;i<45;i++){c.step({idle:false});lab.step();}
 return {lab,a,b,c,alive:id=>id===a||id===b};
}
test('stomp requires real support and a nearby downed living enemy, not an ally or corpse',()=>{
 const {lab,a,b,alive}=fixture();try{
  const p=planStomp(lab,a,b,alive);
  console.log('STOMP_PLAN',JSON.stringify({eligible:!!p,upright:rotate(v(0,1,0),lab.get('torso',a).body.rotation()),enemyUp:rotate(v(0,1,0),lab.get('torso',b).body.rotation()),surface:lab.get('torso',b).collider.projectPoint(add(lab.get('torso',b).body.translation(),v(0,2,0)),true)?.point,torso:lab.get('torso',b).body.translation(),pelvis:lab.get('pelvis',a).body.translation(),feet:['left foot','right foot'].map(n=>({position:lab.get(n,a).body.translation(),support:stompSupport(lab,lab.get(n,a))}))}));
  assert.ok(p);assert.ok(stompSupport(lab,p.support));assert.notEqual(p.foot,p.support);
  assert.equal(planStomp(lab,a,b,id=>id===a),null);
  assert.equal(planStomp(lab,b,a,alive),null);
  lab.teams.set(b,'red');assert.equal(planStomp(lab,a,b,alive),null);lab.teams.set(b,'blue');
  assert.equal(readStompContact(lab,p,p.target,5),null,'no remote damage even with supplied closing speed');
  lab.makeLimp(b);assert.equal(planStomp(lab,a,b,alive),null);assert.equal(driveStomp(lab,p,.1,1,alive),null);
 }finally{lab.dispose();}
});
test('stomp command has distinct lift, downward strike and non-scoring recovery',()=>{
 const {lab,a,b,alive}=fixture();try{
  const p=planStomp(lab,a,b,alive);assert.ok(p);
  assert.equal(stompCommand(p,.01).active,false);
  const x=stompCommand(p,STOMP_LIFT),y=stompCommand(p,STOMP_LIFT+STOMP_STRIKE*.9);
  assert.equal(x.active,true);assert.ok(x.point.y-y.point.y>.10);
  assert.equal(stompCommand(p,STOMP_LIFT+STOMP_STRIKE+.01).active,false);
  assert.ok(length(sub(stompCommand(p,STOMP_DURATION).point,p.start))<1e-6);
  assert.equal(readStompContact(lab,p,p.target,0),null);
  assert.equal(readStompContact(lab,p,p.support,5),null);
 }finally{lab.dispose();}
});
test('actual stomp moves the foot and produces only real descending solver contact',()=>{
 const {lab,a,b,c,alive}=fixture();try{
  const p=planStomp(lab,a,b,alive);assert.ok(p);
  let peak=0,hits=0,commands=0,aborted=false,min=Infinity,maxGap=0,trace=[],contacts=[];
  for(let k=0;k<Math.ceil(STOMP_DURATION/FIXED_DT);k++){
   const age=k*FIXED_DT;c.step({idle:false,combatFoot:p.foot});
   if(c.drivenCombatFoot!==p.foot){aborted=true;trace.push({age,rejected:true,state:c.state,tilt:c.tiltDegrees,support:stompSupport(lab,p.support),supportCount:c.supportCount,pelvis:p.pelvis.body.translation(),plant:p.support.body.translation()});break;}
   const command=driveStomp(lab,p,age,1,alive);
   if(!command){aborted=true;break;}
   commands++;
   const speeds=Array.from(lab.units[b].values(),part=>[part,command.active?stompClosingSpeed(p,part):0]);
   lab.step();peak=Math.max(peak,p.foot.body.translation().y-p.start.y);maxGap=Math.max(maxGap,lab.currentGap);
   min=Math.min(min,length(sub(p.foot.body.translation(),p.target.body.translation())));
   for(const [part,speed] of speeds){const h=readStompContact(lab,p,part,speed);if(h){hits++;contacts.push({tick:k,zone:part.def.name,impulse:h.impulse,speed:h.speed});}}
   if(k%5===0)trace.push({age,phase:command.phase,foot:p.foot.body.translation(),goal:command.point,target:p.target.body.translation(),footVel:p.foot.body.linvel(),support:stompSupport(lab,p.support),hits});
  }
  for(let i=0;i<60;i++){c.step({idle:false});lab.step();}
  const recovery={state:c.state,support:c.supportCount,tilt:c.tiltDegrees,accepted:c.drivenCombatFoot!==null};
  console.log('STOMP_ACTUAL',JSON.stringify({peak,hits,commands,aborted,min,maxGap,repairs:lab.integrityRepairs,contacts,recovery,trace}));
  assert.ok(peak>.15,'real foot must lift');assert.ok(hits>0,'must produce real qualifying contact');assert.equal(aborted,false);assert.equal(c.drivenCombatFoot,null);assert.equal(c.state,'balancing');assert.ok(c.supportCount>0);assert.equal(lab.integrityRepairs,0);
 }finally{lab.dispose();}
});

test('optional combat foot restores ordinary support on cancellation and ignores foreign feet',()=>{
 const {lab,a,b,c,alive}=fixture();try{
  const p=planStomp(lab,a,b,alive);assert.ok(p);
  c.step({idle:false,combatFoot:p.foot});assert.equal(c.supportCount,1);assert.equal(c.drivenCombatFoot,p.foot);
  c.step({idle:false});assert.equal(c.supportCount,2);assert.equal(c.drivenCombatFoot,null);
  c.step({idle:false,combatFoot:lab.get('right foot',b)});assert.equal(c.supportCount,2);
  c.step({idle:false,combatFoot:p.foot,grabbed:true});assert.equal(c.supportCount,2);
  c.step({idle:false,enabled:false,combatFoot:p.foot});assert.equal(c.supportCount,0);
 }finally{lab.dispose();}
});

test('default controller has exact trajectory parity with pre-stomp controller',{skip:!process.env.STOMP_BASELINE},async()=>{
 const {ActiveRagdollController:Baseline}=await import('../src/active-ragdoll-baseline.ts');
 for(const arena of ['grid','timber']){
  const old=new RagdollLab(),next=new RagdollLab();try{
   for(const l of [old,next])l.reset('standing',42,true,arena);
   const x=0,z=-5,spawn=l=>l.addDummyAt(v(x,l.groundHeight(x,z),z),0,167);
   const a=spawn(old),b=spawn(next),ca=new Baseline(old,a),cb=new ActiveRagdollController(next,b);
   for(let k=0;k<480;k++){
    const options={idle:false,goal:k<300?v(0,0,-1):null,combatTarget:k>=300?v(0,1.5,0):null,brawlPose:k>=300?'engaged':null};
    ca.step(options);cb.step(options);old.step();next.step();
    assert.equal(cb.state,ca.state);assert.equal(cb.supportCount,ca.supportCount);
    for(const [name,p] of old.units[a]){
     const q=next.get(name,b);
     assert.deepEqual(q.body.translation(),p.body.translation(),arena+' '+k+' '+name);
     assert.deepEqual(q.body.rotation(),p.body.rotation());
     assert.deepEqual(q.body.linvel(),p.body.linvel());
    }
   }
   assert.equal(next.integrityRepairs,old.integrityRepairs);
  }finally{old.dispose();next.dispose();}
 }
 console.log('STOMP_DEFAULT_PARITY 960 exact ticks / all rig body positions, rotations, velocities');
});

test('stomp move scores once across real solver ticks and returns to stance before cooldown expires',()=>{
 const {lab,a,b,c,alive}=fixture();try{
  const move=new GroundStompMove();assert.ok(move.start(lab,a,b,alive));assert.equal(move.start(lab,a,b,alive),false);
  let observations=0,scored=0,commands=0,peakImpulse=0;
  for(let k=0;k<Math.ceil(STOMP_DURATION/FIXED_DT)+1;k++){
   move.advance();const foot=move.requestedFoot(lab,alive);if(!foot)break;
   c.step({idle:false,combatFoot:foot});
   const cmd=move.drive(lab,c.drivenCombatFoot,1,alive);if(!cmd)break;
   commands++;const samples=move.capture(lab,alive);observations+=samples.length;lab.step();
   const hit=move.resolve(lab,samples,alive);
   if(hit){scored++;peakImpulse=Math.max(peakImpulse,hit.impulse);assert.equal(move.resolve(lab,samples,alive),null);}
  }
  assert.equal(scored,1);assert.ok(commands>=Math.floor(STOMP_DURATION/FIXED_DT));assert.ok(move.remainingCooldown>0);
  assert.equal(move.start(lab,a,b,alive),false);
  for(let k=0;k<Math.ceil(STOMP_COOLDOWN/FIXED_DT)+2;k++){move.advance();c.step({idle:false});lab.step();}
  assert.equal(move.active,false);assert.equal(move.remainingCooldown,0);assert.equal(c.state,'balancing');assert.equal(c.supportCount,2);assert.equal(lab.integrityRepairs,0);
  console.log('STOMP_MOVE',JSON.stringify({observations,scored,commands,peakImpulse,cooldown:move.remainingCooldown,support:c.supportCount}));
 }finally{lab.dispose();}
});
test('stale stomp plans reject removed and reused identities before touching freed bodies',()=>{
 for(const removed of ['attacker','victim','reset']){
  const {lab,a,b,alive}=fixture();try{
   const move=new GroundStompMove();assert.ok(move.start(lab,a,b,alive));
   const p=planStomp(lab,a,b,alive);assert.ok(p);
   if(removed==='reset'){lab.reset('standing',42,true,'grid');lab.addDummyAt(v(0,0,0),0,42,'red');lab.addDummyAt(v(0,0,3),0,167,'blue');}
   else{const id=removed==='attacker'?a:b;assert.ok(lab.removeDummy(id));assert.equal(lab.addDummyAt(v(0,0,3),0,314159,removed==='attacker'?'red':'blue'),id);}
   assert.equal(validStompPlan(lab,p,alive),false);assert.equal(driveStomp(lab,p,.1,1,alive),null);assert.equal(readStompContact(lab,p,p.target,5),null);
   assert.equal(move.requestedFoot(lab,alive),null);assert.equal(move.active,false);assert.ok(move.remainingCooldown>0);
  }finally{lab.dispose();}
 }
});
test('move cancels on held, recovered target, lost support, or unaccepted controller option',()=>{
 for(const reason of ['held','recovered','support','rejected']){
  const {lab,a,b,alive}=fixture();try{
   const move=new GroundStompMove();assert.ok(move.start(lab,a,b,alive));
   const p=planStomp(lab,a,b,alive);assert.ok(p);
   if(reason==='recovered'){const t=p.target.body.translation();p.target.body.setTranslation(v(t.x,1.64,t.z),true);}
   if(reason==='support'){p.support.body.setTranslation(v(0,4,0),true);lab.world.propagateModifiedBodyPositionsToColliders();lab.step();}
   const foot=move.requestedFoot(lab,alive,reason==='held');
   if(reason==='rejected'){assert.ok(foot);assert.equal(move.drive(lab,null,1,alive),null);}else assert.equal(foot,null);
   assert.equal(move.active,false);assert.ok(move.remainingCooldown>0);
  }finally{lab.dispose();}
 }
});
