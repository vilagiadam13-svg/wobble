// Isolated in-memory experiment; no production files modified.
// node --experimental-strip-types scripts/navigation-live-parity.mjs
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const seed=42,cell=2.5,minObstacles=128,buildAfter=24,warmup=120,sample=360;
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(process.env.AUDIT_SHA)assert.equal(sha,process.env.AUDIT_SHA);
function makeIndex(obstacles,reference){
 const columns=new Map(),seen=new Uint32Array(obstacles.length),singletons=obstacles.map(o=>[o]);let stamp=0;
 if(!obstacles.every(o=>[o.x,o.z,o.r].every(Number.isFinite)&&o.r>=0&&o.r<=50&&Math.abs(o.x)<=100&&Math.abs(o.z)<=100))return null;
 for(let i=0;i<obstacles.length;i++){
  const o=obstacles[i],x0=Math.floor((o.x-o.r)/cell),x1=Math.floor((o.x+o.r)/cell),z0=Math.floor((o.z-o.r)/cell),z1=Math.floor((o.z+o.r)/cell);
  for(let x=x0;x<=x1;x++){
   let column=columns.get(x);if(!column)columns.set(x,column=new Map());
   for(let z=z0;z<=z1;z++){let bucket=column.get(z);if(!bucket)column.set(z,bucket=[]);bucket.push(i);}
  }
 }
 return (a,b)=>{
  if(![a.x,a.z,b.x,b.z].every(Number.isFinite)||Math.max(Math.abs(a.x),Math.abs(a.z),Math.abs(b.x),Math.abs(b.z))>100)return reference(a,b,obstacles);
  if(++stamp===0xffffffff){seen.fill(0);stamp=1;}
  const x0=Math.floor(Math.min(a.x,b.x)/cell),x1=Math.floor(Math.max(a.x,b.x)/cell),z0=Math.floor(Math.min(a.z,b.z)/cell),z1=Math.floor(Math.max(a.z,b.z)/cell);
  for(let x=x0;x<=x1;x++){
   const column=columns.get(x);if(!column)continue;
   for(let z=z0;z<=z1;z++)for(const i of column.get(z)??[]){
    if(seen[i]===stamp)continue;seen[i]=stamp;
    if(!reference(a,b,singletons[i]))return false;
   }
  }
  return true;
 };
}
const counters=()=>({calls:0,eligible:0,indexed:0,builds:0,buildMs:0,queryMs:0,verified:0,referencePotentialScans:0});
let mode='linear',verify=false,cache=new WeakMap(),metrics=counters();
globalThis.__wobbleNavExperiment=(a,b,obstacles,reference)=>{
 const t=performance.now();
 metrics.calls++;metrics.referencePotentialScans+=obstacles.length;
 let test=null;
 if(obstacles.length>=minObstacles){
  metrics.eligible++;
  if(mode==='indexed'){
   let entry=cache.get(obstacles);
   if(!entry)cache.set(obstacles,entry={calls:0,test:null,attempted:false});
   // Production replaces navigationObstacles arrays, rather than mutating them.
   if(++entry.calls>=buildAfter&&!entry.attempted){
    const t0=performance.now();entry.attempted=true;entry.test=makeIndex(obstacles,reference);
    metrics.buildMs+=performance.now()-t0;metrics.builds++;
   }
   test=entry.test;
  }
 }
 const answer=test?test(a,b):reference(a,b,obstacles);
 if(test)metrics.indexed++;
 metrics.queryMs+=performance.now()-t;
 if(verify&&test){assert.equal(answer,reference(a,b,obstacles),JSON.stringify({a,b,obstacles:obstacles.length}));metrics.verified++;}
 return answer;
};
const navURL=new URL('../src/arena-navigation.ts',import.meta.url).href;
let hooks=0;
const hook=registerHooks({load(url,context,nextLoad){
 const loaded=nextLoad(url,context);
 if(url!==navURL)return loaded;
 const source=String(loaded.source),signature='export function clearSegment(a:V,b:V,obstacles:Obstacle[]){';
 assert.ok(source.includes(signature),'exact nav instrumentation anchor missing');
 const wrapper=signature+'return (globalThis as any).__wobbleNavExperiment(a,b,obstacles,linearClearSegment);}\nfunction linearClearSegment(a:V,b:V,obstacles:Obstacle[]){';
 hooks++;
 return {...loaded,source:source.replace(signature,wrapper)};
}});
const {default:RAPIER}=await import('@dimforge/rapier3d-compat');await RAPIER.init();
const {RagdollLab,v}=await import('../src/ragdoll.ts');
const {BoxingMatch}=await import('../src/boxing.ts');
const {ActiveRagdollController}=await import('../src/active-ragdoll.ts');
const {setNavigationProfiling}=await import('../src/arena-navigation.ts');
hook.deregister();assert.equal(hooks,1,'must instrument actual production module exactly once');setNavigationProfiling(false);
function digest(lab,match){
 const bodies=[];lab.world.forEachRigidBody(b=>{
  if(b.isDynamic()){
   const p=b.translation(),q=b.rotation(),l=b.linvel(),a=b.angvel();
   const values=[b.handle,p.x,p.y,p.z,q.x,q.y,q.z,q.w,l.x,l.y,l.z,a.x,a.y,a.z];
   assert.ok(values.every(Number.isFinite),'nonfinite dynamic body');
   bodies.push([values,b.isSleeping()]);
  }
 });
 return createHash('sha256').update(JSON.stringify({tick:lab.simulationTick,bodies,health:match.health,hits:match.hits,physicalHits:match.physicalHits,living:match.living,units:lab.dummyCount,limp:[...lab.limpUnits],sinking:[...lab.sinkingUnits],crates:lab.destruction.cratesBroken,barrels:lab.destruction.barrelsBroken,logs:lab.destruction.logsReleased,repairs:lab.integrityRepairs})).digest('hex');
}
function run(arena,count,kind,parity){
 mode=kind;verify=parity;cache=new WeakMap();metrics=counters();
 const lab=new RagdollLab();try{
  lab.reset('standing',seed,true,arena);lab.setGravity(9.81);lab.setIterations(4);
  const controllers=[],match=new BoxingMatch(lab,true),rows=Math.ceil(count/2),hashes=[],times=[];
  for(let i=0;i<count;i++){
   const team=i%2===0?'red':'blue',x=count===1?0:team==='red'?-4:4,z=(Math.floor(i/2)-(rows-1)/2)*2+(team==='blue'?.45:-.45);
   const id=lab.addDummyAt(v(x,lab.groundHeight(x,z),z),team==='red'?Math.PI/2:-Math.PI/2,seed+i*997,team);
   assert.notEqual(id,null);controllers[id]=new ActiveRagdollController(lab,id);match.addFighter(id);
  }
  assert.equal(lab.dummyCount,count);assert.equal(lab.sceneSeed,seed);assert.equal(lab.arena,arena);
  for(let i=0;i<warmup+sample;i++){
   if(i===warmup)metrics=counters();
   const t=performance.now();
   match.preparePickups(null);match.prepareRoam(true,null);
   for(const c of controllers)if(c)c.step({enabled:match.alive(c.unit),recoveryEnabled:true,strength:match.power(c.unit),idle:true,combatTarget:match.pickupTarget(c.unit)??match.target(c.unit),pickup:match.pickupReach(c.unit),brawlPose:match.stance(c.unit),defensiveLean:match.lean(c.unit),goal:match.goal(c.unit)});
   match.beforeStep(controllers,1,null);match.capturePhysics(true);lab.step();match.afterStep(controllers);lab.resolveDestruction(null);lab.destruction.drainEffects();
   for(const id of match.removeDefeated(null,true))delete controllers[id];
   if(i>=warmup)times.push(performance.now()-t);
   if(parity)hashes.push(digest(lab,match)); // outside timing window
  }
  assert.equal(lab.simulationTick,warmup+sample);assert.equal(times.length,sample);
  const sorted=[...times].sort((a,b)=>a-b);
  return {hashes,final:digest(lab,match),meanTickMs:times.reduce((a,b)=>a+b,0)/sample,p95TickMs:sorted[Math.ceil(sample*.95)-1],metrics:{...metrics},living:match.living,hits:match.hits,repairs:lab.integrityRepairs};
 }finally{lab.dispose();cache=new WeakMap();}
}
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
const report={schema:1,sha,node:process.version,seed,warmup,sample,minObstacles,buildAfter,notes:['Actual production clearSegment invocation wrapper via in-memory source hook; no repository source modification.','Reference and candidate both instrumented; timed repetitions omit redundant parity queries and per-tick digests.','Query time includes build time, not additive.','Hash parity covers dynamic transforms, health, hit and destruction state each tick; no exact timing claim for real browser.','Selective lazy cache assumes production obstacle arrays are immutable snapshots.'],scenes:[]};
try{
 for(const arena of ['grid','timber'])for(const count of [1,6,10]){
  const reference=run(arena,count,'linear',true),candidate=run(arena,count,'indexed',true);
  assert.equal(reference.hashes.length,warmup+sample);assert.equal(candidate.hashes.length,reference.hashes.length);
  for(let i=0;i<reference.hashes.length;i++)assert.equal(candidate.hashes[i],reference.hashes[i],arena+count+' trajectory divergence at tick '+(i+1));
  assert.equal(candidate.metrics.verified,candidate.metrics.indexed,'every indexed measured answer checked');assert.equal(candidate.metrics.calls,reference.metrics.calls,'actual query count changed');
  const linear=[],indexed=[];
  for(let i=0;i<3;i++){
   if(i%2===0){linear.push(run(arena,count,'linear',false));indexed.push(run(arena,count,'indexed',false));}
   else{indexed.push(run(arena,count,'indexed',false));linear.push(run(arena,count,'linear',false));}
   assert.equal(linear.at(-1).final,reference.final);assert.equal(indexed.at(-1).final,reference.final);
  }
  const lm=median(linear.map(r=>r.meanTickMs)),im=median(indexed.map(r=>r.meanTickMs)),lq=median(linear.map(r=>r.metrics.queryMs)),iq=median(indexed.map(r=>r.metrics.queryMs));
  const result={arena,count,parityTicks:reference.hashes.length,verified:candidate.metrics.verified,referenceCalls:reference.metrics.calls,indexedCalls:candidate.metrics.indexed,builds:candidate.metrics.builds,linearMeanTickMs:lm,indexedMeanTickMs:im,linearP95TickMs:median(linear.map(r=>r.p95TickMs)),indexedP95TickMs:median(indexed.map(r=>r.p95TickMs)),linearQueryMs:lq,indexedQueryMs:iq,indexBuildMs:median(indexed.map(r=>r.metrics.buildMs)),tickRatio:lm/im,queryRatio:iq>0?lq/iq:null,living:reference.living,hits:reference.hits,repairs:reference.repairs,final:reference.final,linear,indexed};
  report.scenes.push(result);console.log('NAV_LIVE_PARITY',JSON.stringify({...result,linear:undefined,indexed:undefined}));
 }
 assert.equal(report.scenes.length,6);assert.ok(report.scenes.some(s=>s.indexedCalls>0),'candidate was never exercised');console.log('NAV_LIVE_PARITY_OK',report.scenes.length);
}finally{delete globalThis.__wobbleNavExperiment;await mkdir('audit-results',{recursive:true});await writeFile('audit-results/navigation-live-parity.json',JSON.stringify(report,null,2)+'\n');}
