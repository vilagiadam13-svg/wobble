import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate,inv,sub} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {applySeed,MouseGrab} from '../src/grab.ts';
await RAPIER.init();
const run=(mode,fn)=>{const l=new RagdollLab();try{l.reset(mode);fn(l,new ActiveRagdollController(l));}finally{l.dispose();}};
const tick=(l,c,n,o={})=>{for(let i=0;i<n;i++){c.step(o);l.step();}};
const metrics=(l,c)=>({pelvis:+l.get('pelvis').body.translation().y.toFixed(3),torso:+l.get('torso').body.translation().y.toFixed(3),tilt:+c.tiltDegrees.toFixed(1),feet:c.supportCount,state:c.state,gap:+l.currentGap.toFixed(3),maxOmega:+Math.max(...l.parts.map(p=>{const a=p.body.angvel();return Math.hypot(a.x,a.y,a.z)})).toFixed(2)});
const standing=m=>m.pelvis>1&&m.torso>1.38&&m.tilt<30&&m.feet>0&&m.gap<.08;
test('grounded active stance holds actual body height, tilt and ground support for 5 seconds',()=>run('standing',(l,c)=>{
 applySeed(l,42);let good=0;
 for(let i=0;i<360;i++){tick(l,c,1);if(i>=60&&standing(metrics(l,c)))good++;}
 const m=metrics(l,c);console.log('STAND',JSON.stringify({good,...m}));assert.ok(good>=270,'standing frames '+good+'/300');assert.ok(standing(m),JSON.stringify(m));
}));
test('small chest impulse: returns to grounded stance',()=>run('standing',(l,c)=>{
 tick(l,c,120);l.get('torso').body.applyImpulse(v(0,0,12),true);tick(l,c,240);
 const m=metrics(l,c);console.log('PUSH',JSON.stringify(m));assert.ok(standing(m),JSON.stringify(m));
}));
test('sideways fall: regains and maintains actual standing',()=>run('side',(l,c)=>{
 applySeed(l,42);const trace=[];for(let i=0;i<900;i++){tick(l,c,1);if(i%60===59)trace.push(metrics(l,c));}
 console.log('RECOVERY',JSON.stringify(trace));
 assert.ok(trace.some(m=>m.pelvis<.9&&m.state==='fallen'));
 assert.ok(trace.slice(-5).every(standing), 'recovery did not maintain standing');
}));
test('physical mouse drag down and release returns to standing',()=>run('standing',(l,c)=>{
 tick(l,c,120);const g=new MouseGrab(),p=l.get('torso');g.begin(p,p.body.translation());g.move(v(.7,.3,0),v(0,1,0));
 for(let i=0;i<150;i++){g.step();tick(l,c,1,{grabbed:true});}const held=metrics(l,c);g.release();
 const trace=[];for(let i=0;i<900;i++){tick(l,c,1);if(i%60===59)trace.push(metrics(l,c));}
 console.log('DRAG',JSON.stringify({held,trace}));assert.ok(held.tilt>50,'test must visibly disrupt the stance');assert.ok(trace.slice(-5).every(standing),'did not recover from mouse drag');
}));
test('passive switch disables motors and does not add bodies or constraints',()=>run('standing',(l,c)=>{
 tick(l,c,60);tick(l,c,60,{enabled:false});assert.equal(c.state,'passive');assert.equal(l.parts.length,15);assert.equal(l.joints.length,14);
}));
test('six active controllers remain finite in one shared world',()=>run('standing',(l,c)=>{
 const cs=[c];for(let i=1;i<6;i++){l.addDummy('standing');cs.push(new ActiveRagdollController(l,i));}
 for(let i=0;i<240;i++){for(const a of cs)a.step();l.step();}
 assert.equal(l.parts.length,90);assert.ok(l.parts.every(p=>Number.isFinite(p.current.p.y)));
}));

test('seeded stability sweep: real standing across five initial perturbations',()=>{
 const rows=[];
 for(const seed of [0,7,12345,99999,4294967295])run('standing',(l,c)=>{
  applySeed(l,seed);let good=0;
  for(let i=0;i<360;i++){tick(l,c,1);if(i>=60&&standing(metrics(l,c)))good++;}
  rows.push({seed,good,...metrics(l,c)});
 });
 console.log('STANCE_SWEEP',JSON.stringify(rows));assert.ok(rows.every(m=>m.good>=270&&standing(m)),JSON.stringify(rows));
});
test('recovery sweep: sideways fall from five seeds',()=>{
 const rows=[];
 for(const seed of [0,7,42,12345,4294967295])run('side',(l,c)=>{
  applySeed(l,seed);let good=0;
  for(let i=0;i<900;i++){tick(l,c,1);if(i>=600&&standing(metrics(l,c)))good++;}
  rows.push({seed,good,...metrics(l,c)});
 });
 console.log('RECOVERY_SWEEP',JSON.stringify(rows));
 assert.ok(rows.filter(m=>m.good>=270&&standing(m)).length>=3,'fewer than three of five sideways recoveries succeeded');
});

