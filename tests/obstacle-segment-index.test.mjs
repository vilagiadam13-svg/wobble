import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {arenaObstacles,corpseObstacles,clearSegment} from '../src/arena-navigation.ts';
import {ObstacleSegmentIndex,clearSnapshotSegment} from '../src/obstacle-segment-index.ts';
await RAPIER.init();

test('exact segment edge cases retain tangent, exit, zero-length and exceptional fallback semantics',()=>{
 const obstacles=[{x:0,z:0,r:1},{x:2.5,z:-2.5,r:.5},{x:-2.5,z:2.5,r:.5}];
 const index=new ObstacleSegmentIndex(obstacles);
 for(const [a,b] of [
  [v(-2,0,1),v(2,0,1)],[v(-2,0,1-1e-10),v(2,0,1-1e-10)],
  [v(.5,0,0),v(2,0,0)],[v(.5,0,0),v(-2,0,0)],[v(0,0,0),v(0,0,0)],
  [v(2,0,2),v(2,0,2)],[v(-50000,0,0),v(50000,0,0)],
  [v(NaN,0,0),v(1,0,0)],[v(0,0,0),v(Infinity,0,0)]
 ])assert.equal(index.clear(a,b),clearSegment(a,b,obstacles),JSON.stringify({a,b}));
 assert.equal(index.clear(v(-2,0,1),v(2,0,1)),true);
 assert.equal(index.clear(v(-2,0,1-1e-10),v(2,0,1-1e-10)),false);
 const first=[{x:0,z:0,r:1}],next=[{x:6,z:0,r:1}],a=v(-2,0,0),b=v(2,0,0);
 assert.equal(clearSnapshotSegment(a,b,first),false);assert.equal(clearSnapshotSegment(a,b,next),true);
 assert.equal(clearSnapshotSegment(a,b,first),false,'old immutable snapshot retains its own index');
});

for(const arena of ['grid','timber'])test(arena+' real obstacle snapshots preserve every segment decision and skip irrelevant candidates',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,arena);
  for(const [x,z] of [[-5,-5],[-3,-5],[-1,-5],[1,-5],[3,-5],[5,-5],[-5,1],[5,1]]){
   const id=l.addDummyAt(v(x,l.groundHeight(x,z),z),0,42+l.units.length);assert.notEqual(id,null);l.makeLimp(id);
  }
  for(let i=0;i<240;i++)l.step();
  let seed=42;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  let queries=0,fullCandidates=0,indexedCandidates=0,clear=0,blocked=0;
  const reports=[];
  for(let frame=0;frame<4;frame++){
   if(frame===1)for(const p of l.units[2].values())p.body.applyImpulse(v(p.def.mass*2,p.def.mass*1.1,0),true);
   if(frame===2)l.sinkingUnits.add(7);
   if(frame===3&&l.props.length)l.removeProp(l.props[0]);
   for(let i=0;i<12;i++)l.step();
   const obstacles=[...arenaObstacles(l),...corpseObstacles(l,-1,true)],pairs=[];
   const half=arena==='timber'?20:12;
   for(let i=0;i<2400;i++){
    const a=v((rnd()*2-1)*half,0,(rnd()*2-1)*half),angle=rnd()*Math.PI*2,length=i%3===0?rnd()*half:rnd()*3;
    pairs.push([a,v(a.x+Math.sin(angle)*length,0,a.z+Math.cos(angle)*length)]);
   }
   for(const o of obstacles){
    for(const delta of [-1e-10,0,1e-10]){
     pairs.push([v(o.x-o.r*2,0,o.z+o.r+delta),v(o.x+o.r*2,0,o.z+o.r+delta)]);
     pairs.push([v(o.x+o.r+delta,0,o.z),v(o.x+o.r*2,0,o.z)]);
    }
   }
   for(const [a,b] of pairs){
    const original=clearSegment(a,b,obstacles);
    let count=0;const actual=clearSnapshotSegment(a,b,obstacles,n=>count=n);
    assert.equal(actual,original,JSON.stringify({arena,frame,a,b}));
    queries++;fullCandidates+=obstacles.length;indexedCandidates+=count;if(actual)clear++;else blocked++;
   }
   const timings=[];
   for(let repeat=0;repeat<3;repeat++){
    const methods=repeat%2?['indexed','original']:['original','indexed'],t={};
    for(const method of methods){const start=performance.now();let pass=0;
     for(const [a,b] of pairs)if(method==='original'?clearSegment(a,b,obstacles):clearSnapshotSegment(a,b,obstacles))pass++;
     t[method]=performance.now()-start;t[method+'Pass']=pass;
    }assert.equal(t.originalPass,t.indexedPass);timings.push(t);
   }
   reports.push({frame,obstacles:obstacles.length,pairs:pairs.length,timings});
  }
  console.log('OBSTACLE_SEGMENT_INDEX',JSON.stringify({arena,queries,fullCandidates,indexedCandidates,clear,blocked,reports}));
  assert.ok(clear>0);if(arena==='timber'){assert.ok(blocked>0);assert.ok(indexedCandidates<fullCandidates*.25,'at least 75% fewer candidate checks in actual Timber fixture');}
 }finally{l.dispose();}
});
