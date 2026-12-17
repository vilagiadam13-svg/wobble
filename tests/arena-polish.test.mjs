import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {RagdollLab,v,sub,rotate} from '../src/ragdoll.ts';
import {BoxingMatch} from '../src/boxing.ts';
import {MouseGrab,localToWorld} from '../src/grab.ts';
import {makeArenaProp} from '../src/arena-prop-models.ts';
import {routeAround,clearSegment,arenaObstacles} from '../src/arena-navigation.ts';
import {ActiveRagdollController} from '../src/active-ragdoll.ts';
await RAPIER.init();
const length=p=>Math.hypot(p.x,p.y,p.z);
test('low-poly props are distinct closed-looking coloured meshes within collider envelope',()=>{
 const geometries=[];
 for(const kind of ['crate','barrel','block']){
  const mesh=makeArenaProp(kind),g=mesh.geometry;geometries.push(g);
  assert.ok(g.getAttribute('position').count>100);
  assert.equal(g.getAttribute('position').count,g.getAttribute('color').count);
  assert.ok([...g.getAttribute('normal').array].every(Number.isFinite));
  const size=g.boundingBox.getSize(new THREE.Vector3());
  assert.ok([size.x,size.y,size.z].every(n=>n>.85&&n<1.09));
  mesh.updateMatrixWorld(true);
  for(const axis of ['x','y','z']){
   const p=new THREE.Vector3();p[axis]=2;
   const ray=new THREE.Raycaster(p,p.clone().normalize().negate());
   assert.ok(ray.intersectObject(mesh).length>0,'surface must be selectable from '+axis);
  }
  assert.equal(makeArenaProp(kind).geometry,g,'share static geometry');
 }
 assert.equal(new Set(geometries).size,3);
});
test('holding a loose or previously attached bat pivots freely until explicit rotation locks it',()=>{
 for(const dropped of [false,true]){
  const l=new RagdollLab();try{
   l.reset('standing');const m=new BoxingMatch(l,true);
   const w=dropped?m.equipThunder(0):m.spawnLoose('thunder',v(3,3,0));if(dropped)w.drop();
   w.body.setTranslation(v(3,3,0),true);w.body.setRotation({x:0,y:0,z:0,w:1},true);
   w.body.setLinvel(v(0,0,0),true);w.body.setAngvel(v(0,35,0),true);
   const pose={p:w.body.translation(),q:w.body.rotation()},part={unit:w.owner,body:w.body,collider:w.handleCollider,def:{name:'Thunder Bat',form:'capsule',size:v(.18,1.37,.18)},current:pose,previous:pose};
   const g=new MouseGrab(),local=v(.025,-.10,0);g.begin(part,localToWorld(part,local));
   let peak=0,tilt=0;for(let i=0;i<180;i++){
    const t=i/60;g.move(v(3+Math.sin(t*5)*.8,3+Math.sin(t*2)*.3,Math.cos(t*4)*.5));g.step();l.step();
    if(i>10){peak=Math.max(peak,length(w.body.angvel()));tilt=Math.max(tilt,Math.hypot(w.axis.x,w.axis.z));}
   }
   assert.ok(tilt>.35,'default handle grab must allow physical swinging');
   const orientation=w.body.rotation(),axis=v(0,0,1);g.rotateHeld(axis,Math.PI/3);
   const target=v(4,3,0);g.move(target);
   for(let i=0;i<90;i++){g.step();l.step();}
   const error=length(sub(localToWorld(part,local),target));
   console.log('HANDLE_GRAB',JSON.stringify({dropped,peak,error,spin:length(w.body.angvel())}));
   assert.ok(Number.isFinite(peak)&&peak<180,'free rotation remains bounded');
   assert.ok(error<.22);assert.ok(length(w.body.angvel())<.7);
   assert.ok(Math.abs(w.body.rotation().w*orientation.w+w.body.rotation().x*orientation.x+w.body.rotation().y*orientation.y+w.body.rotation().z*orientation.z)<.99,'explicit rotate must change orientation');g.release();
  }finally{l.dispose();}
 }
});
test('navigation produces an unobstructed detour around props and restores direct path when clear',()=>{
 const a=v(0,0,-3),b=v(0,0,3),obs=[{x:0,z:0,r:1}];
 assert.equal(clearSegment(a,b,obs),false);
 const path=routeAround(a,b,obs);assert.ok(path.length>=2);
 let prev=a;for(const p of path){assert.ok(clearSegment(prev,p,obs));prev=p;}
 assert.ok(length(sub(prev,b))<.01);
 assert.deepEqual(routeAround(a,b,[]),[b]);
});
test('active ragdoll walks around a solid obstacle rather than continuously pushing it',()=>{
 const l=new RagdollLab();try{
  l.reset('standing');const c=new ActiveRagdollController(l);
  for(let i=0;i<120;i++){c.step();l.step();}
  const p=l.get('pelvis').body.translation(),block=l.spawnProp('block',v(p.x,.39,p.z+2.2));
  const goal=v(p.x,0,p.z+5),start=block.body.translation();
  let best=5,maxSide=0;
  for(let i=0;i<1800;i++){c.step({goal});l.step();const q=l.get('pelvis').body.translation();best=Math.min(best,Math.hypot(q.x-goal.x,q.z-goal.z));maxSide=Math.max(maxSide,Math.abs(q.x-p.x));}
  const moved=length(sub(block.body.translation(),start));console.log('PROP_ROUTE',JSON.stringify({best,maxSide,moved}));
  assert.ok(maxSide>.55,'must take a side step around obstacle');assert.ok(best<1.7,'must approach goal');assert.ok(moved<1.1,'not simply pushing obstacle away');
 }finally{l.dispose();}
});
