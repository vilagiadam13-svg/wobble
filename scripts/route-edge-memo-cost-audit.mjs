import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import RAPIER from '@dimforge/rapier3d-compat';

await RAPIER.init();
const roots=process.argv.slice(2);
assert.equal(roots.length,2,'provide baseline and candidate worktree roots');
async function profile(root,arena,seed){
 const src=name=>pathToFileURL(resolve(root,'src',name)).href;
 const [{RagdollLab,v},{ActiveRagdollController},{BoxingMatch},nav]=await Promise.all([
  import(src('ragdoll.ts')),import(src('active-ragdoll.ts')),import(src('boxing.ts')),import(src('arena-navigation.ts'))
 ]);
 const l=new RagdollLab();
 try{
  l.reset('standing',seed,true,arena);
  const controllers=[];
  for(let i=0;i<16;i++){
   const j=i>>1,red=i%2===0,x=red?-5.1:5.1,z=(j-3.5)*1.75+(red?-.32:.32);
   const id=l.addDummyAt(v(x,l.groundHeight(x,z),z),red?Math.PI/2:-Math.PI/2,seed+i*17,red?'red':'blue');
   assert.equal(id,i);controllers.push(new ActiveRagdollController(l,id));
  }
  for(const [x,z] of [[-1.6,-2.6],[.6,1.8],[.9,5],[-3.4,3.8]]){
   assert.ok(l.spawnProp('block',v(x,l.groundHeight(x,z)+.45,z)));
  }
  const m=new BoxingMatch(l,true);
  for(const i of [0,1])m.bows.equip(i);
  for(const i of [2,3])m.equipFootmanWeapons(i);
  for(const i of [4,5])m.equipThunder(i);
  const trace=createHash('sha256');
  nav.setNavigationProfiling(true);
  for(let j=0;j<420;j++){
   m.preparePickups(null);m.prepareRoam(true,null);
   for(const c of controllers)c.step({enabled:m.alive(c.unit),recoveryEnabled:true,strength:m.power(c.unit),idle:true,combatTarget:m.target(c.unit,true),goal:m.goal(c.unit),brawlPose:m.stance(c.unit),defensiveLean:m.lean(c.unit)});
   m.beforeStep(controllers,1,null);m.capturePhysics(true);
   l.step();m.afterStep(controllers);l.resolveDestruction(undefined,true);
   trace.update(JSON.stringify([m.health,m.hits,l.parts.map(p=>p.current),l.destruction.drainEffects(),l.destruction.drainPropAudio()]));
  }
  return {arena,seed,stats:nav.readNavigationProfiling(),hits:m.hits,repairs:l.integrityRepairs,trace:trace.digest('hex')};
 }finally{nav.setNavigationProfiling(false);l.dispose();}
}
for(const [arena,seed] of [['grid',42],['timber',42],['timber',314],['timber',7]]){
 const before=await profile(roots[0],arena,seed),after=await profile(roots[1],arena,seed);
 console.log('ROUTE_EDGE_MEMO_AUDIT',JSON.stringify({before,after}));
 assert.equal(after.trace,before.trace);assert.equal(after.stats.pathSearches,before.stats.pathSearches);
 assert.ok(after.stats.pathSearches>0);assert.ok(before.hits>0);
 assert.ok(after.repairs===0&&before.repairs===0);
 if(arena==='timber'){
  assert.ok(after.stats.routeEdgeHits>0);
  assert.ok(after.stats.obstacleTests<before.stats.obstacleTests);
 }else{
  assert.equal(after.stats.routeEdgeHits,0);
  assert.equal(after.stats.obstacleTests,before.stats.obstacleTests);
 }
}
