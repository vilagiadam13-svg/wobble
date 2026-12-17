// Isolated candidate: never changes production navigation or gameplay.
// node --experimental-strip-types scripts/navigation-segment-profile.mjs
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {performance} from 'node:perf_hooks';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {cpus} from 'node:os';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {arenaObstacles,corpseObstacles,clearSegment,setNavigationProfiling} from '../src/arena-navigation.ts';
await RAPIER.init();
setNavigationProfiling(false);
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA);
const seed=42,cell=2.5;
let randomState=seed;
const random=()=>{randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return randomState/4294967296;};
const point=(x,z)=>v(x,0,z);
// Same circle AABB coverage as the current routeAround segment index.
// Reuse per immutable obstacle snapshot rather than rebuild per segment.
// Nested maps avoid numeric-key aliases on negative or far coordinates.
// Use the actual production clearSegment for narrow-phase math.
function makeIndex(obstacles){
 const columns=new Map(),seen=new Uint32Array(obstacles.length);
 let stamp=0,visited=0;
 const indexable=obstacles.every(o=>[o.x,o.z,o.r].every(Number.isFinite)&&o.r>=0&&o.r<=50&&Math.abs(o.x)<=100&&Math.abs(o.z)<=100);
 if(indexable)for(let i=0;i<obstacles.length;i++){
  const o=obstacles[i],x0=Math.floor((o.x-o.r)/cell),x1=Math.floor((o.x+o.r)/cell),z0=Math.floor((o.z-o.r)/cell),z1=Math.floor((o.z+o.r)/cell);
  for(let x=x0;x<=x1;x++){
   let column=columns.get(x);if(!column)columns.set(x,column=new Map());
   for(let z=z0;z<=z1;z++){let bucket=column.get(z);if(!bucket)column.set(z,bucket=[]);bucket.push(i);}
  }
 }
 return {
  test(a,b){
   if(!indexable||![a.x,a.z,b.x,b.z].every(Number.isFinite)||Math.max(Math.abs(a.x),Math.abs(a.z),Math.abs(b.x),Math.abs(b.z))>100){visited+=obstacles.length;return clearSegment(a,b,obstacles);}
   if(++stamp===0xffffffff){seen.fill(0);stamp=1;}
   const x0=Math.floor(Math.min(a.x,b.x)/cell),x1=Math.floor(Math.max(a.x,b.x)/cell),z0=Math.floor(Math.min(a.z,b.z)/cell),z1=Math.floor(Math.max(a.z,b.z)/cell);
   // A conservative broad phase: every obstacle whose circle can intersect
   // the segment must share at least one AABB cell. Only bool is observable.
   for(let x=x0;x<=x1;x++){
    const column=columns.get(x);if(!column)continue;
    for(let z=z0;z<=z1;z++)for(const i of column.get(z)??[]){
     if(seen[i]===stamp)continue;seen[i]=stamp;visited++;
     if(!clearSegment(a,b,[obstacles[i]]))return false;
    }
   }
   return true;
  },
  visited:()=>visited
 };
}
function equal(obstacles,queries,label){
 const index=makeIndex(obstacles);
 for(const [a,b] of queries)assert.equal(index.test(a,b),clearSegment(a,b,obstacles),JSON.stringify({label,a,b,obstacles:obstacles.length}));
}
const edgeCircles=[{x:0,z:0,r:1},{x:0,z:0,r:1},{x:-2.5,z:-2.5,r:.2},{x:5,z:2.5,r:2.5},{x:2.5,z:0,r:0}];
const edges=[
 [point(-2,1),point(2,1)],[point(-2,.999999),point(2,.999999)],
 [point(0,0),point(0,0)],[point(1,0),point(1,0)],[point(.5,0),point(3,0)],[point(.5,0),point(-3,0)],
 [point(-2.5,-2.5),point(-5,-5)],[point(-5,-2.5),point(0,-2.5)],
 [point(2.5,-5),point(2.5,5)],[point(5,2.5),point(5,2.5)],[point(-1000,0),point(1000,0)]
];
equal(edgeCircles,edges,'explicit edges');equal([],edges,'empty snapshot');equal([{x:0,z:0,r:100}],edges,'large-radius fallback');
let adversarial=edges.length*3;
for(let i=0;i<100;i++){
 const obstacles=Array.from({length:50},()=>({x:(random()-.5)*40,z:(random()-.5)*40,r:random()*2}));
 const queries=Array.from({length:100},()=>[point((random()-.5)*44,(random()-.5)*44),point((random()-.5)*44,(random()-.5)*44)]);
 equal(obstacles,queries,'seeded random '+i);adversarial+=queries.length;
}
console.log('NAV_INDEX_EQUIVALENCE',JSON.stringify({adversarial,seed}));
function collect(arena,count){
 const lab=new RagdollLab();try{
  lab.reset('standing',seed,true,arena);lab.setGravity(9.81);lab.setIterations(4);
  const controllers=[],match=new BoxingMatch(lab,true),rows=Math.ceil(count/2),batches=[];
  for(let i=0;i<count;i++){
   const team=i%2===0?'red':'blue',x=count===1?0:team==='red'?-4:4,z=(Math.floor(i/2)-(rows-1)/2)*2+(team==='blue'?.45:-.45);
   const id=lab.addDummyAt(v(x,lab.groundHeight(x,z),z),team==='red'?Math.PI/2:-Math.PI/2,seed+i*997,team);
   assert.notEqual(id,null);controllers[id]=new ActiveRagdollController(lab,id);match.addFighter(id);
  }
  for(let t=0;t<480;t++){
   match.preparePickups(null);match.prepareRoam(true,null);
   if(t>=120&&(t-120)%6===0)batches.push({obstacles:[...arenaObstacles(lab),...corpseObstacles(lab,-1)],queries:[]});
   if(t>=120){
    const batch=batches.at(-1);
    for(const c of controllers)if(c&&match.alive(c.unit)){
     const p=lab.get('pelvis',c.unit).body.translation(),start=point(p.x,p.z),target=match.goal(c.unit)??match.target(c.unit);
     if(target)batch.queries.push([start,point(target.x,target.z)]);
     // Local path/avoidance-like probes; not a trace of internal queries.
     for(const [dx,dz] of [[.65,0],[0,.65],[-.65,-.65]])batch.queries.push([start,point(p.x+dx,p.z+dz)]);
    }
   }
   for(const c of controllers)if(c)c.step({enabled:match.alive(c.unit),recoveryEnabled:true,strength:match.power(c.unit),idle:true,combatTarget:match.pickupTarget(c.unit)??match.target(c.unit),pickup:match.pickupReach(c.unit),brawlPose:match.stance(c.unit),defensiveLean:match.lean(c.unit),goal:match.goal(c.unit)});
   match.beforeStep(controllers,1,null);match.capturePhysics(true);lab.step();match.afterStep(controllers);lab.resolveDestruction(null);lab.destruction.drainEffects();
   for(const i of match.removeDefeated(null,true))delete controllers[i];
  }
  assert.equal(lab.simulationTick,480);assert.equal(batches.length,60);
  return {batches,living:match.living,hits:match.hits,repairs:lab.integrityRepairs};
 }finally{lab.dispose();}
}
function median(a){const s=[...a].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];}
function measure(batches,indexed){
 let buildMs=0,queryMs=0,accepted=0,visited=0;
 for(const {obstacles,queries} of batches){
  let index=null;
  if(indexed){const t=performance.now();index=makeIndex(obstacles);buildMs+=performance.now()-t;}
  const t=performance.now();
  for(const [a,b] of queries)if(index?index.test(a,b):clearSegment(a,b,obstacles))accepted++;
  queryMs+=performance.now()-t;
  if(index)visited+=index.visited();
 }
 return {buildMs,queryMs,totalMs:buildMs+queryMs,accepted,visited:indexed?visited:null};
}
const report={schema:1,sha,node:process.version,cpu:cpus()[0]?.model??null,seed,adversarial,notes:['Representative direct-target and local probes from real trajectories, not an actual internal query trace.','Prototype only, no production path changes.','Reference linear function may exit early; potential scans are an upper bound, not actual obstacle visits.','Index includes rebuild cost for each six-tick snapshot; CPU timings are isolated, not gameplay FPS.'],scenes:[]};
try{
 for(const arena of ['grid','timber'])for(const count of [1,6,10]){
  const {batches,living,hits,repairs}=collect(arena,count);
  for(const [i,b] of batches.entries())equal(b.obstacles,b.queries,arena+count+' batch '+i);
  const probes=batches.reduce((n,b)=>n+b.queries.length,0),potentialLinearScans=batches.reduce((n,b)=>n+b.queries.length*b.obstacles.length,0);assert.ok(probes>0);
  // Warm up both implementations, then alternate measurement order.
  measure(batches,false);measure(batches,true);
  const linear=[],indexed=[];
  for(let i=0;i<7;i++){
   if(i%2===0){linear.push(measure(batches,false));indexed.push(measure(batches,true));}
   else{indexed.push(measure(batches,true));linear.push(measure(batches,false));}
   assert.equal(linear.at(-1).accepted,indexed.at(-1).accepted);
  }
  const linearMs=median(linear.map(r=>r.totalMs)),indexedMs=median(indexed.map(r=>r.totalMs));
  const result={arena,count,probes,snapshots:batches.length,obstaclesMin:Math.min(...batches.map(b=>b.obstacles.length)),obstaclesMax:Math.max(...batches.map(b=>b.obstacles.length)),potentialLinearScans,indexedVisited:indexed[0].visited,linearMs,indexedMs,indexBuildMs:median(indexed.map(r=>r.buildMs)),indexQueryMs:median(indexed.map(r=>r.queryMs)),ratio:linearMs/indexedMs,living,hits,repairs,linear,indexed};
  report.scenes.push(result);console.log('NAV_INDEX_PROFILE',JSON.stringify({...result,linear:undefined,indexed:undefined}));
 }
 assert.equal(report.scenes.length,6);console.log('NAV_INDEX_PROFILE_OK',report.scenes.length);
}finally{await mkdir('audit-results',{recursive:true});await writeFile('audit-results/navigation-segment-profile.json',JSON.stringify(report,null,2)+'\n');}
