import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {terrainHeight,collisionTerrainMeshData,yardMeshData,terrainMeshData} from '../src/timber-terrain.ts';
await RAPIER.init();
test('the terrain collision surface is welded across the yard-creek junction',()=>{
 const y=yardMeshData(),c=terrainMeshData(),m=collisionTerrainMeshData();
 assert.equal(m.vertices.length,y.vertices.length+c.vertices.length-41*3);
 assert.equal(m.indices.length,y.indices.length+c.indices.length);
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');assert.equal(l.ground.handle,l.terrain.handle);
  for(const [x,z] of [[0,0],[4,-2],[-3,7.99],[-3,8.01],[6,15.2]]){
   const hit=l.ground.castRay(new RAPIER.Ray(v(x,8,z),v(0,-1,0)),20,true);
   assert.ok(hit>=0);assert.ok(Math.abs(8-hit-terrainHeight(x,z))<.001);
  }
 }finally{l.dispose();}
});
function soleDepth(l,foot){
 const p=foot.body.translation(),q=foot.body.rotation(),s=foot.def.size;
 let depth=0;
 // Shoe corners are a conservative envelope of the rounded collider.
 for(const x of [-s.x/2,0,s.x/2])for(const z of [-s.z/2,0,s.z/2]){
  const o=rotate(v(x,-s.y/2,z),q);
  depth=Math.max(depth,terrainHeight(p.x+o.x,p.z+o.z)-p.y-o.y);
 }
 return depth;
}
test('seeded Wobblers spawn above both shoe footprints, not inside uphill ground',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');
  for(const [i,x,z,yaw] of [[0,-3,-5,0],[1,3,-7,Math.PI],[2,5,5,Math.PI/2],[3,-5,0,-Math.PI/2]]){
   const id=l.addDummyAt(v(x,terrainHeight(x,z),z),yaw,123+i*7919);
   for(const side of ['left','right'])assert.ok(soleDepth(l,l.get(side+' foot',id))<.005);
  }
 }finally{l.dispose();}
});
for(const [name,x,z,gx,gz,yaw,seed,combat] of [
 ['northbound',0,-1,0,-7,Math.PI,19,false],
 ['southbound',0,-7,0,-1,0,42,false],
 ['eastbound',-5,-1,2,-1,Math.PI/2,927,false],
 ['westbound combat gait',3,-2,-4,-2,-Math.PI/2,167,true],
]){
 test('terrain walking: '+name,()=>{
  const l=new RagdollLab();try{
   l.reset('standing',42,true,'timber');
   const id=l.addDummyAt(v(x,terrainHeight(x,z),z),yaw,seed),c=new ActiveRagdollController(l,id);
   const target=v(gx,0,gz),initial=Math.hypot(gx-x,gz-z);
   let best=initial,deepFrames=0,stuckRun=0,maxStuck=0,steps=0;
   for(let i=0;i<1500;i++){
    c.step({idle:false,goal:target,...(combat?{combatTarget:v(gx,1.6,gz),brawlPose:'ready'}:{})});
    l.step();const p=l.get('pelvis',id).body.translation();
    best=Math.min(best,Math.hypot(gx-p.x,gz-p.z));steps++;
    const depth=Math.max(...['left','right'].map(side=>soleDepth(l,l.get(side+' foot',id))));
    if(depth>.075){deepFrames++;stuckRun++;maxStuck=Math.max(maxStuck,stuckRun);}else stuckRun=0;
    if(best<1)break;
   }
   console.log('TERRAIN_FEET',JSON.stringify({name,best,initial,deepFrames,maxStuck,steps,state:c.state}));
   assert.ok(best<1.6,'must actually reach goal, not just animate in place');
   assert.ok(maxStuck<12,'no persistent shoe penetration');
   assert.ok(deepFrames<steps*.03,'deep penetration is exceptional');
  }finally{l.dispose();}
 });
}
