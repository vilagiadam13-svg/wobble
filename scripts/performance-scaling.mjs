import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {performance} from 'node:perf_hooks';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {planCrowdTrial} from '../src/demo-battle.ts';
import {evaluatePlacement} from '../src/sandbox-catalog.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {ArenaNavigation,setNavigationProfiling,readNavigationProfiling} from '../src/arena-navigation.ts';
await RAPIER.init();
const atCap=process.env.AUDIT_CURRENT_CAP==='1',warmup=atCap?420:60,sampleCount=atCap?240:120;
function populateCap(lab,count){
 const plan=planCrowdTrial(lab,20),placed=[];
 assert.equal(plan?.length,20);
 for(let i=0;i<count;i++){
  const entry=plan[i],team=entry?.team??(i%2===0?'red':'blue'),sign=team==='red'?-1:1;
  const yaw=team==='red'?Math.PI/2:-Math.PI/2;
  let point=entry?.point??null;
  if(!point)for(const xAbs of [8.8,11.8,5.3,13.3,3.8])for(let z=-10.3;z<6.9;z+=1.75){
   if(point)continue;const x=sign*xAbs;
   if(placed.some(p=>Math.hypot(p.x-x,p.z-z)<1.9))continue;
   point=evaluatePlacement(lab,'plain',v(x,lab.groundHeight(x,z),z),yaw).point;
  }
  assert.ok(point,JSON.stringify({arena:lab.arena,count,i}));
  assert.equal(lab.addDummyAt(point,yaw,entry?.seed??42+i*997,team),i);
  placed.push(point);
 }
}
const avg=a=>a.reduce((s,n)=>s+n,0)/Math.max(1,a.length);
const percentile=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor((s.length-1)*p))]??0;};
const originalSteer=ArenaNavigation.prototype.steer;let navMs=0;
ArenaNavigation.prototype.steer=function(...args){const t=performance.now();try{return originalSteer.apply(this,args);}finally{navMs+=performance.now()-t;}};
function setup(arena,count){
 const lab=new RagdollLab();lab.reset('standing',42,true,arena);const controllers=[],rows=Math.ceil(count/2);
 if(atCap){populateCap(lab,count);for(let i=0;i<count;i++)controllers[i]=new ActiveRagdollController(lab,i);}
 else for(let i=0;i<count;i++){
  const team=i%2===0?'red':'blue',row=Math.floor(i/2),x=team==='red'?(arena==='timber'?-7:-5):(arena==='timber'?7:5);
  const z=(row-(rows-1)/2)*(arena==='timber'?2.15:2.0)+(team==='blue'?.45:-.45),yaw=team==='red'?Math.PI/2:-Math.PI/2;
  const id=lab.addDummyAt(v(x,lab.groundHeight(x,z),z),yaw,42+i*997,team);assert.notEqual(id,null);controllers[id]=new ActiveRagdollController(lab,id);
 }
 return {lab,controllers,match:new BoxingMatch(lab,true)};
}
function oneTick(lab,controllers,match){
 const t0=performance.now();match.preparePickups();match.prepareRoam(true);const t1=performance.now();
 for(const c of controllers)if(c){const i=c.unit;c.step({enabled:!atCap||match.alive(i),recoveryEnabled:true,strength:1,idle:true,combatTarget:match.target(i),pickup:match.pickupReach(i),brawlPose:match.stance(i),defensiveLean:match.lean(i),goal:match.goal(i)});}
 const t2=performance.now();match.beforeStep(controllers,1,null);const t3=performance.now();match.capturePhysics(true);const t4=performance.now();lab.step();const t5=performance.now();match.afterStep(controllers);const t6=performance.now();match.removeDefeated(null,true);lab.resolveDestruction();const t7=performance.now();
 return {total:t7-t0,prep:t1-t0,controllers:t2-t1,combat:t3-t2,contacts:t4-t3,lab:t5-t4,after:t6-t5,cleanup:t7-t6};
}
const reports=[];
for(const arena of ['grid','timber'])for(const count of atCap?[20,32]:[2,10]){
 const {lab,controllers,match}=setup(arena,count),rows=[];let worldMs=0;
 const worldStep=lab.world.step.bind(lab.world);lab.world.step=(...args)=>{const t=performance.now();try{return worldStep(...args);}finally{worldMs+=performance.now()-t;}};
 setNavigationProfiling(true);navMs=0;
 try{
  for(let i=0;i<warmup;i++)oneTick(lab,controllers,match);
  const warmupNav=readNavigationProfiling(),startHits=match.hits,startAlive=match.living;setNavigationProfiling(true);navMs=0;worldMs=0;
  const sums={total:[],prep:[],controllers:[],combat:[],contacts:[],lab:[],after:[],cleanup:[]};
  for(let i=0;i<sampleCount;i++){const r=oneTick(lab,controllers,match);for(const k of Object.keys(sums))sums[k].push(r[k]);}
  const nav=readNavigationProfiling(),report={arena,count,warmup,sampleCount,startHits,startAlive,meanMs:Object.fromEntries(Object.entries(sums).map(([k,a])=>[k,+avg(a).toFixed(3)])),p95TotalMs:+percentile(sums.total,.95).toFixed(3),navMs:+(navMs/sampleCount).toFixed(3),worldMs:+(worldMs/sampleCount).toFixed(3),navPerTick:nav,warmupNav,alive:match.living,hits:match.hits,integrityRepairs:lab.integrityRepairs};
  reports.push(report);console.log('WOBBLE_PERF '+JSON.stringify(report));
 }finally{setNavigationProfiling(false);lab.dispose();}
}
assert.equal(reports.length,4);
if(atCap){
 for(const r of reports){
  assert.ok(r.hits>r.startHits,'cap audit must sample an actual fight: '+r.arena+' '+r.count);
  assert.equal(r.integrityRepairs,0,'cap audit integrity: '+r.arena+' '+r.count);
 }
}else{
 const timber10=reports.find(r=>r.arena==='timber'&&r.count===10);
 assert.ok(timber10.navPerTick.steerCalls>=800,'10 Wobblers must exercise AI navigation');
 assert.ok(timber10.warmupNav.arenaBuilds<=1,'static map obstacles must be built once per world');
 assert.ok(timber10.navPerTick.corpseBuilds<=21,'dynamic obstacle snapshots must be shared and throttled');
 assert.ok(timber10.navPerTick.pathSearches>0,'benchmark must exercise route planning');
}
console.log(atCap?'WOBBLE_AT_CURRENT_CAP_COMPLETE':'WOBBLE_PERF_COMPLETE');
