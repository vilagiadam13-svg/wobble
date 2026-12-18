import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import {RagdollLab,v,rotate} from '../src/ragdoll.ts';
import {TIMBER} from '../src/arena-layout.ts';
import {REFERENCE_STUMPS,stumpBase} from '../src/reference-landmarks-detail.ts';
import {terrainHeight,WATER_Y,sceneryHeight,sceneryTerrainMeshData} from '../src/timber-terrain.ts';
import {unitRockGeometry,unitConeGeometry} from '../src/reference-rock.ts';
import {makeReferenceGround} from '../src/reference-ground.ts';
import {coplanarBoxGeometry} from '../src/coplanar-boxes.ts';
import {arenaObstacles} from '../src/arena-navigation.ts';
await RAPIER.init();
test('every tagged solid visual shares its actual collision pose and geometry',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 for(const d of TIMBER.decor.filter(d=>d.solid)){
  const i=TIMBER.blocks.findIndex(b=>b.tag===d.solid.tag&&b.p===d.p&&b.size===d.size&&b.q===d.q);
  assert.ok(i>=0,d.solid.tag);const c=l.staticColliders[i];assert.ok(c.parent().isFixed());
  assert.equal(c.shapeType(),d.solid.shape==='cylinder'?RAPIER.ShapeType.Cylinder:(d.solid.shape==='rock'||d.solid.shape==='cone')?RAPIER.ShapeType.ConvexPolyhedron:RAPIER.ShapeType.Cuboid);
 }
 assert.equal(TIMBER.blocks.filter(b=>b.tag==='bridge-post').length,16);
 assert.equal(TIMBER.blocks.filter(b=>b.tag==='bridge-rope').length,24);
 const stumps=TIMBER.blocks.filter(b=>b.tag==='stump');assert.ok(stumps.length>=4);
 for(const b of stumps){const r=b.size.x/2;assert.ok(Math.abs(b.p.y-b.size.y/2-stumpBase(b.p.x,b.p.z,r))<1e-6);assert.ok(b.p.y-b.size.y/2<=terrainHeight(b.p.x,b.p.z));}
 assert.ok(TIMBER.blocks.some(b=>b.tag==='axe-head'));assert.ok(TIMBER.blocks.some(b=>b.tag==='crane-stone'));
 }finally{l.dispose();}
});
test('a moving rigid body hits the axe stump rather than passing through',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');l.setGravity(0);
 const index=TIMBER.blocks.findIndex(b=>b.tag==='stump'&&b.p.x===6.8&&b.p.z===12);assert.ok(index>=0);
 const b=TIMBER.blocks[index],col=l.staticColliders[index],p=l.spawnProp('block',v(b.p.x-2.1,b.p.y,b.p.z));
 const rootIndices=TIMBER.blocks.map((r,i)=>r.tag==='stump-root'&&Math.hypot(r.p.x-b.p.x,r.p.z-b.p.z)<1?i:-1).filter(i=>i>=0);
 p.body.setLinvel(v(7,0,0),true);let hit=false;
 for(let i=0;i<36;i++){l.step();for(const c of [col,...rootIndices.map(i=>l.staticColliders[i])])l.world.contactPair(p.collider,c,m=>{if(m.numSolverContacts()>0)hit=true;});}
 assert.ok(hit,'real solver contact with stump assembly');assert.ok(p.body.translation().x<b.p.x,'body must not travel through trunk');
 // Isolate the trunk above the roots using a small dynamic sphere.
 const sphere=l.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(b.p.x-2.1,b.p.y+.19,b.p.z).setLinvel(7,0,0).setCcdEnabled(true));
 const shape=l.world.createCollider(RAPIER.ColliderDesc.ball(.10),sphere);let trunkHit=false;
 for(let i=0;i<36;i++){l.world.step();l.world.contactPair(shape,col,m=>{if(m.numSolverContacts()>0)trunkHit=true;});}
 assert.ok(trunkHit,'actual cylinder trunk must stop a separate probe above its roots');
 }finally{l.dispose();}
});
test('ivy leaf centres are on actual rock triangle surfaces',()=>{
 const rocks=TIMBER.decor.filter(d=>d.shape==='rock'&&d.solid?.shape==='rock'&&d.size.y>2),leaves=TIMBER.decor.filter(d=>d.color===0x688b42||d.color===0x89a355);
 assert.ok(leaves.length>=15);const ray=new THREE.Raycaster(),g=unitRockGeometry(),material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
 const meshes=rocks.map(r=>{const m=new THREE.Mesh(g,material);m.position.set(r.p.x,r.p.y,r.p.z);m.scale.set(r.size.x,r.size.y,r.size.z);m.quaternion.set(r.q.x,r.q.y,r.q.z,r.q.w);m.updateMatrixWorld(true);return m;});
 for(const d of leaves){const p=new THREE.Vector3(d.p.x,d.p.y,d.p.z),dir=new THREE.Vector3(0,0,-1).applyQuaternion(new THREE.Quaternion(d.q.x,d.q.y,d.q.z,d.q.w));ray.set(p.clone().addScaledVector(dir,-.07),dir);assert.ok(ray.intersectObjects(meshes,false).some(h=>h.point.distanceTo(p)<.001),'leaf is surface-attached');}
 g.dispose();material.dispose();
});
test('grass is one finite lightweight mesh with roots on dry terrain',()=>{
 const g=makeReferenceGround().getObjectByName('batched-grass');assert.ok(g.isMesh&&!g.castShadow);
 const a=g.geometry.getAttribute('position');assert.ok(a.count>1000&&a.count<=13500);
 assert.ok(a.array.every(Number.isFinite));
 // The meadow blade layout has two buried edge vertices in each triangle.
 // Reeds and broad-leaf clusters have their own independent root invariants.
 const meadowEnd=g.userData.fernStart??a.count;
 assert.ok(meadowEnd>g.userData.reedVertices&&meadowEnd<=a.count&&meadowEnd%3===0);
 for(let i=g.userData.reedVertices??0;i<meadowEnd;i+=3){const x=(a.getX(i)+a.getX(i+1))/2,z=(a.getZ(i)+a.getZ(i+1))/2,y=a.getY(i);assert.ok(Math.abs(y-terrainHeight(x,z)+.015)<.0001);assert.ok(y>WATER_Y+.05);}
});

