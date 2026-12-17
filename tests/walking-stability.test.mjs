import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ArenaNavigation,corpseObstacles,clearSegment,lowObstacleHeightAhead} from '../src/arena-navigation.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();
test('a physically settled corpse remains collidable but no longer forces a long route',()=>{
 const l=new RagdollLab();try{
  l.reset('side',42);l.makeLimp(0);for(let i=0;i<240;i++)l.step();
  const p=l.get('pelvis',0).body.translation(),start=v(p.x,1.2,p.z-2.4),goal=v(p.x,0,p.z+2.6);
  const old=corpseObstacles(l,-1),blocking=corpseObstacles(l,-1,true);
  assert.ok(old.length>0);assert.equal(clearSegment(start,goal,old),false,'fixture really obstructs legacy route');
  assert.equal(clearSegment(start,goal,blocking),true,'low prone obstacle should be traversable');
  const nav=new ArenaNavigation();assert.deepEqual(nav.steer(l,start,goal,1/60),goal);
  const id=l.addDummyAt(v(start.x,0,start.z),0,42),c=new ActiveRagdollController(l,id);
  assert.ok(id!==null);assert.ok(l.parts.filter(p=>p.unit===0).every(p=>p.collider.isEnabled()),'corpse retains physical collision');
  let best=5,maxSide=0,falls=0,low=0,contactTicks=0,peakGap=0,previous=c.state;const samples=[];
  for(let i=0;i<1200;i++){
   c.step({goal,combatTarget:goal,brawlPose:'ready'});l.step();
   const q=l.get('pelvis',id).body.translation();
   best=Math.min(best,Math.hypot(q.x-goal.x,q.z-goal.z));maxSide=Math.max(maxSide,Math.abs(q.x-start.x));
   if(c.state==='fallen'&&previous!=='fallen')falls++;previous=c.state;
   if(lowObstacleHeightAhead(l,id,q,v(0,0,1))>0)low++;
   for(const foot of ['left foot','right foot'])l.world.contactPairsWith(l.get(foot,id).collider,other=>{if(l.units[0]&&[...l.units[0].values()].some(p=>p.collider.handle===other.handle))contactTicks++;});
   peakGap=Math.max(peakGap,l.currentGap);
   if(i%120===119)samples.push({tick:i+1,pelvis:q,feet:['left foot','right foot'].map(n=>l.get(n,id).body.translation()),state:c.state,support:c.supportCount,swing:c.swingIndex,phase:c.stepPhase,walking:c.walking,hops:c.hops});
   if(best<1)break;
  }
  console.log('CORPSE_CROSSING',JSON.stringify({best,maxSide,falls,low,contactTicks,peakGap,hops:c.hops,samples,repairs:l.integrityRepairs}));
  assert.ok(best<1.6,'must actually approach goal on far side of the corpse');
  assert.ok(maxSide<1.7,'no broad detour around prone body');
  assert.ok(l.parts.every(p=>Object.values(p.body.translation()).every(Number.isFinite)));
 }finally{l.dispose();}
});
for(const arena of ['grid','timber'])test(arena+' walking maintains finite physical steps and reports pace/contact flicker',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,arena);
  const x=arena==='timber'?-5:0,z=arena==='timber'?-6:-4,id=l.addDummyAt(v(x,l.groundHeight(x,z),z),0,42);
  assert.ok(id!==null);const c=new ActiveRagdollController(l,id);
  for(let i=0;i<120;i++){c.step();l.step();}
  const start=l.get('pelvis',id).body.translation(),goal=v(start.x,l.groundHeight(start.x,start.z+5),start.z+5);
  let progress=0,best=5,falls=0,stanceLoss=0,restarts=0,peakOmega=0,previous=c.state,previousSwing=-1,previousStart=null,walkingTicks=0;
  for(let i=0;i<900;i++){
   c.step({goal,combatTarget:goal,brawlPose:'ready'});
   if(c.walking)walkingTicks++;
   if(c.swingIndex>=0&&c.supportCount===0)stanceLoss++;
   if(c.swingIndex>=0&&c.swingIndex===previousSwing&&previousStart&&c.swingStart&&c.swingStart!==previousStart)restarts++;
   previousSwing=c.swingIndex;previousStart=c.swingStart;
   l.step();
   const q=l.get('pelvis',id).body.translation();if(i===299)progress=q.z-start.z;
   best=Math.min(best,Math.hypot(q.x-goal.x,q.z-goal.z));
   if(c.state==='fallen'&&previous!=='fallen')falls++;previous=c.state;
   for(const name of ['left foot','right foot']){const a=l.get(name,id).body.angvel();peakOmega=Math.max(peakOmega,Math.hypot(a.x,a.y,a.z));}
  }
  console.log('WALKING_STABILITY',JSON.stringify({arena,progress,best,falls,walkingTicks,stanceLoss,restarts,peakOmega,repairs:l.integrityRepairs}));
  assert.ok(walkingTicks>30&&best<1.8,'must walk toward actual goal');assert.ok(restarts===0,'swing target must stay stable within phase');
  assert.ok(l.parts.every(p=>Object.values(p.body.translation()).every(Number.isFinite)));
 }finally{l.dispose();}
});

for(const seed of [42,167])test('Timber direct rush keeps a stable landing plan through brief shoe-contact loss: '+seed,()=>{
 const l=new RagdollLab();try{
  l.reset('standing',seed,true,'timber');
  const id=l.addDummyAt(v(0,l.groundHeight(0,-7),-7),0,seed,'red');assert.notEqual(id,null);
  const c=new ActiveRagdollController(l,id);
  for(let i=0;i<120;i++){c.step();l.step();l.resolveDestruction();l.destruction.drainEffects();}
  const start=l.get('pelvis',id).body.translation(),goal=v(start.x,0,start.z+6);
  let phase=null,plan=null,replans=0,falls=0,lastState=null,arrival=null,progress5=0,peakGap=0;
  for(let i=0;i<900;i++){
   c.step({idle:true,goal,combatTarget:v(goal.x,1.6,goal.z),brawlPose:'ready'});
   l.step();
   if(c.state==='fallen'&&lastState!=='fallen')falls++;
   lastState=c.state;
   if(c.walking){
    const p=Math.floor(c.gait*2);
    if(p!==phase){phase=p;plan=null;}
    if(c.swingIndex>=0&&c.swingStart){if(plan&&plan!==c.swingStart)replans++;plan=c.swingStart;}
   }else{phase=null;plan=null;}
   l.resolveDestruction();l.destruction.drainEffects();
   const pos=l.get('pelvis',id).body.translation();
   if(i===299)progress5=pos.z-start.z;
   if(arrival===null&&Math.hypot(pos.x-goal.x,pos.z-goal.z)<1)arrival=(i+1)/60;
   peakGap=Math.max(peakGap,l.currentGap);
  }
  console.log('DIRECT_RUSH_REGRESSION',JSON.stringify({seed,replans,falls,arrival,progress5,peakGap,repairs:l.integrityRepairs}));
  assert.ok(arrival!==null&&arrival<7.5,'reach the six-metre target promptly');
  assert.ok(replans<=20,'do not repeatedly discard the same landing plan');
  assert.equal(falls,0,'unobstructed direct rush must not fall');
  assert.equal(l.integrityRepairs,0);
 }finally{l.dispose();}
});