test('grounded feet yield to physical mouse grab and can lift off ground',()=>run('standing',(l,c)=>{
 tick(l,c,180);const p=l.get('left foot'),g=new MouseGrab(),start=p.body.translation();
 g.begin(p,start);g.move(v(start.x-.35,start.y+.65,start.z+.15));
 let height=0;for(let i=0;i<120;i++){g.step();tick(l,c,1,{grabbedPart:p});height=Math.max(height,p.body.translation().y-start.y);}
 g.release();console.log('FOOT_LIFT',height);assert.ok(height>.25,'foot must lift substantially');
}));
test('idle head and arms physically change relative orientation',()=>run('standing',(l,c)=>{
 const samples=[];for(let i=0;i<720;i++){tick(l,c,1);if(i%30===0&&i>120)samples.push(['head','left hand','right hand'].map(n=>l.get(n).body.rotation()));}
 const range=k=>Math.max(...samples.map(s=>s[k].y))-Math.min(...samples.map(s=>s[k].y));
 console.log('IDLE',JSON.stringify({head:range(0),left:range(1),right:range(2)}));assert.ok(range(0)>.08);assert.ok(samples.some(s=>Math.abs(s[1].x-samples[0][1].x)>.03));
}));
test('nearby dummies turn their heads toward each other',()=>run('standing',(l,c)=>{
 l.addDummy('standing');const other=new ActiveRagdollController(l,1);
 for(let i=0;i<300;i++){c.step();other.step();l.step();}
 const a=l.get('head',0).body.rotation(),b=l.get('head',1).body.rotation();console.log('GAZE',a.y,b.y);assert.ok(a.y>.12&&b.y<-.12);
}));

test('walking prototype moves toward a ground goal with alternating foot lift',()=>run('standing',(l,c)=>{
 tick(l,c,120);const start=l.get('pelvis').body.translation();const goal=v(start.x,0,start.z+3);
 let lifts=[0,0],best=3;
 for(let i=0;i<900;i++){tick(l,c,1,{goal});const p=l.get('pelvis').body.translation();best=Math.min(best,Math.hypot(goal.x-p.x,goal.z-p.z));for(let j=0;j<2;j++)lifts[j]=Math.max(lifts[j],l.get(j?'right foot':'left foot').body.translation().y);}
 const p=l.get('pelvis').body.translation();console.log('WALK',JSON.stringify({start,final:p,best,lifts,...metrics(l,c)}));assert.ok(best<1.6,'must approach goal');assert.ok(lifts.every(h=>h>.20),'both feet must lift');
}));

test('goal to the side requires turning and approaching',()=>run('standing',(l,c)=>{
 tick(l,c,120);const start=l.get('pelvis').body.translation(),goal=v(start.x+2.5,0,start.z);
 let best=2.5;for(let i=0;i<1200;i++){tick(l,c,1,{goal});const p=l.get('pelvis').body.translation();best=Math.min(best,Math.hypot(goal.x-p.x,goal.z-p.z));}
 console.log('TURN_WALK',JSON.stringify({best,...metrics(l,c)}));assert.ok(best<1.6);
}));

test('brisk gait advances in first five seconds, with physical arm swing and stable arrival',()=>run('standing',(l,c)=>{
 tick(l,c,120);const start=l.get('pelvis').body.translation(),goal=v(start.x,0,start.z+5);
 let arms=[[],[]],feet=[0,0],early=0;
 for(let i=0;i<1200;i++){
  tick(l,c,1,{goal});
  const p=l.get('pelvis').body.translation();
  if(i===299)early=p.z-start.z;
  if(i<300&&i%5===0)for(let k=0;k<2;k++){
   const a=l.get(k?'right upper arm':'left upper arm').body.rotation(),t=l.get('torso').body.rotation();
   arms[k].push(a.x-t.x);feet[k]=Math.max(feet[k],l.get(k?'right foot':'left foot').body.translation().y);
  }
 }
 const range=arms.map(a=>Math.max(...a)-Math.min(...a)),end=l.get('pelvis').body.translation(),dist=Math.hypot(end.x-goal.x,end.z-goal.z);
 console.log('BRISK',JSON.stringify({early,range,feet,dist,...metrics(l,c)}));
 assert.ok(early>1.3,'must make useful progress within five seconds');assert.ok(range.every(r=>r>.10),'both arms swing');assert.ok(feet.every(h=>h>.20));assert.ok(dist<1.3&&standing(metrics(l,c)),'arrives upright');
}));

