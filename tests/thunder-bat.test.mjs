import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate,sub,mulQ,inv} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {RECHARGE_TICKS,litSegments,electricKnockback,GRIP_ROTATION,BAT_BARREL_MASS,BAT_GRIP_MASS} from '../src/thunder-bat.ts';
await RAPIER.init();
test('Thunder Bat starts charged, recharges in exactly 240 physics ticks and drops without velocity reset',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const m=new BoxingMatch(l,true),w=m.equipThunder(0);
 assert.equal(RECHARGE_TICKS,240);assert.ok(w.charged&&w.joint);assert.equal(w.discharge(),true);assert.equal(w.discharge(),false);
 for(let i=0;i<RECHARGE_TICKS-1;i++)l.step();
 assert.equal(w.charged,false);l.step();assert.equal(w.charged,true);
 const v=w.body.linvel();w.drop();assert.equal(w.joint,null);assert.deepEqual(w.body.linvel(),v);
 assert.equal(w.discharge(),false);assert.ok(l.removeDummy(0));assert.equal(l.weapons.size,0);
 }finally{l.dispose();}
});
test('armed fighter makes real bat contacts and electrical stun in autonomous FFA',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing',true);
 const cs=l.units.map((_,i)=>new ActiveRagdollController(l,i)),m=new BoxingMatch(l,true),w=m.equipThunder(0);
 let routed=0,electric=0,stun=0,peakGap=0,previousHit=0,swings=0,minTip=Infinity,maxOmega=0;
 for(let k=0;k<4800&&!m.finished;k++){
  for(const c of cs)c.step({enabled:m.alive(c.unit),brawlPose:m.stance(c.unit),strength:m.power(c.unit),goal:m.goal(c.unit),combatTarget:m.target(c.unit),defensiveLean:m.lean(c.unit)});
  m.beforeStep(cs);if(m.fighters[0].striking){swings++;const p=l.get('torso',1).body.translation(),q=w.tip;minTip=Math.min(minTip,Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z));const a=w.body.angvel();maxOmega=Math.max(maxOmega,Math.hypot(a.x,a.y,a.z));}l.step();m.afterStep(cs);
  m.forEachThunderDischarge((point,power)=>{assert.ok([point.x,point.y,point.z,power].every(Number.isFinite));routed++;});
  assert.equal(routed,m.electricHits,'each committed discharge emits one same-tick event, including while other impacts land');
  if(m.electricHits>electric){electric=m.electricHits;stun=Math.max(stun,m.fighters[1].stun);}
  peakGap=Math.max(peakGap,l.currentGap);
  if(m.batHits>previousHit){previousHit=m.batHits;}
 }
 console.log('THUNDER',JSON.stringify({health:m.health,hits:m.hits,batHits:m.batHits,electricHits:m.electricHits,discharges:w.discharges,stun,peakGap,swings,minTip,maxOmega,finished:m.finished}));
 assert.ok(maxOmega<45,'swing angular velocity must remain bounded');assert.ok(m.batHits>0,'weapon must physically connect');assert.ok(electric>0,'charge must discharge on contact');assert.equal(stun,1);assert.equal(w.discharges,electric);assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
 }finally{l.dispose();}
});

test('charge lights switch on one at a time and electric impulse is doubled',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const m=new BoxingMatch(l,true),w=m.equipThunder(0);
 assert.equal(litSegments(w.charge),4);w.discharge();assert.equal(litSegments(w.charge),0);
 for(let i=1;i<=RECHARGE_TICKS;i++){w.tick();assert.equal(litSegments(w.charge),Math.floor(i/(RECHARGE_TICKS/4)));}
 assert.equal(electricKnockback(10),480);assert.equal(electricKnockback(100),580);
 assert.notEqual(w.handleCollider.handle,w.collider.handle);
 }finally{l.dispose();}
});

test('fixed grip follows hand rotation and Thunder wrist stays nearly straight',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const m=new BoxingMatch(l,true),w=m.equipThunder(0),c=new ActiveRagdollController(l,0);
 const wrist=l.joints.find(j=>j.def.name==='right wrist');assert.ok(wrist.def.limits);assert.ok(Math.abs(wrist.def.limits[1]-Math.PI/15)<1e-8);
 let maxError=0,maxGap=0,maxWristAngle=0,axisRange=[];
 for(let k=0;k<240;k++){
  c.step({brawlPose:'ready'});
  w.steer(v(Math.sin(k/60*2),.25,Math.cos(k/60*2)),1,true);
  l.step();
  const expected=mulQ(w.hand.body.rotation(),GRIP_ROTATION),q=w.body.rotation();
  maxError=Math.max(maxError,2*Math.acos(Math.min(1,Math.abs(expected.x*q.x+expected.y*q.y+expected.z*q.z+expected.w*q.w))));
  const relative=mulQ(inv(wrist.a.body.rotation()),wrist.b.body.rotation());maxWristAngle=Math.max(maxWristAngle,2*Math.acos(Math.min(1,Math.abs(relative.w))));
  const e=sub(w.body.translation(),w.hand.body.translation());maxGap=Math.max(maxGap,Math.hypot(e.x,e.y,e.z));axisRange.push(w.axis.x);
 }
 console.log('GRIP',JSON.stringify({maxError,maxGap,maxWristAngle,axisRange:Math.max(...axisRange)-Math.min(...axisRange)}));
 assert.ok(maxWristAngle<.35,'wrist must stay close to straight even under weapon torque');assert.ok(maxError<.30,'grip must track hand orientation');assert.ok(maxGap<.09,'weapon must stay in the fist');assert.ok(Math.max(...axisRange)-Math.min(...axisRange)>.35,'weapon must turn');
 }finally{l.dispose();}
});
test('released bat falls with gravity and settles on the solid floor',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const m=new BoxingMatch(l,true),w=m.equipThunder(0);w.drop();
 // Isolate the dropped item from the owner to measure free fall and floor contact.
 w.body.setTranslation(v(3,2,0),true);w.body.setRotation(GRIP_ROTATION,true);w.body.setLinvel(v(0,0,0),true);w.body.setAngvel(v(0,0,0),true);
 for(let i=0;i<20;i++)l.step();const fall=w.body.translation().y;assert.ok(fall<1.8);
 let contact=false;
 for(let i=0;i<340;i++){l.step();for(const col of [w.collider,w.handleCollider])l.world.contactPair(col,l.ground,m=>{if(m.numSolverContacts()>0)contact=true;});}
 const p=w.body.translation(),vel=w.body.linvel();console.log('DROP',JSON.stringify({fall,p,vel,contact}));
 assert.ok(contact,'dropped item collides with floor');assert.ok(p.y>-.2&&p.y<.4);assert.ok(Math.hypot(vel.x,vel.y,vel.z)<.25);
 }finally{l.dispose();}
});

