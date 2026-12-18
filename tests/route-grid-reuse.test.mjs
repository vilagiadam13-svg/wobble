import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {arenaHalf} from '../src/arena-layout.ts';
import {arenaObstacles,corpseObstacles,clearSegment,routeAround,ArenaNavigation,setNavigationProfiling,readNavigationProfiling} from '../src/arena-navigation.ts';
await RAPIER.init();

const snapshot=l=>[...arenaObstacles(l),...corpseObstacles(l,-1,true)];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function pairs(l,obstacles,seed=42){
 const out=[],half=arenaHalf(l.arena);
 const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<600&&out.length<16;i++){
  const x=(rnd()*2-1)*(half-2),z=(rnd()*2-1)*(half-2),angle=rnd()*Math.PI*2;
  const a=v(x,l.groundHeight(x,z)+.5,z),b=v(x+Math.sin(angle)*4,0,z+Math.cos(angle)*4);
  if(Math.abs(b.x)>half-1||Math.abs(b.z)>half-1||clearSegment(a,b,obstacles))continue;
  const path=routeAround(a,b,obstacles,half);
  if(path.length)out.push([a,b,path]);
 }
 assert.ok(out.length>=8,'at least eight actual blocked and routable segments');
 return out;
}
function expectedFirst(a,path,obstacles){
 const p=path.slice();
 while(p.length>1&&distance(a,p[0])<.95&&clearSegment(a,p[1],obstacles))p.shift();
 return p[0];
}

for(const arena of ['grid','timber'])test(arena+' reuses exact route grids only within each immutable snapshot',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,arena);
  for(const [x,z] of [[-5,-5],[-3,-5],[-1,-5],[1,-5],[3,-5],[5,-5],[-5,1],[5,1]]){
   const id=l.addDummyAt(v(x,l.groundHeight(x,z),z),0,42+l.units.length);assert.notEqual(id,null);l.makeLimp(id);
  }
  if(arena==='grid'){
   assert.ok(l.spawnProp('block',v(0,.39,0)));
   assert.ok(l.spawnProp('block',v(3,.39,3)));
   assert.ok(l.spawnProp('block',v(-3,.39,-3)));
  }
  for(let i=0;i<240;i++)l.step();
  const half=arenaHalf(arena),reports=[];
  for(let frame=0;frame<3;frame++){
   if(frame===1){
    for(const p of l.units[2].values())p.body.applyImpulse(v(p.def.mass*2,p.def.mass*1.1,0),true);
    if(l.props.length)l.removeProp(l.props[0]);
   }
   if(frame===2)l.sinkingUnits.add(7);
   if(frame)for(let i=0;i<6;i++)l.step();
   const obstacles=snapshot(l),queries=pairs(l,obstacles,42+frame);
   setNavigationProfiling(true);
   for(const [a,b,path] of queries)assert.deepEqual(routeAround(a,b,obstacles,half,true),path,'full path including all smoothed waypoints');
   const direct=readNavigationProfiling();setNavigationProfiling(false);
   assert.equal(direct.routeGridBuilds,1);
   assert.equal(direct.routeGridHits,queries.length-1);
   setNavigationProfiling(true);
   for(const [a,b,path] of queries)assert.deepEqual(routeAround(a,b,obstacles,half,false),path);
   const fullScan=readNavigationProfiling();setNavigationProfiling(false);
   assert.equal(fullScan.routeEdgeHits,0);
   assert.equal(direct.routeEdgeChecks+direct.routeEdgeHits,fullScan.routeEdgeChecks);
   if(arena==='timber')assert.ok(direct.routeEdgeHits>0,'overlapping searches use earlier exact edge results');
   else assert.equal(direct.routeEdgeHits,0,'sparse Grid allocates no edge memo');
   if(arena==='timber')assert.ok(direct.obstacleTests<fullScan.obstacleTests*.5,
    'entry, exit and path smoothing prune circles while preserving every waypoint');
   else assert.equal(direct.obstacleTests,fullScan.obstacleTests,'sparse Grid still scans directly');
   setNavigationProfiling(true);
   for(const [a,b,path] of queries){
    const nav=new ArenaNavigation();
    assert.deepEqual(nav.steer(l,a,b,1/60),expectedFirst(a,path,obstacles),'actual production steer equals fresh search');
   }
   const production=readNavigationProfiling();setNavigationProfiling(false);
   assert.equal(production.pathSearches,queries.length);
   assert.equal(production.routeGridBuilds,1,'fresh snapshot after six ticks');
   assert.equal(production.routeGridHits,queries.length-1);
   // Counterbalanced timing only: no noisy wall-clock performance threshold.
   const timings=[];
   for(let repeat=0;repeat<3;repeat++){
    const methods=repeat%2?[true,false]:[false,true],row={};
    for(const cached of methods){const start=performance.now();
     for(const [a,b,path] of queries)assert.deepEqual(routeAround(a,b,obstacles,half,cached),path);
     row[cached?'cachedMs':'freshMs']=performance.now()-start;
    }timings.push(row);
   }
   reports.push({frame,obstacles:obstacles.length,queries:queries.length,production,timings});
  }
  console.log('ROUTE_GRID_REUSE',JSON.stringify({arena,reports}));
 }finally{setNavigationProfiling(false);l.dispose();}
});

test('public mutable routes remain fresh and cache keys distinguish arena size',()=>{
 const obstacles=[{x:0,z:0,r:1}],a=v(-3,0,0),b=v(3,0,0);
 const old=routeAround(a,b,obstacles);assert.ok(old.length>1);
 obstacles[0].z=8;
 assert.deepEqual(routeAround(a,b,obstacles),[b],'public caller can mutate array elements');
 const stable=[{x:0,z:0,r:1}];
 setNavigationProfiling(true);try{
  for(const half of [12,20,12,20])assert.deepEqual(routeAround(a,b,stable,half,true),routeAround(a,b,stable,half));
  const stats=readNavigationProfiling();
  assert.equal(stats.routeGridBuilds,6,'two cached sizes plus four public fresh grids');
  assert.equal(stats.routeGridHits,2);
 }finally{setNavigationProfiling(false);}
});