test('scenery ring is visual only, continuous at the arena edge, and trees are rooted on its actual surface',()=>{
 const group=makeReferenceGround(),m=group.getObjectByName('scenery-only-hills');assert.ok(m.isMesh&&!m.castShadow);
 const data=sceneryTerrainMeshData();assert.ok(data.indices.length/3<18000);
 group.updateMatrixWorld(true);
 const ray=new THREE.Raycaster(),pines=TIMBER.decor.filter(d=>d.shape==='cylinder'&&(d.size.x===.42||d.size.x===.54)&&d.size.y>1.8);
 assert.ok(pines.length>=110);
 for(const p of pines){
  assert.ok(Math.max(Math.abs(p.p.x),Math.abs(p.p.z))>20);
  ray.set(new THREE.Vector3(p.p.x,30,p.p.z),new THREE.Vector3(0,-1,0));const h=ray.intersectObject(m)[0];assert.ok(h);
  assert.ok(Math.abs(h.point.y-sceneryHeight(p.p.x,p.p.z))<.0001);
  assert.ok(Math.abs(h.point.y-(p.p.y-p.size.y/2))<.0001);
 }
 for(let x=-20;x<=20;x+=.5){assert.ok(Math.abs(sceneryHeight(x,20.00001)-terrainHeight(x,20))<.001);assert.ok(Math.abs(sceneryHeight(x,-20.00001)-terrainHeight(x,-20))<.001);}
 const l=new RagdollLab();try{l.reset('standing',42,true,'timber');assert.equal(l.staticColliders.length,TIMBER.blocks.length);assert.equal(l.ground.shapeType(),RAPIER.ShapeType.TriMesh);}finally{l.dispose();}
});