test('whole-arm swing moves actual shoulder and hand relative to torso',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const m=new BoxingMatch(l,true),w=m.equipThunder(0),c=new ActiveRagdollController(l,0);
 const t=l.get('torso').body,a=l.get('right upper arm').body,h=w.hand.body;
 const samples=[];for(let k=0;k<120;k++){
  c.step({brawlPose:'engaged'});
  const u=k<40?0:Math.min(1,(k-40)/24);
  const yaw=1.2-2.4*u;
  const forward=rotate(v(0,0,1),t.rotation());forward.y=0;const len=Math.hypot(forward.x,forward.z);
  const dir=v(forward.x/len,0,forward.z/len);
  const axis=m.driveBatArm(w,l.get('torso'),dir,yaw,.76,.02,1,k>=40&&k<64);
  w.steer(axis,.85,true);l.step();
  if(k===39||k===75){const q=inv(t.rotation()),p=t.translation();samples.push({a:rotate(sub(a.translation(),p),q),h:rotate(sub(h.translation(),p),q)});}
 }
 const travel=(x,y)=>Math.hypot(x.x-y.x,x.y-y.y,x.z-y.z);
 const upper=travel(samples[0].a,samples[1].a),hand=travel(samples[0].h,samples[1].h);
 console.log('FULL_ARM',JSON.stringify({upper,hand,samples}));
 assert.ok(upper>.14,'upper arm must move, not just wrist');assert.ok(hand>.40,'hand must travel in torso space');
 assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
 }finally{l.dispose();}
});

test('Thunder spacing retreats at clinch range and stops approaching inside weapon range',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');l.addDummy('standing',true);const m=new BoxingMatch(l,true);m.equipThunder(0);
 const p=l.get('pelvis',0).body.translation();
 const place=d=>{const t=l.get('torso',1).body.translation();for(const part of l.units[1].values()){const q=part.body.translation();part.body.setTranslation(v(q.x+p.x-t.x,q.y,q.z+p.z+d-t.z),true);}};
 place(1.15);const back=m.goal(0);assert.ok(back&&back.z<p.z-.8);
 place(1.65);assert.equal(m.goal(0),null);
 place(2.4);const ahead=m.goal(0);assert.ok(ahead&&ahead.z>p.z+2);
 }finally{l.dispose();}
});
test('held Thunder grip damps roll after a physical axial disturbance',()=>{
 const l=new RagdollLab();try{
 l.reset('standing');const m=new BoxingMatch(l,true),w=m.equipThunder(0),c=new ActiveRagdollController(l,0);
 const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
 for(let k=0;k<120;k++){c.step({brawlPose:'ready'});m.beforeStep([c]);l.step();}
 const a=w.axis;w.body.applyTorqueImpulse(v(a.x*.09,a.y*.09,a.z*.09),true);
 let peak=0;const tail=[];
 for(let k=0;k<150;k++){c.step({brawlPose:'ready'});m.beforeStep([c]);l.step();const spin=Math.abs(dot(w.axis,w.body.angvel()));peak=Math.max(peak,spin);if(k>=120)tail.push(spin);}
 const mean=tail.reduce((x,y)=>x+y,0)/tail.length;
 console.log('GRIP_ROLL',JSON.stringify({peak,mean,axis:w.axis}));
 assert.ok(mean<4,'steady held grip must not continuously spin');
 assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
 }finally{l.dispose();}
});

test('Thunder Bat is lightweight and the full-power release servo is stronger',()=>{
 const measure=powerSwing=>{
  const l=new RagdollLab();try{
   l.reset('standing');const m=new BoxingMatch(l,true),w=m.equipThunder(0);
   assert.ok(w.body.mass()<1.0,'bat assembly should weigh less than one kilogram');
   const c=new ActiveRagdollController(l,0);
   for(let k=0;k<30;k++){c.step({brawlPose:'ready'});l.step();}
   w.steer(v(1,.15,.4),1,true,v(0,18,0),powerSwing);
   const omega=w.body.angvel(),speed=Math.hypot(omega.x,omega.y,omega.z);
   return speed;
  }finally{l.dispose();}
 };
 assert.ok(BAT_BARREL_MASS+BAT_GRIP_MASS<1);
 const normal=measure(false),power=measure(true);
 console.log('BAT_WEIGHT_POWER',JSON.stringify({barrel:BAT_BARREL_MASS,grip:BAT_GRIP_MASS,normal,power}));
 assert.ok(power>normal*1.10,'full-power swing should deliver a stronger angular impulse');
});
