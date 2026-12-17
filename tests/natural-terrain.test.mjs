import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v} from '../src/ragdoll.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
import {yardMeshData,terrainHeight,terrainBase,BANK_START} from '../src/timber-terrain.ts';
import {makeReferenceGround} from '../src/reference-ground.ts';
import {TIMBER,LANDMARKS,LOG_TRAP,TIMBER_PROP_LAYOUT} from '../src/arena-layout.ts';
import {resolvePlacement} from '../src/sandbox-catalog.ts';
await RAPIER.init();
test('natural yard has real gentle hills, exact height sampling and no seam at creek',()=>{
 const data=yardMeshData(),ys=data.vertices.filter((_,i)=>i%3===1);
 const range=Math.max(...ys)-Math.min(...ys);
 let maxSlope=0,nonflat=0;
 for(let j=0;j<29;j++)for(let i=0;i<41;i++){
  const h=ys[j*41+i];if(Math.abs(h)>.045)nonflat++;
  if(i<40)maxSlope=Math.max(maxSlope,Math.abs(ys[j*41+i+1]-h));
  if(j<28)maxSlope=Math.max(maxSlope,Math.abs(ys[(j+1)*41+i]-h));
 }
 console.log('NATURAL_YARD',JSON.stringify({range,maxSlope,nonflat,vertices:ys.length}));
 assert.ok(range>.40&&range<.71);assert.ok(maxSlope<.30);assert.ok(nonflat>350);
 const yard=makeReferenceGround().children[0];yard.updateMatrixWorld(true);
 for(let i=0;i<160;i++){
  const x=-19.8+(i*7.138)%39.6,z=-19.9+(i*3.721)%27.8;
  const hit=new THREE.Raycaster(new THREE.Vector3(x,10,z),new THREE.Vector3(0,-1,0)).intersectObject(yard)[0];
  assert.ok(hit);assert.ok(Math.abs(hit.point.y-terrainHeight(x,z))<.0001);
 }
 for(let x=-20;x<=20;x++)assert.equal(terrainHeight(x,BANK_START),0);
 for(const p of [LANDMARKS.mine,LOG_TRAP.p,v(-7.3,0,-12.1),v(0,0,-13.55)])assert.ok(Math.abs(terrainHeight(p.x,p.z))<.025);
});
test('physical terrain supports dropped props and terrain-aware spawning',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const x=-3,z=-5,base=terrainBase(x,z,.65),rock=l.spawnProp('block',v(x,base+2,z));
 for(let i=0;i<240;i++)l.step();
 const p=rock.body.translation(),h=terrainHeight(p.x,p.z);
 assert.ok(p.y-h>.25&&p.y-h<.8);
 const point=v(0,terrainHeight(0,-5),-5),spawn=resolvePlacement(l,'plain',point);assert.ok(spawn);
 assert.ok(Math.abs(spawn.y-terrainHeight(spawn.x,spawn.z))<.0001);
 const id=l.addDummyAt(spawn,0,42);
 assert.ok(Math.abs(l.get('pelvis',id).body.translation().y-spawn.y-1.23)<.03);
 }finally{l.dispose();}
});
test('active ragdoll traverses an uneven section of the yard',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const start=v(0,terrainHeight(0,-7),-7),id=l.addDummyAt(start,0,42,'blue'),c=new ActiveRagdollController(l,id);
 let best=-7,lo=Infinity,hi=-Infinity,supported=0;
 for(let i=0;i<1300;i++){
  c.step({idle:false,goal:v(0,0,-1)});l.step();
  const p=l.get('pelvis',id).body.translation();best=Math.max(best,p.z);
  const h=terrainHeight(p.x,p.z);lo=Math.min(lo,h);hi=Math.max(hi,h);
  if(c.supportCount>0&&c.tiltDegrees<35)supported++;
  if(p.z> -1.3)break;
 }
 console.log('NATURAL_WALK',JSON.stringify({best,variation:hi-lo,supported,tilt:c.tiltDegrees,state:c.state}));
 assert.ok(best>-1.8);assert.ok(hi-lo>.10);assert.ok(supported>100);
 }finally{l.dispose();}
});
test('structural support posts reach the local ground and stay upright',()=>{
 const posts=TIMBER.blocks.filter(b=>b.size.x===.24&&b.size.z===.24&&b.size.y>1);
 assert.ok(posts.length>15);
 for(const b of posts)assert.ok(b.p.y-b.size.y/2<=terrainHeight(b.p.x,b.p.z)+.005);
});

test('worn routes use shared path distances and remain gently graded',async()=>{
 const {pathDistance}=await import('../src/reference-paths.ts');
 assert.equal(pathDistance(0,-10),0);
 let count=0,maxSlope=0;
 for(let x=-15;x<=15;x++)for(let z=-12;z<=7;z++){
  if(pathDistance(x,z)>.65)continue;
  count++;
  for(const [dx,dz] of [[1,0],[0,1]])if(pathDistance(x+dx,z+dz)<=.65)maxSlope=Math.max(maxSlope,Math.abs(terrainHeight(x+dx,z+dz)-terrainHeight(x,z)));
 }
 assert.ok(count>60);assert.ok(maxSlope<.20);
});