test('all initial supply crates and barrels settle without structural penetration or unintended drift',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const props=l.props.filter(p=>p.def.name!=='Log'),starts=props.map(p=>p.body.translation());
 assert.equal(props.length,22);
 l.world.step(undefined,l.hooks);
 const fixed=new Set(l.staticColliders.map(c=>c.handle));
 for(const p of props)l.world.contactPairsWith(p.collider,c=>{
  if(!fixed.has(c.handle))return;
  l.world.contactPair(p.collider,c,m=>{for(let k=0;k<m.numContacts();k++)assert.ok(m.contactDist(k)>=-.04,'initial prop inside a structure: '+p.def.name);});
 });
 for(let i=0;i<240;i++)l.step();
 props.forEach((p,i)=>{const a=starts[i],b=p.body.translation();assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.35,'unintended prop displacement');assert.ok(b.y>-.4,'prop sunk below the bank');});
 }finally{l.dispose();}
});

test('all substantial exposed mine stones and tower roofs have matching convex hulls',()=>{
 const l=new RagdollLab();try{
 l.reset('standing',42,true,'timber');
 const solid=TIMBER.decor.filter(d=>['tower-roof','mine-side-rock','mine-roof-rock'].includes(d.solid?.tag));
 assert.equal(solid.length,13);
 for(const d of solid){
  const i=TIMBER.blocks.findIndex(b=>b.p===d.p&&b.size===d.size&&b.q===d.q);
  assert.ok(i>=0);const c=l.staticColliders[i];
  const g=d.shape==='cone'?unitConeGeometry(d.size.x):unitRockGeometry();
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),m=new THREE.Mesh(g,material);
  m.position.set(d.p.x,d.p.y,d.p.z);m.scale.set(d.size.x,d.size.y,d.size.z);m.quaternion.set(d.q.x,d.q.y,d.q.z,d.q.w);m.updateMatrixWorld(true);
  for(const [u,w] of [[0,0],[.12,.08],[-.12,.06],[.06,-.12]]){
   const origin=new THREE.Vector3(d.p.x+u*d.size.x,d.p.y+d.size.y+2,d.p.z+w*d.size.z),dir=new THREE.Vector3(0,-1,0);
   const visible=new THREE.Raycaster(origin,dir).intersectObject(m,false)[0];assert.ok(visible);
   const actual=c.castRay(new RAPIER.Ray(origin,dir),20,true);assert.ok(actual>=0);
   assert.ok(Math.abs(actual-visible.distance)<.0002,JSON.stringify({tag:d.solid.tag,actual,visible:visible.distance}));
  }
  g.dispose();material.dispose();
 }
 }finally{l.dispose();}
});

test('every substantial gray rock touching the playable slab has a physical hull',()=>{
 const g=unitRockGeometry(),a=g.getAttribute('position');
 for(const d of TIMBER.decor){
  if(d.shape!=='rock'||d.size.y<=.65||![0x92908a,0x858680].includes(d.color))continue;
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(let i=0;i<a.count;i++){const q=rotate(v(a.getX(i)*d.size.x,a.getY(i)*d.size.y,a.getZ(i)*d.size.z),d.q);minX=Math.min(minX,d.p.x+q.x);maxX=Math.max(maxX,d.p.x+q.x);minZ=Math.min(minZ,d.p.z+q.z);maxZ=Math.max(maxZ,d.p.z+q.z);}
  if(minX<20&&maxX>-20&&minZ<20&&maxZ>-20)assert.equal(d.solid?.shape,'rock',JSON.stringify(d.p));
 }
 g.dispose();
});