test('walking posture stays over the feet, head looks forward and steps alternate',()=>run('standing',(l,c)=>{
 tick(l,c,120);const start=l.get('pelvis').body.translation(),goal=v(start.x,0,start.z+5),samples=[];
 let ahead=[0,0],lifted=[0,0],armFront=[0,0],armBack=[0,0];
 for(let i=0;i<600;i++){
  tick(l,c,1,{goal});
  if(i<45||!c.walking)continue;
  const p=l.get('pelvis').body.translation(),t=l.get('torso').body.rotation(),h=l.get('head').body.rotation();
  const tu=rotate(v(0,1,0),t),hf=rotate(v(0,0,1),h);
  const feet=['left','right'].map(side=>l.get(side+' foot').body.translation());
  const hands=['left','right'].map(side=>l.get(side+' hand').body.translation());
  for(let k=0;k<2;k++){if(feet[k].z-p.z>.14)ahead[k]++;if(feet[k].y>.20)lifted[k]++;if(hands[k].z-p.z>.08)armFront[k]++;if(hands[k].z-p.z<-.08)armBack[k]++;}
  samples.push({tilt:Math.acos(Math.max(-1,Math.min(1,tu.y)))*180/Math.PI,headPitch:Math.asin(Math.max(-1,Math.min(1,hf.y)))*180/Math.PI,behind:p.z-Math.max(feet[0].z,feet[1].z)});
 }
 assert.ok(samples.length>60);
 const pct=(key,n)=>samples.filter(s=>Math.abs(s[key])<n).length/samples.length;
 const trailing=samples.filter(s=>s.behind>.32).length/samples.length;
 console.log('NATURAL',JSON.stringify({frames:samples.length,torsoWithin20:pct('tilt',20),headWithin20:pct('headPitch',20),trailing,ahead,lifted,armFront,armBack,maxBehind:Math.max(...samples.map(s=>s.behind)),headPitchMin:Math.min(...samples.map(s=>s.headPitch)),headPitchMax:Math.max(...samples.map(s=>s.headPitch))}));
 assert.ok(pct('tilt',20)>.85,'torso must remain upright');assert.ok(pct('headPitch',20)>.85,'head must look forward');assert.ok(trailing<.25,'feet must not trail continuously');
 assert.ok(ahead.every(n=>n>8)&&lifted.every(n=>n>8),'both legs step ahead and lift');
 assert.ok(armFront.every(n=>n>5)&&armBack.every(n=>n>5),'both hands alternate ahead and behind');
}));

test('FFA ready stance tracks torso-local hands during idle and pursuit',()=>run('standing',(l,c)=>{
 const samples=[];
 function capture(mode){
  const t=l.get('torso'),p=t.body.translation(),q=inv(t.body.rotation());
  for(const [k,side] of ['left','right'].entries()){
   const h=l.get(side+' hand'),pos=rotate(sub(h.body.translation(),p),q),expectedX=k===0?-.43:.43;
   samples.push({mode,side,x:pos.x,y:pos.y,z:pos.z,error:Math.hypot(pos.x-expectedX,pos.y+.72,pos.z-.055)});
  }
 }
 for(let i=0;i<420;i++){tick(l,c,1,{brawlPose:'ready'});if(i>=120&&i%3===0)capture('idle');}
 const start=l.get('pelvis').body.translation(),goal=v(start.x+2,0,start.z+5);
 for(let i=0;i<420;i++){tick(l,c,1,{brawlPose:'ready',goal,combatTarget:goal});if(i>=30&&i%3===0&&c.walking)capture('walk');}
 const rows=['idle','walk'].map(mode=>{const a=samples.filter(s=>s.mode===mode),errors=a.map(s=>s.error).sort((a,b)=>a-b);
 return {mode,n:a.length,p95:errors[Math.floor(errors.length*.95)],max:Math.max(...errors),wrongSide:a.filter(s=>s.side==='left'?s.x>-.16:s.x<.16).length,lowHands:a.filter(s=>s.y<-.50&&Math.abs(s.z)<.32).length/a.length,
  leftXRange:Math.max(...a.filter(s=>s.side==='left').map(s=>s.x))-Math.min(...a.filter(s=>s.side==='left').map(s=>s.x)),
  rightXRange:Math.max(...a.filter(s=>s.side==='right').map(s=>s.x))-Math.min(...a.filter(s=>s.side==='right').map(s=>s.x))};});
 console.log('READY_ARMS',JSON.stringify(rows));assert.ok(rows.every(r=>r.n>40));assert.ok(rows[0].p95<.20,'idle hands hold a consistent local pose');assert.ok(rows[1].p95<.30,'walking hands remain in controlled local pose');assert.ok(rows.every(r=>r.wrongSide===0),'hands must stay on their own side');assert.ok(rows.every(r=>r.lowHands>.95),'default hands stay beside hips, not raised in boxing guard');assert.ok(l.currentGap<.10);
}));

