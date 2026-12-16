import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {performance} from 'node:perf_hooks';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {ArenaNavigation,setNavigationProfiling,readNavigationProfiling} from '../src/arena-navigation.ts';
await RAPIER.init();

const avg=(a)=>a.reduce((s,n)=>s+n,0)/Math.max(1,a.length);
const percentile=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor((s.length-1)*p))]??0;};
const originalSteer=ArenaNavigation.prototype.steer;
let navMs=0;
ArenaNavigation.prototype.steer=function(...args){const t=performance.now();try{return originalSteer.apply(this,args);}finally{navMs+=performance.now()-t;}};

function setup(arena,count){
 const lab=new RagdollLab();lab.reset('standing',42,true,arena);
 const controllers=[];
 const rows=Math.ceil(count/2);
 for(let i=0;i<count;i++){
  const team=i%2===0?'red':'blue',row=Math.floor(i/2),x=team==='red'?(arena==='timber'?-7:-5):(arena==='timber'?7:5);
  const z=(row-(rows-1)/2)*(arena==='timber'?2.15:2.0)+(team==='blue'?.45:-.45);
  const yaw=team==='red'?Math.PI/2:-Math.PI/2;
  const id=lab.addDummyAt(v(x,lab.groundHeight(x,z),z),yaw,42+i*997,team);
  assert.notEqual(id,null);
  controllers[id]=new ActiveRagdollController(lab,id);
 }
 return {lab,controllers,match:new BoxingMatch(lab,true)};
}
function oneTick(lab,controllers,match){
 const t0=performance.now();
 match.preparePickups();match.prepareRoam(true);
 const t1=performance.now();
 for(const c of controllers)if(c){
  const i=c.unit;
  c.step({enabled:true,recoveryEnabled:true,strength:1,idle:true,combatTarget:match.target(i),pickup:match.pickupReach(i),brawlPose:match.stance(i),defensiveLean:match.lean(i),goal:match.goal(i)});
 }
 const t2=performance.now();
 match.beforeStep(controllers,1,null);
 const t3=performance.now();
 match.capturePhysics(true);
 const t4=performance.now();
 lab.step();
 const t5=performance.now();
 match.afterStep(controllers);
 const t6=performance.now();
 match.removeDefeated(null,true);
 lab.resolveDestruction();
 const t7=performance.now();
 return {total:t7-t0,prep:t1-t0,controllers:t2-t1,combat:t3-t2,contacts:t4-t3,lab:t5-t4,world:0,after:t6-t5,cleanup:t7-t6};
}
test('profile AI and physics scaling with two and ten Wobblers on Grid and Timber', {timeout:120000},()=>{
 const reports=[];
 for(const arena of ['grid','timber'])for(const count of [2,10]){
  const {lab,controllers,match}=setup(arena,count),rows=[];
  let worldMs=0;
  const worldStep=lab.world.step.bind(lab.world);
  lab.world.step=(...args)=>{const t=performance.now();try{return worldStep(...args);}finally{worldMs+=performance.now()-t;}};
  setNavigationProfiling(true);navMs=0;
  try{
   for(let i=0;i<60;i++)oneTick(lab,controllers,match);
   const before=readNavigationProfiling();setNavigationProfiling(true);navMs=0;worldMs=0;
   const sums={total:[],prep:[],controllers:[],combat:[],contacts:[],lab:[],after:[],cleanup:[]};
   for(let i=0;i<120;i++){const r=oneTick(lab,controllers,match);for(const k of Object.keys(sums))sums[k].push(r[k]);}
   const nav=readNavigationProfiling(),report={arena,count,meanMs:Object.fromEntries(Object.entries(sums).map(([k,a])=>[k,+avg(a).toFixed(3)])),p95TotalMs:+percentile(sums.total,.95).toFixed(3),navMs:+(navMs/120).toFixed(3),worldMs:+(worldMs/120).toFixed(3),navPerTick:{...nav},warmupNav:{...before},alive:match.living};
   reports.push(report);console.log('WOBBLE_PERF_BASELINE '+JSON.stringify(report));
  }finally{setNavigationProfiling(false);lab.dispose();}
 }
 assert.equal(reports.length,4);
 assert.ok(reports.find(r=>r.arena==='timber'&&r.count===10).navPerTick.steerCalls>=1200);
});
