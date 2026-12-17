import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {terrainHeight,yardMeshData} from '../src/timber-terrain.ts';
import {TIMBER,TIMBER_HALF,LOG_TRAP,logCentres,localLogCentres,logTrapPoint} from '../src/arena-layout.ts';
import {makeTimberFort} from '../src/arena-map-model.ts';
import {arenaObstacles,routeAround,clearSegment} from '../src/arena-navigation.ts';
import {resolvePlacement,cursorSurface} from '../src/sandbox-catalog.ts';
await RAPIER.init();
test('expanded battlefield has physical ground at its new edges and retains the grid dimensions',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');assert.equal(TIMBER_HALF,20);assert.equal(l.ground.shapeType(),RAPIER.ShapeType.TriMesh);assert.equal(Math.max(...yardMeshData().vertices.filter((_,i)=>i%3===0)),20);
 const rock=l.spawnProp('block',v(16,3,18));
 for(let i=0;i<180;i++)l.step();
 const landed=rock.body.translation(),surface=terrainHeight(landed.x,landed.z);console.log('SOUTH_BANK',JSON.stringify({landed,surface}));assert.ok(landed.y-surface>.2&&landed.y-surface<.8);
 assert.ok(l.staticColliders.length>25);assert.equal(l.staticColliders.length,TIMBER.blocks.length);
 const roof=TIMBER.blocks.find(b=>b.tag==='tower-roof');assert.ok(roof);const hit=cursorSurface(l,v(roof.p.x,25,roof.p.z),v(0,-1,0),40);assert.ok(hit&&hit.y>2);const spawn=resolvePlacement(l,'plain',hit);assert.ok(spawn&&spawn.y>2);assert.equal(spawn.x,hit.x);assert.equal(spawn.z,hit.z);
 l.reset('standing',42,true,'grid');assert.equal(l.ground.shape.halfExtents.x,12);
 }finally{l.dispose();}
});
test('log art and physics moved together without changing the approved trap geometry',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const positions=logCentres(),logs=l.props.filter(p=>p.def.name==='Log');
 assert.equal(logs.length,5);assert.ok(LOG_TRAP.yaw<-.4);
 logs.forEach((p,i)=>{assert.ok(Math.abs(p.body.translation().x-positions[i].x)<.001);assert.ok(Math.abs(p.body.mass()-250)<.001);});
 const fort=makeTimberFort(),bounds=new THREE.Box3().setFromObject(fort.lashings);
 const expected=logTrapPoint({x:LOG_TRAP.p.x,y:0,z:(Math.min(...localLogCentres().map(p=>p.z))+Math.max(...localLogCentres().map(p=>p.z)))/2});assert.ok(Math.abs(bounds.getCenter(new THREE.Vector3()).x-expected.x)<.12);assert.ok(Math.abs(bounds.getCenter(new THREE.Vector3()).z-expected.z)<.12);
 assert.ok(TIMBER.blocks.some(b=>b.walkable&&b.p.x===LOG_TRAP.p.x&&b.p.z===LOG_TRAP.p.z&&b.size.z===5.8));
 }finally{l.dispose();}
});
test('expanded planar navigation can route around cover outside the old yard',()=>{
 const start=v(-12,0,9),goal=v(-12,0,-9),obstacles=[{x:-12,z:0,r:2.4}];
 const route=routeAround(start,goal,obstacles,TIMBER_HALF);
 assert.ok(route.length>=2);assert.ok(route.some(p=>p.x<-12||p.x>-9.6));
 assert.ok(route.every((p,i)=>clearSegment(i?route[i-1]:start,p,obstacles)));
 const l=new RagdollLab();try{l.reset('standing',42,true,'timber');assert.ok(arenaObstacles(l).some(o=>o.x<-15));}finally{l.dispose();}
});