test('fall brace reacts to a descending tilt but not a stable stance, grab or KO',()=>run('standing',(l,c)=>{
 const opts={brawlPose:'engaged'};
 tick(l,c,60,opts);assert.equal(c.bracing,false);
 const t=l.get('torso').body,h=l.get('left hand').body,p=t.translation();
 t.setTranslation(v(p.x,1.3,p.z),true);
 t.setRotation({x:0,y:0,z:Math.sin(Math.PI/5),w:Math.cos(Math.PI/5)},true);
 t.setLinvel(v(1,-1.2,0),true);
 const before=h.linvel();c.step(opts);
 assert.equal(c.bracing,true);
 const after=h.linvel();assert.ok(Math.hypot(after.x-before.x,after.y-before.y,after.z-before.z)>.05);
 c.step({...opts,grabbed:true});assert.equal(c.bracing,false);
 c.goLimp();c.step(opts);assert.equal(c.bracing,false);
}));

test('grounded shove triggers a physical catch step; grabbing cancels it',()=>run('standing',(l,c)=>{
 tick(l,c,120);
 for(const p of l.parts)p.body.applyImpulse(v(p.body.mass()*2.8,0,0),true);
 c.step();
 assert.equal(c.catchingStep,true);assert.equal(c.walking,true);
 let steps=0;
 for(let k=0;k<24;k++){l.step();c.step();if(c.swingIndex>=0)steps++;}
 console.log('CATCH_STEP',JSON.stringify({steps,...metrics(l,c)}));
 assert.ok(steps>0,'a real swing phase must occur');
 c.step({grabbed:true});assert.equal(c.catchingStep,false);assert.equal(c.walking,false);
}));
test('airborne fighter does not start a swing-foot target without stance support',()=>run('standing',(l,c)=>{
 tick(l,c,120);
 for(const p of l.parts){const q=p.body.translation();p.body.setTranslation(v(q.x,q.y+3,q.z),true);}
 l.step();
 const p=l.get('pelvis').body.translation();
 for(let k=0;k<10;k++){c.step({goal:v(p.x,0,p.z+5)});assert.equal(c.swingIndex,-1);assert.equal(c.stepFoot,null);l.step();}
}));

test('player can lift the complete active ragdoll by one hand',()=>run('standing',(l,c)=>{
 tick(l,c,120);const hand=l.get('right hand'),g=new MouseGrab(),p=hand.body.translation();g.begin(hand,p);g.move(v(p.x,4,p.z));
 let highest=0,footHeight=0;for(let i=0;i<180;i++){g.step();tick(l,c,1,{grabbedPart:hand});highest=Math.max(highest,l.get('pelvis').body.translation().y);footHeight=Math.max(footHeight,Math.min(l.get('left foot').body.translation().y,l.get('right foot').body.translation().y));}
 console.log('PLAYER_LIFT',JSON.stringify({highest,footHeight,gap:l.currentGap}));assert.ok(highest>2.2);assert.ok(footHeight>.45);assert.ok(l.currentGap<.15);
 g.release();
}));

test('actual walking solves one geometric pose per leg, once per controller update',()=>{
 const l=new RagdollLab();
 try{
  l.reset('standing',42,true,'timber');
  const i=l.addDummyAt(v(0,l.groundHeight(0,-6),-6),0,42),c=new ActiveRagdollController(l,i);
  const old=c.walkingLegPose.bind(c),uses=[];c.walkingLegPose=(...args)=>{uses.push(args[0]);return old(...args);};
  let walks=0;const covered=new Set();
  for(let n=0;n<200;n++){
   uses.length=0;c.step({goal:v(0,0,1.3)});l.step();
   assert.ok(uses.length<=2);assert.equal(new Set(uses).size,uses.length);
   for(const leg of uses)covered.add(leg);
   if(uses.length===2)walks++;
  }
  assert.ok(walks>60);assert.deepEqual([...covered].sort(),[0,1]);assert.equal(l.integrityRepairs,0);
 }finally{l.dispose();}
});
