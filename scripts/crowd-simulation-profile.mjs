// CPU-only companion to browser-crowd-performance.mjs. No drawing or rAF.
// node --experimental-strip-types scripts/crowd-simulation-profile.mjs
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {performance} from 'node:perf_hooks';
import {mkdir,writeFile} from 'node:fs/promises';
import {cpus,platform,arch} from 'node:os';
import {execFileSync} from 'node:child_process';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {setNavigationProfiling,readNavigationProfiling} from '../src/arena-navigation.ts';
import {FIXED_DT} from '../src/clock.ts';
await RAPIER.init();
const seed=42;
const integer=(name,fallback)=>{const n=Number(process.env[name]??fallback);assert.ok(Number.isInteger(n)&&n>=30&&n<=1800,name+' must be an integer in [30,1800]');return n;};
const warmup=integer('AUDIT_PROFILE_WARMUP_TICKS',120),measured=integer('AUDIT_PROFILE_SAMPLE_TICKS',360);
let sha=null;try{sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();}catch{}
if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA);
const report={schema:1,sha,node:process.version,host:{platform:platform(),arch:arch(),cpu:cpus()[0]?.model??null,logicalCpus:cpus().length},seed,warmupTicks:warmup,sampleTicks:measured,fixedDt:FIXED_DT,notes:['CPU-only fixed-step workload, no rendering, browser or wall-time FPS.','Same initial positions, variation seeds and teams as #20; fixed simulation duration differs from wall-time browser measurement.','Rapier time is nested within lab, not additive. Stage timings exclude validation/snapshot/report overhead.','Normal combat and cleanup can change population; report observed ranges.'],scenes:[]};
function stats(a){assert.ok(a.length&&a.every(n=>Number.isFinite(n)&&n>=0));const s=[...a].sort((a,b)=>a-b),p=q=>s[Math.max(0,Math.ceil(q*s.length)-1)];return {n:s.length,mean:s.reduce((a,b)=>a+b,0)/s.length,p50:p(.5),p95:p(.95),max:s.at(-1)};}
const collectionCount=s=>{if(typeof s?.len==='function')return s.len();if(typeof s?.forEach==='function'){let n=0;s.forEach(()=>n++);return n;}return null;};
async function save(){await mkdir('audit-results',{recursive:true});await writeFile('audit-results/crowd-simulation-profile.json',JSON.stringify(report,null,2)+'\n');}
function run(arena,count){
 const lab=new RagdollLab();try{
  lab.reset('standing',seed,true,arena);lab.setGravity(9.81);lab.setIterations(4);
  const controllers=[],match=new BoxingMatch(lab,true),rows=Math.ceil(count/2),spawns=[];
  for(let i=0;i<count;i++){
   const team=i%2===0?'red':'blue',x=count===1?0:team==='red'?-4:4,z=(Math.floor(i/2)-(rows-1)/2)*2+(team==='blue'?.45:-.45),y=lab.groundHeight(x,z),yaw=team==='red'?Math.PI/2:-Math.PI/2;
   const id=lab.addDummyAt(v(x,y,z),yaw,seed+i*997,team);assert.notEqual(id,null);
   controllers[id]=new ActiveRagdollController(lab,id);match.addFighter(id);spawns.push({id,team,x,y,z,yaw,variationSeed:seed+i*997});
  }
  lab.collapse();
  const snapshot=()=>{const w=lab.world;return {tick:lab.simulationTick,arena:lab.arena,seed:lab.sceneSeed,living:match.living,units:lab.dummyCount,teams:match.teamCounts,health:match.health,hits:match.hits,physicalHits:match.physicalHits,rigBodies:lab.parts.length,rigJoints:lab.joints.length,props:lab.props.length,worldBodies:collectionCount(w.bodies),worldColliders:collectionCount(w.colliders),worldImpulseJoints:collectionCount(w.impulseJoints),gap:lab.currentGap,peakGap:lab.peakGap,integrityRepairs:lab.integrityRepairs};};
  const initial=snapshot();assert.equal(initial.seed,seed);assert.equal(initial.arena,arena);assert.equal(initial.living,count);assert.equal(initial.units,count);assert.equal(initial.teams.red,Math.ceil(count/2));assert.equal(initial.teams.blue,Math.floor(count/2));
  let rapier=0,rapierCalls=0;
  const original=lab.world.step.bind(lab.world);
  lab.world.step=(...args)=>{const t=performance.now();try{return original(...args);}finally{rapier+=performance.now()-t;rapierCalls++;}};
  function tick(){
   rapier=0;rapierCalls=0;
   const t0=performance.now();
   match.preparePickups(null);match.prepareRoam(true,null);
   for(const c of controllers)if(c)c.step({enabled:match.alive(c.unit),recoveryEnabled:true,strength:match.power(c.unit),idle:true,combatTarget:match.pickupTarget(c.unit)??match.target(c.unit),pickup:match.pickupReach(c.unit),brawlPose:match.stance(c.unit),defensiveLean:match.lean(c.unit),goal:match.goal(c.unit)});
   match.beforeStep(controllers,1,null);const t1=performance.now();
   match.capturePhysics(true);const t2=performance.now();
   lab.step();const t3=performance.now();
   match.afterStep(controllers);const t4=performance.now();
   lab.resolveDestruction(null);lab.destruction.drainEffects();
   for(const i of match.removeDefeated(null,true))delete controllers[i];
   const t5=performance.now();
   assert.equal(rapierCalls,1,'fixed tick must invoke Rapier exactly once');
   return {total:t5-t0,ai:t1-t0,contactCapture:t2-t1,lab:t3-t2,rapier,combatAndContactRead:t4-t3,destructionAndCleanup:t5-t4};
  }
  setNavigationProfiling(true);
  for(let i=0;i<warmup;i++)tick();
  const warmupNav=readNavigationProfiling();setNavigationProfiling(true);
  const start=snapshot(),raw=[],population=[];
  assert.equal(start.tick,warmup);
  for(let i=0;i<measured;i++){
   raw.push(tick());population.push({living:match.living,units:lab.dummyCount});
   // Validate transforms outside timing windows; sample every 60 ticks and
   // at the final tick, avoiding extra WASM reads on every measured stage.
   if((i+1)%60===0||i===measured-1)for(const p of [...lab.parts,...lab.props])assert.ok(Object.values(p.current.p).every(Number.isFinite)&&Object.values(p.current.q).every(Number.isFinite),'nonfinite transform');
  }
  const end=snapshot(),nav=readNavigationProfiling();assert.equal(end.tick-start.tick,measured);
  const stagesMs=Object.fromEntries(Object.keys(raw[0]).map(k=>[k,stats(raw.map(r=>r[k]))]));
  const populationRange=Object.fromEntries(['living','units'].map(k=>{const a=population.map(p=>p[k]);return [k,{min:Math.min(...a),max:Math.max(...a),mean:a.reduce((s,n)=>s+n,0)/a.length}];}));
  const result={arena,count,spawns,initial,start,end,stagesMs,populationRange,warmupNav,nav,hitsDuringSample:end.hits-start.hits,integrityRepairsDuringSample:end.integrityRepairs-start.integrityRepairs,unavailableCounts:['worldBodies','worldColliders','worldImpulseJoints'].filter(k=>start[k]===null||end[k]===null).map(k=>({metric:k,reason:'Rapier collection does not expose len() or forEach()'})),rawStagesMs:raw,rawPopulation:population};
  console.log('CROWD_CPU_PROFILE',JSON.stringify({...result,rawStagesMs:undefined,rawPopulation:undefined}));return result;
 }finally{setNavigationProfiling(false);lab.dispose();}
}
try{for(const arena of ['grid','timber'])for(const count of [1,6,10]){report.scenes.push(run(arena,count));await save();}assert.equal(report.scenes.length,6);console.log('CROWD_CPU_PROFILE_OK',report.scenes.length);}
finally{await save();}