test('gate braces match the rendered collision surface without changing the existing gate clearance',()=>{
 const l=new RagdollLab(),geometry=coplanarBoxGeometry(TIMBER.decor),material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),mesh=new THREE.Mesh(geometry,material);
 try{
  l.reset('standing',42,true,'timber');mesh.updateMatrixWorld(true);
  const slab=TIMBER.blocks.findIndex(b=>b.p.x===0&&b.p.y===1.7&&b.p.z===-13.55&&b.size.x===5.3);
  assert.ok(slab>=0);assert.deepEqual(TIMBER.blocks[slab].size,v(5.3,3.4,.36));
  const nearest=(x,y)=>{
   const origin=new THREE.Vector3(x,y,-12.5),direction=new THREE.Vector3(0,0,-1);
   const visible=new THREE.Raycaster(origin,direction,0,2).intersectObject(mesh,false)[0];
   assert.ok(visible,'visible gate surface');
   const ray=new RAPIER.Ray(origin,direction);
   let actual=Infinity;
   for(const c of l.staticColliders){const t=c.castRay(ray,2,true);if(t>=0&&Number.isFinite(t))actual=Math.min(actual,t);}
   return {visible:visible.distance,actual};
  };
  for(const y of [.62,2.8])for(const x of [-1,0,1]){
   const {visible,actual}=nearest(x,y);
   assert.ok(Math.abs(visible-.765)<.002,'unchanged rendered brace');
   assert.ok(Math.abs(actual-visible)<.002,JSON.stringify({x,y,actual,visible}));
  }
  for(const x of [-1.2,0,1.2]){
   const {actual,visible}=nearest(x,1.5);
   assert.ok(Math.abs(actual-.87)<.002,'unchanged slab envelope away from braces');
   assert.ok(Math.abs(visible-.94)<.002,'unchanged plank surface');
  }
  const braces=TIMBER.blocks.filter(b=>b.tag==='gate-brace');
  assert.equal(braces.length,2);
  assert.ok(braces.every(b=>b.navIgnore&&!b.walkable));
  for(const b of braces){
   assert.ok(Math.abs(b.p.z-b.size.z/2+13.37)<1e-8,'brace slice meets slab without volume overlap');
   assert.ok(Math.abs(b.p.z+b.size.z/2+13.265)<1e-8,'brace slice reaches exposed face');
   assert.equal(b.size.x,4.9);assert.equal(b.size.y,.25);
  }
  // Existing gate navigation samples already cover the entire protrusion.
  const gateSamples=arenaObstacles(l).filter(o=>Math.abs(o.z+13.55)<1e-8&&Math.abs(o.x)<2.65);
  assert.equal(gateSamples.length,6);
  for(let i=0;i<=98;i++)for(const z of [-13.495,-13.265]){
   const x=-2.45+i*.05;
   assert.ok(gateSamples.some(o=>Math.hypot(o.x-x,o.z-z)<o.r),'brace within existing conservative obstacle envelope');
  }
 }finally{geometry.dispose();material.dispose();l.dispose();}
});

test('a small CCD probe contacts the gate brace before the slab without duplicate gate contacts',()=>{
 const l=new RagdollLab();try{
  l.reset('standing',42,true,'timber');l.setGravity(0);
  const slab=TIMBER.blocks.findIndex(b=>b.p.x===0&&b.p.y===1.7&&b.p.z===-13.55&&b.size.x===5.3);
  assert.ok(slab>=0);
  for(const y of [.62,2.8]){
   const index=TIMBER.blocks.findIndex(b=>b.tag==='gate-brace'&&b.p.y===y);
   assert.ok(index>=0);
   const body=l.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0,y,-12.9).setLinvel(0,0,-2).setCcdEnabled(true));
   const shape=l.world.createCollider(RAPIER.ColliderDesc.ball(.035),body);
   let braceHit=false,slabHit=false;
   for(let i=0;i<45;i++){
    l.world.step();
    l.world.contactPair(shape,l.staticColliders[index],m=>{if(m.numSolverContacts()>0)braceHit=true;});
    l.world.contactPair(shape,l.staticColliders[slab],m=>{if(m.numSolverContacts()>0)slabHit=true;});
   }
   assert.ok(braceHit,'actual solver contact on protruding brace');
   assert.ok(!slabHit,'small frontal probe must not also contact recessed slab');
   assert.ok(body.translation().z> -13.27,'probe must not cross brace face');
   l.world.removeRigidBody(body);
  }
 }finally{l.dispose();}
});
