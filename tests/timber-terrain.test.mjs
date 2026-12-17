import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {TIMBER} from '../src/arena-layout.ts';
import {terrainHeight,terrainMeshData,CROSSINGS,BANK_START,BANK_END,WATER_Y} from '../src/timber-terrain.ts';
import {arenaObstacles,routeAround,clearSegment} from '../src/arena-navigation.ts';
import {resolvePlacement,cursorSurface} from '../src/sandbox-catalog.ts';
await RAPIER.init();
test('stream has a real recessed bed, matching height sampling and collision geometry',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 assert.equal(terrainHeight(0,0),0);assert.equal(terrainHeight(0,BANK_START),0);assert.ok(terrainHeight(0,15)<WATER_Y-.4);
 const data=terrainMeshData();assert.ok(data.indices.length>1000);
 assert.equal(l.terrain.parent().isFixed(),true);
 const x=6,z=15.2,p=l.spawnProp('block',v(x,3,z));
 for(let i=0;i<240;i++)l.step();
 const y=p.body.translation().y;console.log('STREAM_BED',JSON.stringify({y,height:terrainHeight(x,z)}));assert.ok(y<-.2&&y> -1);
 const hit=cursorSurface(l,v(8,10,15),v(0,-1,0),30);assert.ok(hit&&hit.y<-.5);const spawn=resolvePlacement(l,'plain',hit);assert.ok(spawn&&spawn.y<-.5);
 l.reset('standing',42,true,'grid');assert.equal(l.terrain,null);
 }finally{l.dispose();}
});
test('both bridges have physical decks spanning the creek and clear navigation lanes',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 for(const x of CROSSINGS){
 assert.ok(Math.abs(l.supportHeight(x,15)-.08)<.001);
 const start=v(x,0,12.4),end=v(x,0,17.6),obs=arenaObstacles(l);
 assert.ok(clearSegment(start,end,obs),'bridge centre is unobstructed');
 const p=l.spawnProp('crate',v(x,2,15));
 for(let i=0;i<180;i++)l.step();
 assert.ok(p.body.translation().y>.40&&p.body.translation().y<.60);
 }
 const obs=arenaObstacles(l),start=v(6,0,12.0),goal=v(6,0,18.3);
 assert.ok(!clearSegment(start,goal,obs));const path=routeAround(start,goal,obs,20);
 assert.ok(path.length>1);assert.ok(path.every((p,i)=>clearSegment(i?path[i-1]:start,p,obs)));
 }finally{l.dispose();}
});
test('active ragdoll stands on a bridge instead of trying to sink to world zero',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const id=l.addDummyAt(v(2.5,l.supportHeight(2.5,15),15),0,42,'blue'),c=new ActiveRagdollController(l,id);
 let supported=0;
 for(let i=0;i<360;i++){c.step({idle:false});l.step();if(i>=120&&c.supportCount>0&&c.tiltDegrees<30)supported++;}
 const p=l.get('pelvis',id).body.translation();
 console.log('BRIDGE_STANCE',JSON.stringify({supported,p,tilt:c.tiltDegrees}));assert.ok(supported>210);assert.ok(p.y>1.1&&p.y<1.6);
 }finally{l.dispose();}
});
test('active ragdoll walks across the eastern bridge to the opposite bank',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');const id=l.addDummyAt(v(2.5,0,11.8),0,42,'blue'),c=new ActiveRagdollController(l,id);
 let furthest=0;
 for(let i=0;i<1500;i++){c.step({idle:false,goal:v(2.5,0,18.5)});l.step();const p=l.get('pelvis',id).body.translation();furthest=Math.max(furthest,p.z);if(p.z>17.9)break;}
 const p=l.get('pelvis',id).body.translation();console.log('BRIDGE_WALK',JSON.stringify({furthest,p,tilt:c.tiltDegrees,state:c.state}));assert.ok(furthest>17.6);
 }finally{l.dispose();}
});
